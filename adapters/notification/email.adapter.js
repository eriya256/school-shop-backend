const logger = require('../../utils/logger'); // Ensure correct path for logger

/**
 * Mock Email Adapter for sending email notifications.
 * In a real application, this would integrate with an email service like SendGrid, Mailgun, AWS SES, etc.
 * For development, it just logs the email details.
 */
class EmailAdapter {
    constructor(config) {
        // config might include API keys, sender email, etc.
        this.config = config || {};
        logger.info('EmailAdapter (MOCKED) initialized.');
    }

    /**
     * Sends an email.
     * @param {string} to - Recipient email address.
     * @param {string} subject - Email subject.
     * @param {string} htmlContent - HTML content of the email body.
     * @param {string} textContent - Plain text content of the email body (for fallback).
     * @returns {Promise<object>} Result of the send operation (mocked success/failure).
     */
    async send(to, subject, htmlContent, textContent) {
        logger.debug(`[MOCKED EMAIL] Sending email to: ${to}`);
        logger.debug(`[MOCKED EMAIL] Subject: ${subject}`);
        logger.debug(`[MOCKED EMAIL] Body (excerpt): ${textContent ? textContent.substring(0, 100) : htmlContent.substring(0, 100)}...`);

        // Simulate a delay or external API call
        await new Promise(resolve => setTimeout(resolve, 100)); 

        // Simulate success
        return { success: true, messageId: `mock_email_${Date.now()}` };
    }
}

module.exports = EmailAdapter;