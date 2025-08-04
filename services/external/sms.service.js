const logger = require('../../utils/logger');
// const twilio = require('twilio'); // Future: Install and use Twilio for real SMS

class SmsService {
    // constructor() {
    //     // For production: Initialize Twilio client
    //     this.client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    // }

    /**
     * Sends an SMS to a recipient phone number.
     * This is a mocked service for development. In production, connect to a real SMS provider.
     * @param {string} to - Recipient phone number (e.g., +1234567890).
     * @param {string} message - Text message content.
     */
    static async sendSms(to, message) {
        // --- IMPORTANT: REAL SMS SERVICE INTEGRATION GOES HERE IN PRODUCTION ---
        // For development, we just log the SMS content.
        logger.info(`MOCK SMS SENT:`);
        logger.info(`  To: ${to}`);
        logger.debug(`  Message: ${message}`);
        // Example for real sending:
        // try {
        //   const info = await this.client.messages.create({
        //     body: message,
        //     from: process.env.TWILIO_PHONE_NUMBER, // Your Twilio phone number
        //     to: to
        //   });
        //   logger.info('SMS sent, SID:', info.sid);
        //   return { success: true, message: 'SMS sent' };
        // } catch (error) {
        //   logger.error('Failed to send SMS via Twilio:', error);
        //   return { success: false, message: 'SMS send failed' };
        // }
        // --- END REAL SMS SERVICE INTEGRATION ---
        
        return { success: true, message: 'Mock SMS sent' };
    }
}

module.exports = SmsService;