// backend/services/external/notification.service.js
const Notification = require('../../models/Notification.model');
const User = require('../../models/User.model');
const logger = require('../../utils/logger');
const { ROLES } = require('../../config/constants');
// const EmailService = require('./email.service');
// const SmsService = require('./sms.service');

const getPreferenceForType = (type) => {
  const mapping = {
    WALLET_TOP_UP: { email: 'walletTopUp', sms: null },
    WALLET_TOPUP_SUCCESS: { email: 'walletTopUp', sms: null }, // Alias for WALLET_TOP_UP
    ORDER_CONFIRMATION: { email: 'orderConfirmation', sms: 'orderConfirmation' },
    ITEM_REDEEMED: { email: 'itemRedeemed', sms: 'itemRedeemed' },
    NEW_REQUIRED_ITEM: { email: 'newRequiredItem', sms: null },
    SCHOOL_ANNOUNCEMENT: { email: 'schoolAnnouncements', sms: 'schoolAnnouncements' },
    SYSTEM_ALERT: { email: 'systemAlerts', sms: 'systemAlerts' },
    CHILD_ARCHIVED_BY_PARENT: { email: 'systemAlerts', sms: 'systemAlerts' },
    entitlement_expired_refunded: { email: 'orderConfirmation', sms: 'orderConfirmation' },
    entitlement_cancelled_refunded: { email: 'orderConfirmation', sms: 'orderConfirmation' },
    CHILD_ACTIVATED: { email: 'systemAlerts', sms: null },
    GUARDIAN_ADDED: { email: 'systemAlerts', sms: null },
    VENDOR_SETTLEMENT_SUCCESS: { email: 'systemAlerts', sms: null },
    VENDOR_SETTLEMENT_FAILURE: { email: 'systemAlerts', sms: null },
    default: { email: null, sms: null },
  };
  return mapping[type] || mapping.default;
};

