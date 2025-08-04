// services/core/wallet.service.js

const mongoose = require('mongoose');
const ChildProfile = require('../../models/ChildProfile.model');
const AccountingService = require('./accounting.service'); // Depends on the low-level service
const CustomError = require('../../utils/CustomError');
const logger = require('../../utils/logger');
const { TRANSACTION_TYPES, PAYMENT_PROVIDERS } = require('../../config/constants');

class WalletService {

    static async addFunds(childId, amount, currency, userId, provider, providerTransactionId, session = null) {
        if (amount <= 0) throw new CustomError('Amount to add must be positive.', 400);
        
        const child = await ChildProfile.findById(childId).session(session);
        if (!child) throw new CustomError(`Child with ID ${childId} not found.`, 404);
        if (child.isArchived) throw new CustomError('Cannot add funds to an archived child profile.', 400);

        // Perform the core logic: update the wallet balance
        child.walletBalance += amount;
        await child.save({ session });

        // Call the accounting service to record this specific flow
        await AccountingService.recordTransaction({
            type: TRANSACTION_TYPES.FINANCIAL_DEPOSIT,
            amount: amount,
            currency: currency,
            description: `Wallet top-up for child ${child.firstName} ${child.lastName}`,
            debitAccount: 'SystemIncome',
            creditAccount: 'ChildWallet',
            user: userId,
            child: childId,
            school: child.school,
            provider: provider,
            providerTransactionId: providerTransactionId,
            details: { flow: 'ParentTopUp' }
        }, session);

        logger.info(`Funds added: ${amount} ${currency} to child ${childId}'s wallet. New balance: ${child.walletBalance}.`);
        return child;
    }
    
    static async deductFunds(childId, amount, currency, description, details, session = null) {
        if (amount <= 0) throw new CustomError('Amount to deduct must be positive.', 400);

        const child = await ChildProfile.findById(childId).session(session);
        if (!child) throw new CustomError(`Child with ID ${childId} not found.`, 404);
        if (child.isArchived) throw new CustomError('Cannot deduct funds from an archived child profile.', 400);
        if (child.walletBalance < amount) throw new CustomError('Insufficient funds in child wallet.', 400);

        child.walletBalance -= amount;
        await child.save({ session });

        await AccountingService.recordTransaction({
            type: TRANSACTION_TYPES.FINANCIAL_PURCHASE,
            amount: amount,
            currency: currency,
            description: description,
            debitAccount: 'ChildWallet',
            creditAccount: 'SystemSales',
            user: details.buyerId,
            child: childId,
            school: child.school,
            provider: 'internal',
            providerTransactionId: details.masterOrderId,
            details: details
        }, session);

        logger.info(`Funds deducted: ${amount} ${currency} from child ${childId}'s wallet. New balance: ${child.walletBalance}.`);
        return child;
    }
}

module.exports = WalletService;