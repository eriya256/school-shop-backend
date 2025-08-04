const BasePaymentAdapter = require('./base.adapter');
const CustomError = require('../../utils/CustomError');

class AirtelAdapter extends BasePaymentAdapter {
  constructor(credentials) {
    super();
  }

  async initiatePayment(paymentData) {
    throw new CustomError('Airtel Money payments are not yet supported.', 501);
  }

  // --- NEW STUBBED METHOD ---
  async initiatePayout(payoutData) {
    throw new CustomError('Airtel Money payouts are not yet supported.', 501);
  }

  async checkTransactionStatus(transactionId) {
    throw new CustomError('Airtel Money payments are not yet supported.', 501);
  }

  handleCallback(callbackData) {
    throw new CustomError('Airtel Money payments are not yet supported.', 501);
  }
}

module.exports = AirtelAdapter;