class NotificationService {
  static async createNotification({ recipientId, type, data, relatedEntity, school, createdBy }, session = null) {
    const recipient = await User.findById(recipientId).select('+notificationPreferences').session(session);
    if (!recipient) {
      logger.warn(`Notification creation skipped: Recipient user ${recipientId} not found for type ${type}.`);
      return;
    }

    let title = '';
    let message = '';

    switch (type) {
      case 'WALLET_TOPUP_SUCCESS': // Fall-through to handle alias
      case 'WALLET_TOP_UP':
        title = 'Wallet Top-up Successful';
        message = `Your wallet top-up of ${data.currency} ${data.amount.toLocaleString()} for ${data.childName} was successful. New balance is ${data.currency} ${data.newBalance.toLocaleString()}.`;
        break;
      case 'ORDER_CONFIRMATION':
        title = 'Order Placed Successfully';
        message = `Your order #${data.orderId.slice(-6).toUpperCase()} for ${data.childName} totaling ${data.currency} ${data.totalAmount.toLocaleString()} has been placed.`;
        break;
      case 'ITEM_REDEEMED':
        title = 'Item Redeemed';
        message = `${data.childName} has redeemed ${data.itemName} from ${data.vendorName}.`;
        break;
      case 'NEW_REQUIRED_ITEM':
        title = 'New Required Item Added';
        message = `A new required item "${data.itemName}" has been added for ${data.schoolName}. Quantity needed: ${data.quantity}.`;
        break;
      case 'SCHOOL_ANNOUNCEMENT':
        title = data.title || `Message from ${data.schoolName}`;
        message = data.message;
        break;
      case 'SYSTEM_ALERT':
        title = data.title || 'System Alert';
        message = data.message;
        break;
      case 'CHILD_ARCHIVED_BY_PARENT':
        title = 'Child Profile Archived';
        message = `A child profile for ${data.childName} was archived by parent ${data.parentEmail}.`;
        break;
      case 'entitlement_expired_refunded':
        title = 'Entitlement Refunded';
        message = `An unused entitlement for "${data.productName}" for ${data.childName} expired on ${data.validForDate}, and ${data.currency} ${data.amount.toLocaleString()} has been refunded to their wallet.`;
        break;
      case 'entitlement_cancelled_refunded':
        title = 'Entitlement Cancelled & Refunded';
        message = `An entitlement for "${data.productName}" for ${data.childName} was cancelled. ${data.currency} ${data.amount.toLocaleString()} has been refunded to their wallet.`;
        break;
      case 'CHILD_ACTIVATED':
        title = 'Child Profile Linked';
        message = `The profile for ${data.childName} at ${data.schoolName} has been linked to your account. Your activation token is ${data.activationToken}.`;
        break;
      case 'GUARDIAN_ADDED':
        title = 'New Guardian Access';
        message = `${data.inviteeName} has been added as a "${data.role}" for ${data.childName}. You can now manage their school activities.`;
        break;
      case 'VENDOR_SETTLEMENT_SUCCESS':
        title = 'Vendor Settlement Successful';
        message = `The settlement run for batch ${data.batchId} completed successfully. ${data.successCount}/${data.totalVendors} vendors were paid out, totaling ${data.currency} ${data.totalPayout.toLocaleString()}.`;
        break;
      case 'VENDOR_SETTLEMENT_FAILURE':
        title = 'Vendor Settlement Issues';
        message = `The settlement run for batch ${data.batchId} completed with ${data.failureCount} failures. Please review the settlement report for details.`;
        break;
      default:
        logger.warn(`Attempted to create a notification with an unknown type: ${type}`);
        return;
    }

    // --- THIS IS THE FIX: Changed 'user' to 'recipient' to match the updated model ---
    const notificationData = {
      recipient: recipientId,
      title,
      message,
      type,
      createdBy: createdBy || recipientId,
    };

    const typesRequiringSchool = ['SCHOOL_ANNOUNCEMENT', 'NEW_REQUIRED_ITEM', 'VENDOR_SETTLEMENT_SUCCESS', 'VENDOR_SETTLEMENT_FAILURE'];
    
    if (school) {
      notificationData.school = school;
    } else if (typesRequiringSchool.includes(type)) {
      logger.error(`Cannot create notification of type ${type}: school is required but not provided`);
      return;
    }

    if (relatedEntity) {
      notificationData.metadata = { relatedEntity };
    }

    const notification = await Notification.create([notificationData], { session });

    logger.info(`In-app notification '${type}' created for user ${recipientId}.`);

    if (recipient.notificationPreferences) {
      const prefs = recipient.notificationPreferences;
      const prefKeys = getPreferenceForType(type);

      if (prefKeys.email && prefs.email && prefs.email[prefKeys.email]) {
        logger.info(`User ${recipientId} is opted-in for email type '${prefKeys.email}'. Dispatching mock email.`);
        // EmailService.sendEmail(recipient.email, title, message);
      } else {
        logger.debug(`User ${recipientId} is opted-out for email type '${prefKeys.email}'. Skipping email.`);
      }

      if (prefKeys.sms && prefs.sms && prefs.sms[prefKeys.sms]) {
        logger.info(`User ${recipientId} is opted-in for SMS type '${prefKeys.sms}'. Dispatching mock SMS.`);
        // SmsService.sendSms(recipient.phone, message);
      } else {
        logger.debug(`User ${recipientId} is opted-out for SMS type '${prefKeys.sms}'. Skipping SMS.`);
      }
    }

    return notification[0];
  }

  static async sendWelcomeNotification(userId) {
    try {
      await this.createNotification({
        recipientId: userId,
        type: 'SYSTEM_ALERT',
        data: {
          title: 'Welcome to SchoolShop!',
          message: 'Welcome to SchoolShop! Your account has been created successfully. You can now start managing your child\'s school purchases.'
        },
        createdBy: userId
      });
      logger.info(`Welcome notification sent to user ${userId}`);
    } catch (error) {
      logger.error(`Failed to send welcome notification: ${error.message}`);
      throw error;
    }
  }

