// controllers/accounting.controller.js

const mongoose = require('mongoose');
const Transaction = mongoose.model('Transaction');
const Settlement = mongoose.model('Settlement');
const SubOrder = mongoose.model('SubOrder');
const ChildProfile = mongoose.model('ChildProfile');
const asyncHandler = require('../utils/asyncHandler');
const CustomError = require('../utils/CustomError');
const { ROLES, TRANSACTION_TYPES, PAYMENT_PROVIDERS } = require('../config/constants'); // FIX: Import PAYMENT_PROVIDERS
const WalletService = require('../services/core/wallet.service');
const { param, body } = require('express-validator');
const { validate } = require('../middleware/validation.middleware');

const topUpChildWalletAdmin = [
  param('childId').isMongoId().withMessage('A valid Child ID is required in the URL.'),
  body('amount').isNumeric().withMessage('A numeric amount is required.'),
  validate,
  asyncHandler(async (req, res, next) => {
    const { childId } = req.params;
    const { amount, currency } = req.body;
    if (amount <= 0) return next(new CustomError('Please provide a valid, positive amount.', 400));

    // FIX: Use PAYMENT_PROVIDERS constant instead of hardcoded string
    await WalletService.addFunds(
      childId,
      Number(amount),
      currency || 'UGX',
      req.user.id,
      PAYMENT_PROVIDERS.INTERNAL, // FIX: Use constant instead of 'internal'
      `ADMIN_TOPUP_${childId}_${Date.now()}`
    );

    res.status(200).json({ success: true, message: 'Child wallet topped up successfully.' });
  })
];

const getVendorDashboard = asyncHandler(async (req, res, next) => {
  const vendorId = req.user.id;

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const recentSales = await SubOrder.aggregate([
    {
      $match: {
        vendor: new mongoose.Types.ObjectId(vendorId),
        createdAt: { $gte: sevenDaysAgo },
        orderStatus: { $in: ['COMPLETED', 'DELIVERED', 'READY_FOR_PICKUP'] }
      }
    },
    { $group: { _id: null, total: { $sum: '$subTotalAmount' } } }
  ]);

  const pendingSettlement = await SubOrder.aggregate([
    {
      $match: {
        vendor: new mongoose.Types.ObjectId(vendorId),
        settlementBatch: { $exists: false },
        orderStatus: { $in: ['COMPLETED', 'DELIVERED'] }
      }
    },
    { $group: { _id: null, total: { $sum: '$subTotalAmount' } } }
  ]);

  const lastSettlement = await Settlement.findOne({
    vendor: vendorId,
    status: 'COMPLETED'
  }).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: {
      grossSalesLast7Days: recentSales.length > 0 ? recentSales[0].total : 0,
      pendingSettlementAmount: pendingSettlement.length > 0 ? pendingSettlement[0].total : 0,
      lastPayoutAmount: lastSettlement ? lastSettlement.netPayableAmount : 0,
      lastPayoutDate: lastSettlement ? lastSettlement.createdAt : null
    }
  });
});

const getVendorSettlements = asyncHandler(async (req, res, next) => {
  const vendorId = req.user.id;

  const settlements = await Settlement.find({ vendor: vendorId })
    .sort({ createdAt: -1 })
    .limit(50);

  res.status(200).json({
    success: true,
    count: settlements.length,
    data: settlements
  });
});

const getPlatformLedger = asyncHandler(async (req, res, next) => {
  const { limit = 20, page = 1, type, startDate, endDate, search } = req.query;

  let query = {
    type: {
      $in: Object.values(TRANSACTION_TYPES).filter(t =>
        t.startsWith('FINANCIAL')
      )
    }
  };

  if (type && type !== 'all') {
    query.type = type;
  }

  if (startDate && endDate) {
    query.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };
  }

  if (search) {
    const searchRegex = new RegExp(search, 'i');
    query.description = searchRegex;
  }

  const transactions = await Transaction.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit))
    .populate('user', 'firstName lastName email')
    .populate('child', 'firstName lastName');

  const total = await Transaction.countDocuments(query);

  res.status(200).json({
    success: true,
    count: transactions.length,
    total,
    data: transactions
  });
});

const getPlatformStats = asyncHandler(async (req, res, next) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [depositsToday, purchasesToday, totalWalletBalances] =
    await Promise.all([
      Transaction.aggregate([
        {
          $match: {
            type: 'FINANCIAL_DEPOSIT',
            createdAt: { $gte: today }
          }
        },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      Transaction.aggregate([
        {
          $match: {
            type: 'FINANCIAL_PURCHASE',
            createdAt: { $gte: today }
          }
        },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      ChildProfile.aggregate([
        { $match: { isArchived: false } },
        { $group: { _id: null, total: { $sum: '$walletBalance' } } }
      ])
    ]);

  res.status(200).json({
    success: true,
    data: {
      depositsToday:
        depositsToday.length > 0 ? depositsToday[0].total : 0,
      purchasesToday:
        purchasesToday.length > 0 ? purchasesToday[0].total : 0,
      totalWalletBalances:
        totalWalletBalances.length > 0 ? totalWalletBalances[0].total : 0
    }
  });
});

module.exports = {
  topUpChildWalletAdmin,
  getVendorDashboard,
  getVendorSettlements,
  getPlatformLedger,
  getPlatformStats,
};