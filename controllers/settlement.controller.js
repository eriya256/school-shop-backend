const mongoose = require('mongoose');
const Settlement = mongoose.model('Settlement');

const asyncHandler = require('../utils/asyncHandler');
const SettlementService = require('../services/core/settlement.service');
const CustomError = require('../utils/CustomError');
const logger = require('../utils/logger');
const { validate } = require('../middleware/validation.middleware');
const { param, body } = require('express-validator');

const runVendorSettlement = [
  // FIX: Add proper validation for request body
  body('commissionRate')
    .isNumeric()
    .withMessage('Commission rate must be a number')
    .isFloat({ min: 0, max: 100 })
    .withMessage('Commission rate must be between 0 and 100'),
  body('securityPin')
    .notEmpty()
    .withMessage('Security PIN is required')
    .isLength({ min: 4 })
    .withMessage('Security PIN must be at least 4 characters'),
  validate,
  asyncHandler(async (req, res, next) => {
    const { commissionRate, securityPin } = req.body;

    // FIX: More robust validation
    if (!commissionRate || typeof commissionRate !== 'number' || commissionRate < 0 || commissionRate > 100) {
      return next(new CustomError('Commission rate must be a number between 0 and 100.', 400));
    }

    // FIX: Enhanced security validation
    if (!securityPin || securityPin !== process.env.SETTLEMENT_SECURITY_PIN) {
      logger.warn(`[SECURITY] Failed settlement attempt due to invalid PIN. Triggered by user ${req.user.id} from IP ${req.ip}`, {
        userId: req.user.id,
        ip: req.ip,
        timestamp: new Date().toISOString()
      });
      return next(new CustomError('Invalid security PIN. Action has been logged.', 401));
    }

    try {
      // FIX: Better error handling and logging
      logger.info(`[SETTLEMENT] Manual settlement initiated by user ${req.user.id} with commission rate ${commissionRate}%`, {
        userId: req.user.id,
        commissionRate,
        timestamp: new Date().toISOString()
      });

      // Start the settlement process
      const settlementPromise = SettlementService.runFullSettlement(parseFloat(commissionRate), req.user.id);
      
      // Handle the promise properly
      settlementPromise
        .then(result => {
          logger.info('Manual settlement run completed successfully.', {
            batchId: result.batchId,
            vendorCount: result.vendorCount,
            totalAmount: result.totalAmount
          });
        })
        .catch(err => {
          logger.error('Manual settlement run failed critically.', {
            error: err.message,
            stack: err.stack,
            userId: req.user.id
          });
        });

      res.status(202).json({
        success: true,
        message: 'Settlement process has been initiated. This is an asynchronous job. Check server logs for progress and completion status.',
        data: {
          commissionRate,
          initiatedBy: req.user.id,
          timestamp: new Date().toISOString()
        }
      });

    } catch (error) {
      logger.error('Failed to initiate settlement process', {
        error: error.message,
        stack: error.stack,
        userId: req.user.id
      });
      return next(new CustomError('Failed to initiate settlement process. Please try again.', 500));
    }
  })
];

const getSettlementReport = [
  param('batchId')
    .notEmpty()
    .withMessage('A Batch ID is required.')
    .isLength({ min: 1, max: 100 })
    .withMessage('Batch ID must be between 1 and 100 characters'),
  validate,
  asyncHandler(async (req, res, next) => {
    const { batchId } = req.params;

    try {
      const settlements = await Settlement.find({ batchId })
        .populate('vendor', 'firstName lastName email')
        .populate('school', 'name')
        .sort({ createdAt: 'asc' });

      if (!settlements || settlements.length === 0) {
        return next(new CustomError(`No settlement records found for Batch ID: ${batchId}`, 404));
      }

      // FIX: More robust calculation with error handling
      let totalGross = 0;
      let totalCommission = 0;
      let totalPayout = 0;
      let successCount = 0;
      let failureCount = 0;
      let processingCount = 0;
      let pendingCount = 0;

      settlements.forEach(s => {
        // FIX: Ensure numeric values are valid
        totalGross += (typeof s.grossSalesAmount === 'number') ? s.grossSalesAmount : 0;
        totalCommission += (typeof s.platformCommission === 'number') ? s.platformCommission : 0;
        
        switch (s.status) {
          case 'COMPLETED':
            totalPayout += (typeof s.netPayableAmount === 'number') ? s.netPayableAmount : 0;
            successCount++;
            break;
          case 'FAILED':
            failureCount++;
            break;
          case 'PROCESSING':
            processingCount++;
            break;
          case 'PENDING':
            pendingCount++;
            break;
          default:
            logger.warn(`Unknown settlement status: ${s.status} for settlement ${s._id}`);
        }
      });

      const report = {
        summary: {
          batchId,
          dateRun: settlements[0].createdAt,
          totalVendors: settlements.length,
          statusBreakdown: {
            completed: successCount,
            failed: failureCount,
            processing: processingCount,
            pending: pendingCount
          },
          totalGross: Math.round(totalGross * 100) / 100, // FIX: Round to 2 decimal places
          totalCommission: Math.round(totalCommission * 100) / 100,
          totalPayout: Math.round(totalPayout * 100) / 100,
          currency: settlements[0].currency,
          completionRate: settlements.length > 0 ? Math.round((successCount / settlements.length) * 100) : 0
        },
        details: settlements,
      };

      logger.info(`Settlement report generated for batch ${batchId}`, {
        batchId,
        vendorCount: settlements.length,
        completionRate: report.summary.completionRate
      });

      res.status(200).json({ success: true, data: report });

    } catch (error) {
      logger.error(`Failed to generate settlement report for batch ${batchId}`, {
        error: error.message,
        stack: error.stack,
        batchId
      });
      return next(new CustomError('Failed to generate settlement report. Please try again.', 500));
    }
  })
];

module.exports = {
  runVendorSettlement,
  getSettlementReport,
};