// backend/services/external/cron.service.js
const cron = require('node-cron');
const Entitlement = require('../../models/Entitlement.model');
const WalletService = require('../core/wallet.service');
const AccountingService = require('../core/accounting.service');
const SettlementService = require('../core/settlement.service');
const NotificationService = require('../external/notification.service'); // Import NotificationService
const CustomError = require('../../utils/CustomError');
const logger = require('../../utils/logger');
const { ENTITLEMENT_STATUS, TRANSACTION_TYPES, CURRENCIES, PAYMENT_PROVIDERS } = require('../../config/constants');
const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');

/**
 * CronService manages scheduled background tasks.
 * Uses 'node-cron' to define and run recurring jobs like
 * unused entitlement refunds and vendor settlements.
 */
class CronService {

  /**
   * Initializes and starts all scheduled cron jobs.
   */
  static startScheduledJobs = () => {
    logger.info('Initializing scheduled cron jobs...');

    // Schedule daily unused entitlement refunds
    cron.schedule('30 0 * * *', async () => { // Every day at 00:30 UTC
      logger.info('Starting daily unused entitlement refund job...');
      await CronService.processUnusedEntitlementRefunds();
      logger.info('Daily unused entitlement refund job completed.');
    });

    // Weekly vendor settlement job (already implemented)
    cron.schedule('0 17 * * 5', async () => { // Every Friday at 17:00 UTC
        logger.info('Starting weekly vendor settlement job...');
        const PLATFORM_COMMISSION_RATE = parseFloat(process.env.PLATFORM_COMMISSION_RATE) || 5.0;
        
        try {
            await SettlementService.runFullSettlement(PLATFORM_COMMISSION_RATE, 'SYSTEM_CRON');
            logger.info('Weekly vendor settlement job finished.');
        } catch (error) {
            logger.error('CRITICAL FAILURE during the automated weekly settlement run.', { error });
        }
    });

    logger.info('All scheduled cron jobs are set up.');
  }

  /**
   * Processes refunds for unused entitlements.
   */
  static processUnusedEntitlementRefunds = async () => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const now = new Date();
      now.setUTCHours(0,0,0,0);

      // Populate child, product, AND masterOrder with buyer for refund attribution
      const expiredEntitlements = await Entitlement.find({
        status: ENTITLEMENT_STATUS.ACTIVE,
        validForDate: { $lt: now }
      }).populate('child', 'walletBalance currency firstName lastName')
        .populate('product', 'name')
        .populate({
          path: 'masterOrder',
          select: 'buyer'
        })
        .session(session);

      if (expiredEntitlements.length === 0) {
        logger.info('No unused, expired entitlements found for refund processing today.');
        await session.commitTransaction();
        session.endSession();
        return;
      }

      logger.info(`Found ${expiredEntitlements.length} unused entitlements to refund.`);
      for (const entitlement of expiredEntitlements) {
        if (!entitlement.child || !entitlement.product) {
          logger.warn(`Skipping refund for entitlement ${entitlement._id}: Child or Product info missing.`, { entitlementId: entitlement._id });
          continue;
        }
        
        if (!entitlement.masterOrder || !entitlement.masterOrder.buyer) {
          logger.warn(`Skipping refund for entitlement ${entitlement._id}: Original buyer could not be determined from masterOrder.`, { entitlementId: entitlement._id });
          continue;
        }

        try {
          // Update entitlement status first
          entitlement.status = ENTITLEMENT_STATUS.EXPIRED_REFUNDED;
          entitlement.refundedAt = new Date();
          await entitlement.save({ session });

          // Add funds to child's wallet with proper user attribution
          await WalletService.addFunds(
            entitlement.child._id,
            entitlement.value,
            entitlement.currency || CURRENCIES.UGX,
            entitlement.masterOrder.buyer, // Use the original buyer from masterOrder
            PAYMENT_PROVIDERS.INTERNAL,
            `REFUND_EXPIRED_ENT_${uuidv4()}`,
            session
          );

          logger.info(`Refunded ${entitlement.value} ${entitlement.currency} to child ${entitlement.child._id} for expired entitlement ${entitlement._id}, attributed to buyer ${entitlement.masterOrder.buyer}.`);

          // Send notification about expired/refunded entitlement to the child's guardians
          const Guardianship = mongoose.model('Guardianship'); // Dynamically get model to avoid circular dependency
          const guardianships = await Guardianship.find({ child: entitlement.child._id, status: 'ACTIVE' }).populate('guardian');
          for (const g of guardianships) {
              if (g.guardian) { // Ensure guardian user exists
                  // --- THIS IS THE FIX: Changed .send to .createNotification ---
                  await NotificationService.createNotification({
                      recipientId: g.guardian._id,
                      type: 'entitlement_expired_refunded', // This type is now defined in notification.service.js
                      data: {
                          childName: `${entitlement.child.firstName} ${entitlement.child.lastName}`,
                          productName: entitlement.product.name,
                          amount: entitlement.value,
                          currency: entitlement.currency,
                          validForDate: entitlement.validForDate.toISOString().split('T')[0],
                      },
                      relatedEntity: { id: entitlement._id, type: 'Entitlement' }
                  });
              }
          }

        } catch (singleRefundError) {
          logger.error(`Failed to refund entitlement ${entitlement._id}: ${singleRefundError.message}. Skipping this one and continuing.`, { entitlementId: entitlement._id, error: singleRefundError.stack });
        }
      }

      await session.commitTransaction();
      session.endSession();
      logger.info('Finished processing unused entitlement refunds.');

    } catch (overallError) {
      await session.abortTransaction();
      session.endSession();
      logger.error('CRITICAL ERROR in processUnusedEntitlementRefunds:', { error: overallError.message, stack: overallError.stack });
      throw new CustomError('Failed to complete scheduled refunds due to critical error.', 500);
    }
  }
}

module.exports = CronService;