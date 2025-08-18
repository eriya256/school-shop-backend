// backend/controllers/notification.controller.js
const mongoose = require('mongoose');
const Notification = mongoose.model('Notification');
const asyncHandler = require('../utils/asyncHandler');
const CustomError = require('../utils/CustomError');

const getMyNotifications = asyncHandler(async (req, res, next) => {
  const recipientId = req.user.id;
  
  // --- FIX: Query by 'recipient' instead of 'recipient' ---
  const notifications = await Notification.find({ recipient: recipientId })
    .sort({ createdAt: -1 })
    .limit(100);

  // --- FIX: Query by 'recipient' ---
  const unreadCount = await Notification.countDocuments({ recipient: recipientId, isRead: false });

  res.status(200).json({
    success: true,
    count: notifications.length,
    unreadCount,
    data: notifications,
  });
});

const markAsRead = asyncHandler(async (req, res, next) => {
  const notificationId = req.params.id;
  const userId = req.user.id;

  const notification = await Notification.findById(notificationId);

  if (!notification) {
    return next(new CustomError('Notification not found.', 404));
  }

  // --- FIX: Check against 'recipient' field ---
  if (notification.recipient.toString() !== userId) {
    return next(new CustomError('Not authorized to update this notification.', 403));
  }
  
  notification.isRead = true;
  await notification.save();

  res.status(200).json({
    success: true,
    data: notification,
  });
});

const markAllAsRead = asyncHandler(async (req, res, next) => {
  const recipientId = req.user.id;

  // --- FIX: Query by 'recipient' ---
  await Notification.updateMany(
    { recipient: recipientId, isRead: false },
    { $set: { isRead: true } }
  );

  res.status(200).json({
    success: true,
    message: 'All notifications have been marked as read.',
  });
});

module.exports = {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
};