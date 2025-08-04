const logger = require('../../utils/logger'); // Ensure correct path for logger

/**
 * Mock SMS Adapter for sending SMS notifications.
 * In a real application, this would integrate with an SMS gateway like Twilio, Nexmo, local aggregators.
 * For development, it just logs the SMS details.
 */
class SmsAdapter {
    constructor(config) {
        // config might include API keys, sender phone number, etc.
        this.config = config || {};
        logger.info('SmsAdapter (MOCKED) initialized.');
    }

    /**
     * Sends an SMS message.
     * @param {string} to - Recipient phone number (e.g., '+1234567890').
     * @param {string} message - The text content of the SMS.
     * @returns {Promise<object>} Result of the send operation (mocked success/failure).
     */
    async send(to, message) {
        logger.debug(`[MOCKED SMS] Sending SMS to: ${to}`);
        logger.debug(`[MOCKED SMS] Message (excerpt): ${message.substring(0, 100)}...`);

        // Simulate a delay or external API call
        await new Promise(resolve => setTimeout(resolve, 50)); 

        // Simulate success
        return { success: true, messageId: `mock_sms_${Date.now()}` };
    }
}

module.exports = SmsAdapter;