// backend/controllers/auth.controller.js
const mongoose = require('mongoose');
const User = mongoose.model('User');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const NotificationService = require('../services/external/notification.service');
const { ROLES } = require('../config/constants');

const sendTokenResponse = (user, statusCode, res) => {
  const token = user.getSignedJwtToken();
  const options = {
    expires: new Date(Date.now() + process.env.JWT_COOKIE_EXPIRE * 24 * 60 * 60 * 1000),
    httpOnly: true,
    sameSite: 'Strict',
  };
  if (process.env.NODE_ENV === 'production') { options.secure = true; }
  AuditLogService.logLogin({ userId: user._id, ipAddress: res.req.ip, userAgent: res.req.headers['user-agent'], success: true });
  res.status(statusCode).cookie('token', token, options).json({ success: true, });
};

/**
 * @desc    Register a new user (public parent registration)
 * @route   POST /api/v1/auth/register
 * @access  Public
 */
exports.register = asyncHandler(async (req, res, next) => {
  // --- THIS IS THE FIX ---
  // We only destructure the fields we expect from a public user.
  // The 'role' is intentionally ignored for security.
  const { firstName, lastName, email, phone, password } = req.body;

  // Create the user and hardcode the role to 'PARENT' on the backend.
  const user = await User.create({ 
    firstName, 
    lastName, 
    email, 
    phone, 
    password, 
    role: ROLES.PARENT 
  });
  // --- END OF FIX ---

  AuditLogService.logEvent({
      type: 'SECURITY_REGISTER',
      description: `New parent registration for email: ${email}`,
      userId: user._id, ipAddress: req.ip, userAgent: req.headers['user-agent']
  });
  
  // Send welcome notification if you have this service implemented
  // await NotificationService.sendWelcomeNotification(user._id);

  sendTokenResponse(user, 201, res);
});

/**
 * @desc    Login user
 * @route   POST /api/v1/auth/login
 * @access  Public
 */
exports.login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.matchPassword(password))) {
    return next(new CustomError('Invalid credentials', 401));
  }
  sendTokenResponse(user, 200, res);
});

// --- ADD THIS NEW FUNCTION ---
/**
 * @desc    Update user password
 * @route   PATCH /api/v1/auth/updatepassword
 * @access  Private
 */
exports.updatePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user.id).select('+password');

  // 1. Check if current password matches the one in DB
  const isMatch = await user.matchPassword(currentPassword);
  if (!isMatch) {
    return next(new CustomError('Incorrect current password.', 401));
  }

  // 2. Set and save the new password (hashing is handled by the model's pre-save hook)
  user.password = newPassword;
  await user.save();

  AuditLogService.logEvent({
    type: 'SECURITY_PASSWORD_CHANGE',
    description: `User ${user._id} successfully changed their password.`,
    userId: user._id,
    ipAddress: req.ip,
  });

  // 3. Log user out of all other sessions by sending a new token
  sendTokenResponse(user, 200, res);
});

/**
 * @desc    Get current logged in user
 * @route   GET /api/v1/auth/me
 * @access  Private
 */
exports.getMe = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  res.status(200).json({ success: true, data: user, });
});

/**
 * @desc    Log user out / clear cookie
 * @route   POST /api/v1/auth/logout
 * @access  Private
 */
exports.logout = asyncHandler(async (req, res, next) => {
  if(req.user) {
    AuditLogService.logLogout({
      userId: req.user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });
  }
  res.cookie('token', 'none', {
    expires: new Date(Date.now() + 10 * 1000),
    httpOnly: true,
    sameSite: 'Strict'
  });
  res.status(200).json({ success: true, data: {}, });
});