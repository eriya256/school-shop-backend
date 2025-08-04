// backend/models/Notification.model.js
const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
  // The user to whom this notification belongs
  recipient: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true,
    index: true, // Index for fast querying
  },
  // A short, bold title for the notification
  title: {
    type: String,
    required: [true, 'Notification must have a title.'],
    trim: true,
  },
  // The full descriptive message
  message: {
    type: String,
    required: [true, 'Notification must have a message.'],
  },
  // The category for UI grouping and icon selection
  type: {
    type: String,
    required: true,
    enum: [
      'WALLET_TOPUP_SUCCESS', 'WALLET_TOPUP_FAIL', 'WALLET_LOW_BALANCE', 'ITEM_REFUND_SUCCESS',
      'ORDER_CONFIRMATION', 'ITEM_REDEEMED', 'ITEM_EXPIRING_SOON', 'ORDER_CANCELLED',
      'GUARDIAN_INVITED', 'GUARDIAN_ADDED', 'ROLE_CHANGED', 'CHILD_ACTIVATED',
      'NEW_REQUIRED_ITEM', 'PLATFORM_ANNOUNCEMENT',
      'CHILD_ARCHIVED_BY_PARENT',
      'SCHOOL_ANNOUNCEMENT', // <-- ADD THIS LINE
    ]
  },
  // The primary new field for the notification center UI
  isRead: {
    type: Boolean,
    default: false,
  },
  // Link to the relevant part of the app (e.g., an order or child page)
  relatedEntity: {
    id: { type: mongoose.Schema.ObjectId },
    model: { type: String }, // e.g., 'MasterOrder', 'ChildProfile'
  },
}, { 
  timestamps: true 
});

const Notification = mongoose.model('Notification', NotificationSchema);

module.exports = Notification;