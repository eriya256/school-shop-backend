// --- START OF FILE adapters/payment/base.adapter.js ---
/**
 * Abstract base class for payment adapters.
 * All payment adapters should extend this class and implement its methods.
 * @class BasePaymentAdapter
 */
class BasePaymentAdapter {
  constructor() {
    if (this.constructor === BasePaymentAdapter) {
      throw new Error("Abstract classes can't be instantiated.");
    }
  }

  /**
   * Initiates a payment request (collection from a customer).
   * @param {object} paymentData - Data for the payment.
   * @returns {Promise<object>}
   */
  async initiatePayment(paymentData) {
    throw new Error('Method "initiatePayment()" must be implemented.');
  }

  /**
   * Initiates a payout (disbursement to a recipient).
   * @param {object} payoutData - Data for the payout.
   * @returns {Promise<object>}
   */
  async initiatePayout(payoutData) {
    throw new Error('Method "initiatePayout()" must be implemented.');
  }

  /**
   * Checks the status of a transaction.
   * @param {string} transactionId - The transaction ID to check.
   * @returns {Promise<object>}
   */
  async checkTransactionStatus(transactionId) {
    throw new Error('Method "checkTransactionStatus()" must be implemented.');
  }

  /**
   * Handles a provider callback.
   * @param {object} callbackData - Data from the provider's webhook.
   * @returns {object}
   */
  handleCallback(callbackData) {
    throw new Error('Method "handleCallback()" must be implemented.');
  }
}

module.exports = BasePaymentAdapter;
// --- END OF FILE adapters/payment/base.adapter.js ---