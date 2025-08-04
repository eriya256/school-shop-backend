// backend/utils/validators/auth.validator.js
const { body } = require('express-validator');
const User = require('../../models/User.model');

exports.registerValidator = [
  body('firstName')
    .notEmpty().withMessage('First name is required.').trim().escape(),
  body('lastName')
    .notEmpty().withMessage('Last name is required.').trim().escape(),
  body('email')
    .notEmpty().withMessage('Email is required.')
    .isEmail().withMessage('Please provide a valid email.')
    .normalizeEmail()
    .custom(async (email) => {
      const user = await User.findOne({ email });
      if (user) {
        throw new Error('A user with this email already exists.');
      }
    }),
  body('phone')
    .notEmpty().withMessage('Phone number is required.')
    .isMobilePhone('any', { strictMode: false }).withMessage('Please provide a valid phone number.'),
  body('password')
    .notEmpty().withMessage('Password is required.')
    .isLength({ min: 6 }).withMessage('Password must be at least 6 characters long.'),
  // --- THIS IS THE FIX ---
  // The rule requiring a 'role' from the client has been completely removed.
];

exports.loginValidator = [
  body('email')
    .notEmpty().withMessage('Email is required.')
    .isEmail().withMessage('Please provide a valid email.')
    .normalizeEmail(),
  body('password')
    .notEmpty().withMessage('Password is required.'),
];

// --- ADD THIS NEW EXPORT ---
exports.updatePasswordValidator = [
  body('currentPassword')
    .notEmpty().withMessage('Current password is required.'),
  body('newPassword')
    .notEmpty().withMessage('New password is required.')
    .isLength({ min: 6 }).withMessage('New password must be at least 6 characters long.'),
  body('confirmPassword')
    .notEmpty().withMessage('Please confirm your new password.')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('New passwords do not match.');
      }
      return true;
    }),
];