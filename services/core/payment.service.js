// --- START OF FILE services/core/payment.service.js ---
const MtnAdapter = require('../../adapters/payment/mtn.adapter');
const AirtelAdapter = require('../../adapters/payment/airtel.adapter'); // --- FIX: Now correctly imports the stubbed adapter
const CustomError = require('../../utils/CustomError');
const logger = require('../../utils/logger');

const adapters = {};

// Initialize MTN adapter if credentials are provided in the environment
if (process.env.MTN_API_USER_ID) {
  adapters['mtn'] = new MtnAdapter({
    apiUserId: process.env.MTN_API_USER_ID,
    apiKey: process.env.MTN_API_KEY,
    subscriptionKey: process.env.MTN_SUBSCRIPTION_KEY,
    callbackUrl: process.env.MTN_CALLBACK_URL,
    environment: process.env.MTN_ENVIRONMENT || 'sandbox',
  });
  logger.info('MTN Payment Adapter initialized.');
} else {
  logger.warn('MTN credentials not found in .env, MTN adapter disabled.');
}

// --- FIX: Initialize Airtel adapter (stubbed) if its config exists ---
if (process.env.AIRTEL_CLIENT_ID) {
  adapters['airtel'] = new AirtelAdapter({
    // Add any necessary credentials here in the future
  });
  logger.info('Airtel Payment Adapter initialized (STUBBED).');
} else {
  logger.warn('Airtel credentials not found in .env, Airtel adapter disabled.');
}

/**
 * Gets the appropriate payment adapter for a given provider.
 * @param {string} provider - The payment provider name (e.g., 'mtn').
 * @returns {BasePaymentAdapter}
 */
const getAdapter = (provider) => {
  const adapter = adapters[provider.toLowerCase()];
  if (!adapter) {
    throw new CustomError(`Payment provider '${provider}' is not configured or supported.`, 400);
  }
  return adapter;
};

/**
 * Initiates a payment through the specified provider.
 * @param {string} provider - The payment provider name.
 * @param {object} paymentData - The data for the payment.
 * @returns {Promise<object>}
 */
const initiatePayment = async (provider, paymentData) => {
  const adapter = getAdapter(provider);
  return adapter.initiatePayment(paymentData);
};

/**
 * Initiates a payout (disbursement) through the specified provider.
 * @param {object} payoutData - The data for the payout.
 * @returns {Promise<object>}
 */
const initiatePayout = async (payoutData) => {
  const adapter = getAdapter(payoutData.provider);
  return adapter.initiatePayout(payoutData);
};

/**
 * Checks the status of a transaction with the specified provider.
 * @param {string} provider - The payment provider name.
 * @param {string} transactionId - The transaction ID to check.
 * @returns {Promise<object>}
 */
const checkTransactionStatus = async (provider, transactionId) => {
  const adapter = getAdapter(provider);
  return adapter.checkTransactionStatus(transactionId);
};

/**
 * Handles and normalizes a callback from a payment provider.
 * @param {string} provider - The payment provider name.
 * @param {object} callbackData - The raw callback data from the provider.
 * @returns {object}
 */
const handleCallback = (provider, callbackData) => {
  const adapter = getAdapter(provider);
  return adapter.handleCallback(callbackData);
};

module.exports = {
  initiatePayment,
  initiatePayout, // <-- EXPORT THE NEW METHOD
  checkTransactionStatus,
  handleCallback,
};
// --- END OF FILE services/core/payment.service.js ---