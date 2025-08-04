// backend/routes/notification.routes.js
const express = require('express');
const router = express.Router();

const {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
} = require('../controllers/notification.controller');

const { protect } = require('../middleware/auth.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware');
const { param } = require('express-validator');
const { validate } = require('../middleware/validation.middleware');

// Apply the 'protect' middleware to all routes in this file
router.use(protect, apiLimiter);

router.get('/', getMyNotifications);

router.patch(
  '/read-all',
  markAllAsRead
);

router.patch(
  '/:id/read',
  param('id').isMongoId().withMessage('Invalid notification ID.'),
  validate,
  markAsRead
);

module.exports = router;