const logger = require('../../utils/logger');
// const nodemailer = require('nodemailer'); // Future: Install and use nodemailer for real emails

class EmailService {
    // constructor() {
    //     // For production: Initialize nodemailer transporter
    //     this.transporter = nodemailer.createTransport({ /* ... your SMTP config ... */ });
    // }

    /**
     * Sends an email to a recipient.
     * This is a mocked service for development. In production, connect to a real email provider.
     * @param {string} to - Recipient email address.
     * @param {string} subject - Email subject.
     * @param {string} text - Plain text body.
     * @param {string} html - HTML body.
     */
    static async sendEmail(to, subject, text, html) {
        // --- IMPORTANT: REAL EMAIL SERVICE INTEGRATION GOES HERE IN PRODUCTION ---
        // For development, we just log the email content.
        logger.info(`MOCK EMAIL SENT:`);
        logger.info(`  To: ${to}`);
        logger.info(`  Subject: ${subject}`);
        logger.debug(`  Text: ${text.substring(0, 100)}...`);
        logger.debug(`  HTML: ${html ? html.substring(0, 100) + '...' : 'N/A'}`);
        // Example for real sending:
        // const info = await this.transporter.sendMail({ from: '"Your School" <no-reply@schoolhub.com>', to, subject, text, html });
        // logger.info('Message sent: %s', info.messageId);
        // --- END REAL EMAIL SERVICE INTEGRATION ---

        return { success: true, message: 'Mock email sent' };
    }

    /**
     * Prepares and sends an activation email for a new child/parent link.
     * @param {object} options
     * @param {string} options.recipientEmail
     * @param {string} options.childName
     * @param {string} options.schoolName
     * @param {string} options.activationToken
     */
    static async sendChildActivationEmail({ recipientEmail, childName, schoolName, activationToken }) {
        const subject = `Welcome to School Hub - Activate ${childName}'s Profile at ${schoolName}`;
        const activationLink = `${process.env.FRONTEND_URL}/activate-child?token=${activationToken}`; // Example link
        const text = `Dear Parent, your child ${childName} at ${schoolName} has been enrolled in the School Hub platform. Please use this token to activate their profile: ${activationToken}. Or click the link: ${activationLink}`;
        const html = `
            <p>Dear Parent,</p>
            <p>Your child <strong>${childName}</strong> at <strong>${schoolName}</strong> has been enrolled in the School Hub platform.</p>
            <p>Please use the following activation token to link their profile to your account:</p>
            <h3 style="color:#007bff;">${activationToken}</h3>
            <p>Alternatively, click this link to activate: <a href="${activationLink}">${activationLink}</a></p>
            <p>This token is valid for 24 hours.</p>
            <p>Thank you,</p>
            <p>The School Hub Team</p>
        `;
        return this.sendEmail(recipientEmail, subject, text, html);
    }
}

module.exports = EmailService;