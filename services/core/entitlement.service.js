const mongoose = require('mongoose');
const ChildProfile = require('../../models/ChildProfile.model');
const Product = require('../../models/Product.model');
const Entitlement = require('../../models/Entitlement.model');
const WalletService = require('./wallet.service');
const CustomError = require('../../utils/CustomError');
const logger = require('../../utils/logger');
const { ENTITLEMENT_STATUS, PRODUCT_CATEGORIES, TRANSACTION_TYPES, PAYMENT_PROVIDERS, CURRENCIES } = require('../../config/constants');
const { v4: uuidv4 } = require('uuid');
const AuditLogService = require('../external/auditLog.service'); 
const NotificationService = require('../external/notification.service');
const Guardianship = require('../../models/Guardianship.model');
const User = require('../../models/User.model');
const Transaction = require('../../models/Transaction.model');

const createEntitlements = async (childId, productId, quantity, startDate, orderId, session) => {
  if (quantity <= 0) throw new CustomError('Quantity must be a positive number for creating entitlements.', 400);

  const product = await Product.findById(productId).session(session);
  if (!product || !product.isActive || product.isArchived) throw new CustomError('Product not found or not available for purchase.', 404);

  const child = await ChildProfile.findById(childId).session(session);
  if (!child || child.isArchived || child.status !== 'ACTIVE') throw new CustomError('Child profile not found or is not active.', 404);

  const entitlements = [];
  let currentIterationDate = new Date(startDate);
  currentIterationDate.setUTCHours(0, 0, 0, 0);

  for (let i = 0; i < quantity; i++) {
    let entitlementDate;

    if (product.category === PRODUCT_CATEGORIES.MEAL) {
      entitlementDate = new Date(currentIterationDate);
      entitlementDate.setDate(currentIterationDate.getDate() + i);
    } else {
      entitlementDate = new Date(currentIterationDate);
      if (quantity > 1) entitlementDate.setDate(currentIterationDate.getDate() + i);
    }
    entitlementDate.setUTCHours(0, 0, 0, 0);

    try {
      const entitlement = await Entitlement.create([{
        child: childId,
        product: productId,
        vendor: product.vendor,
        school: product.school,
        validForDate: entitlementDate,
        value: product.price,
        currency: product.currency,
        status: ENTITLEMENT_STATUS.ACTIVE,
        redemptionCode: process.env.REDEMPTION_CODE_ENABLED === 'true' ? String(Math.floor(1000 + Math.random() * 9000)) : undefined,
        order: orderId
      }], { session });
      entitlements.push(entitlement[0]);
    } catch (err) {
      if (err.code === 11000) {
        logger.warn(`Duplicate entitlement attempted for child ${childId}, product ${productId}, date ${entitlementDate.toISOString().split('T')[0]}.`);
        throw new CustomError(`Duplicate entitlement exists for this item on ${entitlementDate.toISOString().split('T')[0]}.`, 400);
      }
      throw err;
    }
  }

  logger.info(`${entitlements.length} entitlements created for child ${childId} based on product ${productId}.`);
  return entitlements;
};

