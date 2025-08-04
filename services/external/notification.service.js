// backend/services/external/notification.service.js
const Notification = require('../../models/Notification.model');
const User = require('../../models/User.model');
const logger = require('../../utils/logger');
const { ROLES } = require('../../config/constants');
// const EmailService = require('./email.service');
// const SmsService = require('./sms.service');

const getPreferenceForType = (type) => {
  const mapping = {
    WALLET_TOPUP_SUCCESS: { email: 'walletTopUp', sms: null },
    ORDER_CONFIRMATION: { email: 'orderConfirmation', sms: 'orderConfirmation' },
    ITEM_REDEEMED: { email: 'itemRedeemed', sms: 'itemRedeemed' },
    NEW_REQUIRED_ITEM: { email: 'newRequiredItem', sms: null },
    SCHOOL_ANNOUNCEMENT: { email: 'schoolAnnouncements', sms: 'schoolAnnouncements' },
    CHILD_STATUS_CHANGE: { email: 'childStatusChange', sms: 'childStatusChange' },
    default: { email: null, sms: null },
  };
  return mapping[type] || mapping.default;
};

class NotificationService {
  static async createNotification({ recipientId, type, data, relatedEntity }, session = null) {
    const recipient = await User.findById(recipientId).select('+notificationPreferences').session(session);
    if (!recipient) {
      logger.warn(`Notification creation skipped: Recipient user ${recipientId} not found for type ${type}.`);
      return;
    }

    let title = '';
    let message = '';

    switch (type) {
      case 'WALLET_TOPUP_SUCCESS':
        title = 'Wallet Top-up Successful';
        message = `Your wallet top-up of ${data.currency} ${data.amount.toLocaleString()} for ${data.childName} was successful. New balance is ${data.currency} ${data.newBalance.toLocaleString()}.`;
        break;
      case 'ORDER_CONFIRMATION':
        title = 'Order Placed Successfully';
        message = `Your order #${data.orderId.slice(-6).toUpperCase()} for ${data.childName} totaling ${data.currency} ${data.totalAmount.toLocaleString()} has been placed.`;
        break;
      case 'GUARDIAN_ADDED':
        title = 'New Guardian Added';
        message = `${data.inviteeName} is now a ${data.role} for ${data.childName}.`;
        break;
      case 'CHILD_ACTIVATED':
        title = 'Activate Your Child\'s Account';
        message = `The profile for ${data.childName} at ${data.schoolName} is ready. Use this token to link them to your account: ${data.activationToken}`;
        break;
      case 'CHILD_ARCHIVED_BY_PARENT':
        title = 'Child Profile Archived';
        message = `The profile for ${data.childName} was archived by guardian ${data.parentEmail}.`;
        break;
      case 'CHILD_STATUS_CHANGE':
        title = `Child Account ${data.status === 'suspended' ? 'Suspended' : 'Activated'}`;
        message = `${data.childName}'s account has been ${data.status}.`;
        break;
      case 'NEW_REQUIRED_ITEM':
        title = 'New Required Item Added';
        message = `A new required item "${data.itemName}" has been added for ${data.schoolName}. Quantity needed: ${data.quantity}.`;
        break;
      case 'VENDOR_SETTLEMENT_SUCCESS':
        title = 'Vendor Settlement Completed';
        message = `Settlement batch ${data.batchId} completed. ${data.successCount} vendors were paid a total of ${data.currency} ${data.totalPayout.toLocaleString()}.`;
        break;
      case 'VENDOR_SETTLEMENT_FAILURE':
        title = 'Vendor Settlement Completed with Issues';
        message = `Settlement batch ${data.batchId} completed. ${data.failureCount} out of ${data.totalVendors} vendors failed to receive payment. Please review the report.`;
        break;
      case 'NEW_SCHOOL_ONBOARDED':
        title = 'New School Onboarded';
        message = `The school "${data.schoolName}" has been created on the platform by ${data.adminEmail}.`;
        break;
      case 'NEW_VENDOR_REGISTERED':
        title = 'New Vendor Registered';
        message = `A new vendor, ${data.vendorName} (${data.vendorEmail}), has registered on the platform.`;
        break;
      case 'PROTECTED_ACTION_ATTEMPT':
        title = 'Security Alert: Protected Action Blocked';
        message = `User ${data.actorEmail} (Role: ${data.actorRole}) attempted a protected action: ${data.action}. The request was blocked.`;
        break;
      case 'NEW_PRODUCT_CREATED':
        title = 'New Product Added';
        message = `A new product "${data.productName}" priced at ${data.currency} ${data.price} was added for ${data.schoolName} by vendor ${data.vendorEmail}.`;
        break;
      case 'SCHOOL_ANNOUNCEMENT':
        title = `Message from ${data.schoolName}`;
        message = data.message;
        break;
      default:
        logger.warn(`Attempted to create a notification with an unknown type: ${type}`);
        return;
    }

    await Notification.create([{
      recipient: recipientId,
      title,
      message,
      type,
      relatedEntity,
    }], { session });

    logger.info(`In-app notification '${type}' created for user ${recipientId}.`);

    const prefs = recipient.notificationPreferences;
    const prefKeys = getPreferenceForType(type);

    if (prefKeys.email && prefs.email[prefKeys.email]) {
      logger.info(`User ${recipientId} is opted-in for email type '${prefKeys.email}'. Dispatching mock email.`);
      // EmailService.sendEmail(recipient.email, title, message);
    } else {
      logger.debug(`User ${recipientId} is opted-out for email type '${prefKeys.email}'. Skipping email.`);
    }

    if (prefKeys.sms && prefs.sms[prefKeys.sms]) {
      logger.info(`User ${recipientId} is opted-in for SMS type '${prefKeys.sms}'. Dispatching mock SMS.`);
      // SmsService.sendSms(recipient.phone, message);
    } else {
      logger.debug(`User ${recipientId} is opted-out for SMS type '${prefKeys.sms}'. Skipping SMS.`);
    }
  }

