const mongoose = require('mongoose');
const Settlement = mongoose.model('Settlement');

const asyncHandler = require('../utils/asyncHandler');
const SettlementService = require('../services/core/settlement.service');
const CustomError = require('../utils/CustomError');
const logger = require('../utils/logger');
const { validate } = require('../middleware/validation.middleware');
const { param } = require('express-validator');

const runVendorSettlement = [
  asyncHandler(async (req, res, next) => {
    const { commissionRate, securityPin } = req.body;

    if (!commissionRate || typeof commissionRate !== 'number' || commissionRate < 0) {
      return next(new CustomError('A valid, non-negative commission rate is required.', 400));
    }

    if (!securityPin || securityPin !== process.env.SETTLEMENT_SECURITY_PIN) {
      logger.warn(`[SECURITY] Failed settlement attempt due to invalid PIN. Triggered by user ${req.user.id} from IP ${req.ip}`);
      return next(new CustomError('Invalid security PIN. Action has been logged.', 401));
    }

    SettlementService.runFullSettlement(parseFloat(commissionRate), req.user.id)
      .then(result => logger.info('Manual settlement run completed.', result))
      .catch(err => logger.error('Manual settlement run failed critically.', err));

    res.status(202).json({
      success: true,
      message: 'Settlement process has been initiated. This is an asynchronous job. Check server logs for progress and completion status.'
    });
  })
];

const getSettlementReport = [
  param('batchId').notEmpty().withMessage('A Batch ID is required.'),
  validate,
  asyncHandler(async (req, res, next) => {
    const { batchId } = req.params;

    const settlements = await Settlement.find({ batchId })
      .populate('vendor', 'firstName lastName email')
      .sort({ createdAt: 'asc' });

    if (!settlements || settlements.length === 0) {
      return next(new CustomError(`No settlement records found for Batch ID: ${batchId}`, 404));
    }

    let totalGross = 0;
    let totalCommission = 0;
    let totalPayout = 0;
    let successCount = 0;
    let failureCount = 0;

    settlements.forEach(s => {
      totalGross += s.grossSalesAmount;
      totalCommission += s.platformCommission;
      if (s.status === 'COMPLETED') {
        totalPayout += s.netPayableAmount;
        successCount++;
      } else {
        failureCount++;
      }
    });

    const report = {
      summary: {
        batchId,
        dateRun: settlements[0].createdAt,
        totalVendors: settlements.length,
        successCount,
        failureCount,
        totalGross,
        totalCommission,
        totalPayout,
        currency: settlements[0].currency,
      },
      details: settlements,
    };

    res.status(200).json({ success: true, data: report });
  })
];

module.exports = {
  runVendorSettlement,
  getSettlementReport,
};