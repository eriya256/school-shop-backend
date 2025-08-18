// models/Notification.model.js
const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
  // --- THIS IS THE FIX: Renamed 'user' to 'recipient' for clarity and consistency ---
  recipient: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: [true, 'Please provide a notification title'],
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  message: {
    type: String,
    required: [true, 'Please provide a notification message'],
    maxlength: [1000, 'Message cannot exceed 1000 characters']
  },
  type: {
    type: String,
    enum: [
      'ORDER_CONFIRMATION',
      'WALLET_TOP_UP', 
      'WALLET_TOPUP_SUCCESS', // Added alias
      'ITEM_REDEEMED',
      'NEW_REQUIRED_ITEM',
      'SCHOOL_ANNOUNCEMENT',
      'SYSTEM_ALERT',
      'CHILD_ARCHIVED_BY_PARENT',
      'entitlement_expired_refunded',
      'entitlement_cancelled_refunded',
      'CHILD_ACTIVATED',
      'GUARDIAN_ADDED',
      'VENDOR_SETTLEMENT_SUCCESS',
      'VENDOR_SETTLEMENT_FAILURE'
    ],
    required: true
  },
  school: {
    type: mongoose.Schema.ObjectId,
    ref: 'School',
    required: function() {
      const typesRequiringSchool = [
        'SCHOOL_ANNOUNCEMENT', 
        'NEW_REQUIRED_ITEM',
        'VENDOR_SETTLEMENT_SUCCESS',
        'VENDOR_SETTLEMENT_FAILURE'
      ];
      return typesRequiringSchool.includes(this.type);
    }
  },
  createdBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: {
    type: Date
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
}, { 
  timestamps: true 
});

// Index for efficient queries
NotificationSchema.index({ recipient: 1, createdAt: -1 });
NotificationSchema.index({ school: 1, type: 1 });
NotificationSchema.index({ recipient: 1, isRead: 1 });

module.exports = mongoose.model('Notification', NotificationSchema);