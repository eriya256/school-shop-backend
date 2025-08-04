// services/core/accounting.service.js

const { v4: uuidv4 } = require('uuid');
const Transaction = require('../../models/Transaction.model');
const CustomError = require('../../utils/CustomError');
const logger = require('../../utils/logger');

/**
 * A low-level service for recording all financial and audit transactions.
 * It has no dependencies on other services to prevent circular imports.
 */
class AccountingService {
    /**
     * The single, pure function to record ANY transaction.
     * @param {object} transactionData - The complete data for the transaction.
     * @param {mongoose.ClientSession} [session] - Optional Mongoose session for transactions.
     * @returns {Promise<Transaction>}
     */
    static async recordTransaction(transactionData, session = null) {
        // Basic validation
        if (!transactionData.type || !transactionData.description) {
            throw new CustomError('Missing required fields (type, description) for transaction recording.', 400);
        }
        if (transactionData.type.startsWith('FINANCIAL') && (!transactionData.amount || !transactionData.currency)) {
            throw new CustomError('Financial transactions require amount and currency.', 400);
        }

        const newTransactionData = {
            transactionId: `TRN_${uuidv4()}`,
            ...transactionData
        };

        try {
            const createdTransactionArray = await Transaction.create([newTransactionData], { session });
            const createdTransaction = createdTransactionArray[0];
            
            logger.info(`Accounting: ${createdTransaction.type} - Desc: ${createdTransaction.description}. Trans ID: ${createdTransaction.transactionId}`);
            
            return createdTransaction;
        } catch (error) {
            logger.error(`Error recording transaction (Type: ${transactionData.type}): ${error.message}`, {
                details: transactionData,
                db_error: error
            });
            // Re-throw a standardized error
            throw new CustomError(`Failed to record transaction: ${error.message}`, 500);
        }
    }
}

module.exports = AccountingService;