  static async sendNewProductNotification(actorId, schoolName, productName, vendorEmail, price, currency) {
    try {
      const platformOwner = await User.findOne({ role: ROLES.PLATFORM_OWNER });
      if (platformOwner) {
        await this.createNotification({
          recipientId: platformOwner._id,
          type: 'NEW_PRODUCT_CREATED',
          data: {
            title: 'New Product Added',
            message: `A new product "${productName}" priced at ${currency} ${price} was added for ${schoolName} by vendor ${vendorEmail}.`,
            schoolName,
            productName,
            vendorEmail,
            price,
            currency,
            actorId
          }
        });
      }
    } catch (error) {
      logger.error(`Failed to send 'New Product' notification: ${error.message}`);
    }
  }

  // MISSING METHOD - ADD THIS:
  static async sendNewRequiredItemNotification(actorId, schoolName, itemName, quantity, requirementType) {
    try {
      const platformOwner = await User.findOne({ role: ROLES.PLATFORM_OWNER });
      if (platformOwner) {
        await this.createNotification({
          recipientId: platformOwner._id,
          type: 'NEW_REQUIRED_ITEM',
          data: {
            itemName,
            schoolName,
            quantity,
            requirementType,
            actorId
          }
        });
      }
      logger.info(`New required item notification sent for item ${itemName} at school ${schoolName}`);
    } catch (error) {
      logger.error(`Failed to send 'New Required Item' notification: ${error.message}`);
    }
  }

  static async sendChildStatusChange(guardianId, childName, status) {
    try {
      await this.createNotification({
        recipientId: guardianId,
        type: 'CHILD_STATUS_CHANGE',
        data: {
          childName,
          status
        },
        relatedEntity: null
      });
      logger.info(`Child status change notification sent to guardian ${guardianId} for child ${childName} - status: ${status}`);
    } catch (error) {
      logger.error(`Failed to send child status change notification: ${error.message}`);
    }
  }

  static async sendAccountStatusChange(userId, status) {
    try {
      await this.createNotification({
        recipientId: userId,
        type: 'ACCOUNT_STATUS_CHANGE',
        data: {
          status
        },
        relatedEntity: null
      });
      logger.info(`Account status change notification sent to user ${userId} - status: ${status}`);
    } catch (error) {
      logger.error(`Failed to send account status change notification: ${error.message}`);
    }
  }
}

module.exports = NotificationService;