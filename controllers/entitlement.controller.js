const mongoose = require('mongoose');
const Entitlement = mongoose.model('Entitlement');
const EntitlementService = require('../services/core/entitlement.service');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const { ENTITLEMENT_STATUS, TRANSACTION_TYPES } = require('../config/constants');
const { validate } = require('../middleware/validation.middleware');
const { param } = require('express-validator');

const getEntitlementsForChild = asyncHandler(async (req, res, next) => {
  const { childId } = req.params;
  const userId = req.user.id;
  const userRole = req.user.role;

  if (!['PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(userRole)) {
    const Guardianship = require('../models/Guardianship.model');
    const guardianship = await Guardianship.findOne({
      child: childId,
      guardian: userId,
      isArchived: false,
      status: 'ACTIVE'
    });
    if (!guardianship) {
      return next(new CustomError('You are not authorized to view entitlements for this child.', 403));
    }
  }

  const entitlements = await Entitlement.find({ child: childId, isArchived: false })
    .populate('product', 'name price category imageUrl')
    .sort('-createdAt');

  res.status(200).json({ success: true, count: entitlements.length, data: entitlements });
});

const redeemEntitlement = asyncHandler(async (req, res, next) => {
  const { entitlementId, childId, studentPin } = req.body;
  const vendorId = req.user.id;
  const ipAddress = req.ip;

  if (!entitlementId || !childId || !studentPin) {
    return next(new CustomError('Entitlement ID, Child ID, and Student PIN are required for redemption.', 400));
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const entitlement = await EntitlementService.processEntitlementRedemption(
      entitlementId,
      childId,
      studentPin,
      vendorId,
      session
    );

    await session.commitTransaction();

    AuditLogService.logEvent({
      type: 'SECURITY_ENTITLEMENT_REDEEMED',
      description: `Entitlement ${entitlementId} for child ${childId} redeemed by vendor ${vendorId}.`,
      userId: vendorId,
      childId,
      ipAddress,
      details: {
        productId: entitlement.product,
        newStatus: ENTITLEMENT_STATUS.REDEEMED
      }
    });

    res.status(200).json({
      success: true,
      message: 'Entitlement successfully redeemed.',
      data: entitlement
    });
  } catch (error) {
    await session.abortTransaction();
    AuditLogService.logEvent({
      type: 'SECURITY_ENTITLEMENT_REDEEM_FAILED',
      description: `Failed to redeem entitlement ${entitlementId} for child ${childId} by vendor ${vendorId}.`,
      userId: vendorId,
      childId,
      ipAddress,
      details: {
        error: error.message,
        stack: error.stack,
        entitlementId,
        childId,
        studentPin
      }
    });
    next(error);
  } finally {
    session.endSession();
  }
});

const cancelEntitlement = [
  param('id')
    .isMongoId().withMessage('Invalid Entitlement ID.')
    .notEmpty().withMessage('Entitlement ID is required.'),
  validate,
  asyncHandler(async (req, res, next) => {
    const { id: entitlementId } = req.params;
    const actorId = req.user.id;
    const actorRole = req.user.role;
    const ipAddress = req.ip;

    const entitlement = await EntitlementService.cancelEntitlement(entitlementId, actorId, actorRole);
    const wasRefunded = entitlement.status === ENTITLEMENT_STATUS.EXPIRED_REFUNDED;

    AuditLogService.logEvent({
      type: TRANSACTION_TYPES.FINANCIAL_REFUND,
      description: `Entitlement ${entitlementId} cancelled by ${actorRole} ${actorId}. Refund: ${wasRefunded ? 'Yes' : 'No'}.`,
      userId: actorId,
      childId: entitlement.child,
      details: {
        status: entitlement.status,
        value: entitlement.value,
        currency: entitlement.currency,
        isArchived: true
      },
      ipAddress
    });

    res.status(200).json({
      success: true,
      message: wasRefunded
        ? 'Entitlement cancelled and refunded successfully.'
        : 'Entitlement cancelled successfully (no refund).',
      data: entitlement
    });
  })
];

module.exports = {
  getEntitlementsForChild,
  redeemEntitlement,
  cancelEntitlement
};