  static async sendNewProductNotification(actorId, schoolName, productName, vendorEmail, price, currency, schoolId) {
    try {
      const platformOwner = await User.findOne({ role: ROLES.PLATFORM_OWNER });
      if (platformOwner) {
        await this.createNotification({
          recipientId: platformOwner._id,
          type: 'SYSTEM_ALERT',
          data: {
            title: 'New Product Added',
            message: `A new product "${productName}" priced at ${currency} ${price} was added for ${schoolName} by vendor ${vendorEmail}.`,
          },
          school: schoolId,
          createdBy: actorId
        });
      }
    } catch (error) {
      logger.error(`Failed to send 'New Product' notification: ${error.message}`);
    }
  }

  static async sendNewRequiredItemNotification(actorId, schoolName, itemName, quantity, requirementType, schoolId) {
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
            requirementType
          },
          school: schoolId,
          createdBy: actorId
        });
      }
      logger.info(`New required item notification sent for item ${itemName} at school ${schoolName}`);
    } catch (error) {
      logger.error(`Failed to send 'New Required Item' notification: ${error.message}`);
    }
  }

  static async sendChildStatusChange(guardianId, childName, status, createdBy) {
    try {
      await this.createNotification({
        recipientId: guardianId,
        type: 'SYSTEM_ALERT',
        data: {
          title: `Child Account ${status === 'suspended' ? 'Suspended' : 'Activated'}`,
          message: `${childName}'s account has been ${status}.`
        },
        createdBy: createdBy || guardianId
      });
      logger.info(`Child status change notification sent to guardian ${guardianId} for child ${childName} - status: ${status}`);
    } catch (error) {
      logger.error(`Failed to send child status change notification: ${error.message}`);
    }
  }

  static async sendAccountStatusChange(userId, status, createdBy) {
    try {
      await this.createNotification({
        recipientId: userId,
        type: 'SYSTEM_ALERT',
        data: {
          title: `Account ${status === 'suspended' ? 'Suspended' : 'Activated'}`,
          message: `Your account has been ${status}.`
        },
        createdBy: createdBy || userId
      });
      logger.info(`Account status change notification sent to user ${userId} - status: ${status}`);
    } catch (error) {
      logger.error(`Failed to send account status change notification: ${error.message}`);
    }
  }

  static async sendWalletTopUpNotification(userId, childName, amount, currency, newBalance, createdBy) {
    try {
      await this.createNotification({
        recipientId: userId,
        type: 'WALLET_TOP_UP',
        data: {
          childName,
          amount,
          currency,
          newBalance
        },
        createdBy: createdBy || userId
      });
      logger.info(`Wallet top-up notification sent to user ${userId}`);
    } catch (error) {
      logger.error(`Failed to send wallet top-up notification: ${error.message}`);
    }
  }

  static async sendOrderConfirmationNotification(userId, orderId, childName, totalAmount, currency, createdBy) {
    try {
      await this.createNotification({
        recipientId: userId,
        type: 'ORDER_CONFIRMATION',
        data: {
          orderId,
          childName,
          totalAmount,
          currency
        },
        createdBy: createdBy || userId
      });
      logger.info(`Order confirmation notification sent to user ${userId}`);
    } catch (error) {
      logger.error(`Failed to send order confirmation notification: ${error.message}`);
    }
  }

  static async sendItemRedeemedNotification(userId, childName, itemName, vendorName, createdBy) {
    try {
      await this.createNotification({
        recipientId: userId,
        type: 'ITEM_REDEEMED',
        data: {
          childName,
          itemName,
          vendorName
        },
        createdBy: createdBy || userId
      });
      logger.info(`Item redeemed notification sent to user ${userId}`);
    } catch (error) {
      logger.error(`Failed to send item redeemed notification: ${error.message}`);
    }
  }

  static async sendSchoolAnnouncementNotification(recipientIds, schoolName, message, schoolId, createdBy) {
    try {
      const notifications = recipientIds.map(recipientId => ({
        recipientId,
        type: 'SCHOOL_ANNOUNCEMENT',
        data: {
          schoolName,
          message
        },
        school: schoolId,
        createdBy
      }));

      await Promise.all(notifications.map(notification => this.createNotification(notification)));
      logger.info(`School announcement sent to ${recipientIds.length} recipients`);
    } catch (error) {
      logger.error(`Failed to send school announcement notifications: ${error.message}`);
    }
  }
}

module.exports = NotificationService;