const processEntitlementRedemption = async (entitlementId, childId, studentPin, vendorId, session) => {
  // Validate PIN first (before atomic operation)
  const child = await ChildProfile.findById(childId).select('+walletPin firstName lastName').session(session);
  if (!child || !(await child.matchPin(studentPin))) throw new CustomError('Invalid student PIN.', 401);
  if (child.isArchived) throw new CustomError('Child profile is inactive or archived.', 400);

  // Get current date for expiry check
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  // ATOMIC OPERATION: Find and update entitlement status in one command
  // This prevents double-redemption even with concurrent requests
  const entitlement = await Entitlement.findOneAndUpdate(
    {
      _id: entitlementId,
      child: childId,
      status: ENTITLEMENT_STATUS.ACTIVE,
      // Ensure entitlement hasn't expired
      $or: [
        { validForDate: { $gte: today } },
        { validForDate: null }
      ]
    },
    {
      status: ENTITLEMENT_STATUS.REDEEMED,
      redeemedBy: vendorId,
      redeemedAt: new Date()
    },
    {
      new: true,
      session: session
    }
  ).populate('product');

  // If no document was updated, determine why
  if (!entitlement) {
    // Check if entitlement exists at all
    const existingEntitlement = await Entitlement.findOne({ _id: entitlementId, child: childId }).session(session);
    
    if (!existingEntitlement) {
      throw new CustomError('Entitlement not found or does not belong to this child.', 404);
    }
    
    if (existingEntitlement.status !== ENTITLEMENT_STATUS.ACTIVE) {
      const message = existingEntitlement.status === ENTITLEMENT_STATUS.REDEEMED
        ? 'This entitlement has already been redeemed.'
        : `This entitlement is ${existingEntitlement.status.toLowerCase()}.`;
      throw new CustomError(message, 400);
    }
    
    if (existingEntitlement.validForDate && existingEntitlement.validForDate < today) {
      throw new CustomError('Entitlement has expired.', 400);
    }
    
    // If we get here, something unexpected happened
    throw new CustomError('Unable to redeem entitlement. Please try again.', 500);
  }

  // Record the transaction for vendor earnings
  const product = entitlement.product;
  await Transaction.create([{
    transactionId: `REDEMPTION_${uuidv4()}`,
    type: TRANSACTION_TYPES.FINANCIAL_PURCHASE,
    user: vendorId,
    child: child._id,
    school: child.school,
    amount: entitlement.value,
    currency: entitlement.currency,
    provider: PAYMENT_PROVIDERS.INTERNAL,
    debitAccount: 'EntitlementConsumables',
    creditAccount: 'VendorEarnings',
    description: `Entitlement redeemed for: ${product ? product.name : 'Unknown Product'} by child ${child.firstName} (ID: ${childId}).`,
    details: {
      entitlementId: entitlement._id,
      productId: product ? product._id : undefined,
      redeemedByVendorId: vendorId,
    },
  }], { session });

  logger.info(`Entitlement ${entitlementId} redeemed by vendor ${vendorId}.`);

  // Send notifications to guardians
  const guardianships = await Guardianship.find({ child: child._id, status: 'ACTIVE' }).populate('guardian');
  for (const g of guardianships) {
    if (g.guardian) {
      await NotificationService.sendEntitlementRedeemedNotification(
        g.guardian._id,
        `${child.firstName} ${child.lastName}`,
        product ? product.name : 'Unknown Item',
        entitlement.validForDate.toISOString().split('T')[0]
      );
    }
  }

  return entitlement;
};

const cancelEntitlement = async (entitlementId, actorId, actorRole) => {
  const entitlement = await Entitlement.findById(entitlementId).populate('child', 'firstName lastName');
  if (!entitlement) throw new CustomError('Entitlement not found.', 404);

  if (!['PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(actorRole)) {
    const guardianship = await Guardianship.findOne({
      child: entitlement.child, guardian: actorId, role: 'Manager', isArchived: false, status: 'ACTIVE'
    });
    if (!guardianship) throw new CustomError('Not authorized to cancel this entitlement.', 403);
  }

  if ([ENTITLEMENT_STATUS.REDEEMED, ENTITLEMENT_STATUS.CANCELLED, ENTITLEMENT_STATUS.EXPIRED].includes(entitlement.status)) {
    throw new CustomError(`Cannot cancel entitlement with status: ${entitlement.status}`, 400);
  }

  if (entitlement.validForDate && entitlement.validForDate < new Date().setUTCHours(0, 0, 0, 0)) {
    throw new CustomError('Cannot cancel entitlement with past date.', 400);
  }

  entitlement.isArchived = true;
  entitlement.status = ENTITLEMENT_STATUS.CANCELLED;
  entitlement.cancelledBy = actorId;
  entitlement.cancelledAt = new Date();

  const shouldRefund = true;
  if (shouldRefund) {
    const child = await ChildProfile.findById(entitlement.child);
    if (child) {
      const currentActor = await User.findById(actorId);
      await WalletService.addFunds(
        child._id, entitlement.value, entitlement.currency,
        actorId, PAYMENT_PROVIDERS.INTERNAL, `REFUND_CANCELLED_ENT_${uuidv4()}`
      );

      entitlement.status = ENTITLEMENT_STATUS.EXPIRED_REFUNDED;
      entitlement.refundedAt = new Date();

      const guardianships = await Guardianship.find({ child: child._id, status: 'ACTIVE' }).populate('guardian');
      for (const g of guardianships) {
        if (g.guardian) {
          await NotificationService.send({
            recipientId: g.guardian._id,
            type: 'entitlement_cancelled_refunded',
            data: {
              childName: `${child.firstName} ${child.lastName}`,
              productName: (entitlement.product || {}).name || 'Unknown Item',
              amount: entitlement.value,
              currency: entitlement.currency,
              cancelledBy: currentActor?.email,
              reason: 'Parent/Admin Cancellation',
            },
            relatedEntity: { id: entitlement._id, type: 'Entitlement' }
          });
        }
      }
    }
  }

  await entitlement.save();
  return entitlement;
};

module.exports = {
  createEntitlements,
  processEntitlementRedemption,
  cancelEntitlement,
};