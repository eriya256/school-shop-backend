const mongoose = require('mongoose');
const Transaction = mongoose.model('Transaction');
const Guardianship = mongoose.model('Guardianship');
const User = require('../models/User.model');
const ChildProfile = require('../models/ChildProfile.model');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../config/constants');

const getAllTransactions = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const userRole = req.user.role;

  let query = {};
  
  // Handle existing query parameters
  if (req.query.type) {
      query.type = req.query.type;
  }
  if (req.query.childId) {
      query.child = req.query.childId;
  }
  if (req.query.userId) {
      query.user = req.query.userId;
  }
  if (req.query.startDate && req.query.endDate) {
      query.createdAt = {
          $gte: new Date(req.query.startDate),
          $lte: new Date(req.query.endDate)
      };
  }

  // Handle filter parameter (for Swift app)
  if (req.query.filter) {
      if (req.query.filter === 'FINANCIAL') {
          query.type = { $regex: '^FINANCIAL' };
      } else if (req.query.filter === 'SECURITY') {
          query.type = { $regex: '^SECURITY' };
      }
  }

  if (userRole === ROLES.PLATFORM_OWNER) {
      // Platform owners can see all transactions
  } else if (userRole === ROLES.SCHOOL_ADMIN) {
      // School admins can see all transactions
  } else if (userRole === ROLES.PARENT || userRole === ROLES.MANAGER || userRole === ROLES.SPONSOR) {
    const userGuardianships = await Guardianship.find({ guardian: userId, isArchived: false, status: 'ACTIVE' }).select('child');
    const childIds = userGuardianships.map(g => g.child);

    query.$or = [
      { user: userId },
      { child: { $in: childIds } }
    ];

    // Handle security transactions separately
    if (req.query.type && req.query.type.startsWith('SECURITY')) {
        if (req.query.user && req.query.user.toString() !== userId.toString()) {
            return next(new CustomError('You can only view your own security logs.', 403));
        }
        query.user = userId;
    } else if (req.query.filter === 'SECURITY') {
        // If filtering for security, only show user's own security logs
        query.$or = [{ user: userId, type: { $regex: '^SECURITY' } }];
    } else if (!req.query.type && !req.query.filter) {
        // Default: exclude security logs unless specifically requested
        query.type = { $not: { $regex: '^SECURITY' } };
    }
    
  } else if (userRole === ROLES.VENDOR_INTERNAL || userRole === ROLES.VENDOR_EXTERNAL) {
      query.$or = [
        { type: { $in: ['FINANCIAL_PURCHASE', 'FINANCIAL_SETTLEMENT'] } },
      ];
      query.user = userId;
  }
  else {
    return next(new CustomError('Unauthorized to view transactions.', 403));
  }

  try {
    // 🔥 KEY FIX: Populate child data with required fields
    const transactions = await Transaction.find(query)
      .populate('child', 'firstName lastName grade _id') // Get child details
      .populate('user', 'firstName lastName email _id') // Also populate user for completeness
      .sort('-createdAt')
      .limit(parseInt(req.query.limit) || 100);

    // Ensure amount is always a number for consistency
    const sanitizedTransactions = transactions.map(transaction => {
      const transactionObj = transaction.toObject();
      if (transactionObj.amount !== undefined && transactionObj.amount !== null) {
        transactionObj.amount = Number(transactionObj.amount);
      }
      return transactionObj;
    });

    res.status(200).json({
      success: true,
      count: sanitizedTransactions.length,
      data: sanitizedTransactions,
    });
  } catch (error) {
    console.error('Error fetching transactions:', error);
    return next(new CustomError('Failed to fetch transactions', 500));
  }
});

const getTransaction = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    // 🔥 KEY FIX: Also populate child data in single transaction fetch
    const transaction = await Transaction.findById(id)
      .populate('child', 'firstName lastName grade _id')
      .populate('user', 'firstName lastName email _id');

    if (!transaction) {
        return next(new CustomError('Transaction not found.', 404));
    }

    if (userRole === ROLES.PLATFORM_OWNER || userRole === ROLES.SCHOOL_ADMIN) {
        // Full access
    } else if (userRole === ROLES.PARENT || userRole === ROLES.MANAGER || userRole === ROLES.SPONSOR) {
        const isRelatedToUser = transaction.user && transaction.user._id.toString() === userId.toString();
        
        let isRelatedToChild = false;
        if (transaction.child) {
            const guardianship = await Guardianship.findOne({ child: transaction.child._id, guardian: userId, isArchived: false, status: 'ACTIVE' });
            isRelatedToChild = !!guardianship;
        }

        if (!isRelatedToUser && !isRelatedToChild) {
            return next(new CustomError('You are not authorized to view this transaction.', 403));
        }
    } else {
        return next(new CustomError('Unauthorized to view this transaction.', 403));
    }

    // Ensure amount is a number
    const transactionObj = transaction.toObject();
    if (transactionObj.amount !== undefined && transactionObj.amount !== null) {
        transactionObj.amount = Number(transactionObj.amount);
    }

    res.status(200).json({
        success: true,
        data: transactionObj,
    });
});

module.exports = {
  getAllTransactions,
  getTransaction,
};