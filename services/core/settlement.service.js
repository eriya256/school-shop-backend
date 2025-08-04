// backend/services/core/settlement.service.js
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');
const User = require('../../models/User.model');
const SubOrder = require('../../models/SubOrder.model');
const Settlement = require('../../models/Settlement.model');
const PaymentService = require('./payment.service');
const CustomError = require('../../utils/CustomError');
const logger = require('../../utils/logger');
const { ROLES, TRANSACTION_TYPES } = require('../../config/constants');
const NotificationService = require('../external/notification.service'); // <-- ADD IMPORT

class SettlementService {

    static async runFullSettlement(commissionRate, triggeredBy) {
        const batchId = `SETTLE-BATCH-${new Date().toISOString().split('T')[0]}-${uuidv4().slice(0, 8)}`;
        logger.info(`[Settlement] Starting full settlement run with Batch ID: ${batchId}. Triggered by: ${triggeredBy}`);

        const eligibleVendorsData = await SubOrder.aggregate([/* ... aggregation logic ... */]);

        if (eligibleVendorsData.length === 0) {
            logger.info('[Settlement] No vendors with completed, unsettled orders found. Job finished.');
            return { success: true, message: 'No eligible vendors for settlement.' };
        }

        logger.info(`[Settlement] Found ${eligibleVendorsData.length} eligible vendors to process.`);
        let successCount = 0;
        let failureCount = 0;
        let totalPayout = 0;
        let currency = 'UGX';

        for (const vendorData of eligibleVendorsData) {
            try {
                const result = await this.processSingleVendor(vendorData, commissionRate, batchId);
                successCount++;
                totalPayout += result.netPayout;
                currency = result.currency;
            } catch (error) {
                failureCount++;
                logger.error(`[Settlement] FAILED to process settlement for vendor ${vendorData._id}. Reason: ${error.message}`);
            }
        }

        const summary = `Settlement run for Batch ID ${batchId} completed. Successful: ${successCount}, Failed: ${failureCount}.`;
        logger.info(`[Settlement] ${summary}`);

        const platformOwner = await User.findOne({ role: ROLES.PLATFORM_OWNER });
        if (platformOwner) {
            await NotificationService.createNotification({
                recipientId: platformOwner._id,
                type: failureCount > 0 ? 'VENDOR_SETTLEMENT_FAILURE' : 'VENDOR_SETTLEMENT_SUCCESS',
                data: {
                    batchId,
                    successCount,
                    failureCount,
                    totalVendors: eligibleVendorsData.length,
                    totalPayout,
                    currency,
                },
                relatedEntity: { model: 'SettlementBatch' }
            });
        }

        return { success: true, message: summary, successCount, failureCount };
    }

    static async processSingleVendor(vendorData, commissionRate, batchId) {
        const session = await mongoose.startSession();
        session.startTransaction();
        try {
            const vendor = await User.findById(vendorData._id).session(session);
            if (!vendor) throw new Error('Vendor not found');

            const grossSales = vendorData.totalSalesValue;
            const platformCommission = (grossSales * commissionRate) / 100;
            const netPayout = grossSales - platformCommission;

            const settlementPeriodEndDate = new Date();

            const payoutData = {
                provider: vendor.payoutProvider || 'internal',
                amount: netPayout,
                currency: vendor.payoutCurrency || 'UGX',
                recipientMsisdn: vendor.phone,
                externalId: `SETTLE_${batchId}_${vendor._id}`,
                payeeNote: `Settlement for sales up to ${settlementPeriodEndDate.toISOString().split('T')[0]}.`,
                payerMessage: 'Your weekly sales payout from SchoolHub.'
            };

            const payoutResult = await PaymentService.initiatePayout(payoutData);

            const settlement = new Settlement({
                batchId,
                vendor: vendor._id,
                periodEndDate: settlementPeriodEndDate,
                grossSalesAmount: grossSales,
                platformCommission,
                netPayableAmount: netPayout,
                currency: payoutData.currency,
                payoutTransaction: payoutResult.provider_reference,
                status: 'PROCESSING',
                includedSubOrders: vendorData.unsettledOrderIds,
                details: { commissionRate, payoutProvider: payoutData.provider }
            });

            await settlement.save({ session });

            await session.commitTransaction();
            return { success: true, netPayout, currency: payoutData.currency };
        } catch (error) {
            await session.abortTransaction();
            logger.error(`[Settlement] CRITICAL error for vendor ${vendorData._id} in batch ${batchId}:`, { error: error.message, stack: error.stack });
            throw new Error(`Settlement for vendor ${vendorData._id} failed: ${error.message}`);
        } finally {
            session.endSession();
        }
    }
}

module.exports = SettlementService;