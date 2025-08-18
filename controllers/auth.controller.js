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
  
  // SAFE APPROACH: Try new method first, fallback to old method
  try {
    if (typeof AuditLogService.getRequestMetadata === 'function' && 
        typeof AuditLogService.logLoginAttempt === 'function') {
      const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(res.req);
      AuditLogService.logLoginAttempt(user._id, true, userAgent, ipAddress);
    } else {
      // Fallback to the old method that works
      AuditLogService.logLogin({ 
        userId: user._id, 
        ipAddress: res.req.ip, 
        userAgent: res.req.headers['user-agent'], 
        success: true 
      });
    }
  } catch (auditError) {
    console.error('Audit logging failed (non-critical):', auditError);
    // Don't let audit logging failure break login
  }
  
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

  // SAFE APPROACH: Try new audit method first, fallback to old
  try {
    if (typeof AuditLogService.getRequestMetadata === 'function') {
      const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);
      await AuditLogService.logEvent(
        'SECURITY_REGISTER',
        user._id,
        {
          description: `New parent registration for email: ${email}`,
          action: 'user_registration'
        },
        userAgent,
        ipAddress
      );
    } else {
      // Fallback to old method
      AuditLogService.logEvent({
        type: 'SECURITY_REGISTER',
        description: `New parent registration for email: ${email}`,
        userId: user._id, 
        ipAddress: req.ip, 
        userAgent: req.headers['user-agent']
      });
    }
  } catch (auditError) {
    console.error('Registration audit logging failed (non-critical):', auditError);
  }
  
  // SAFE NOTIFICATION APPROACH: Don't let notifications break registration
  try {
    if (typeof NotificationService.sendWelcomeNotification === 'function') {
      await NotificationService.sendWelcomeNotification(user._id);
    }
  } catch (notificationError) {
    console.error("Failed to send welcome notification (non-critical):", notificationError);
    // Don't break registration if notification fails
  }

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
    // SAFE APPROACH: Log failed login attempt without breaking flow
    try {
      if (typeof AuditLogService.getRequestMetadata === 'function' && 
          typeof AuditLogService.logLoginAttempt === 'function') {
        const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);
        if (user) {
          await AuditLogService.logLoginAttempt(user._id, false, userAgent, ipAddress, 'Invalid password');
        }
      } else if (user) {
        // Fallback method
        AuditLogService.logLogin({ 
          userId: user._id, 
          ipAddress: req.ip, 
          userAgent: req.headers['user-agent'], 
          success: false,
          reason: 'Invalid password'
        });
      }
    } catch (auditError) {
      console.error('Failed login audit logging failed (non-critical):', auditError);
    }
    
    return next(new CustomError('Invalid credentials', 401));
  }
  
  sendTokenResponse(user, 200, res);
});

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

  // SAFE APPROACH: Try new audit method first, fallback to old
  try {
    if (typeof AuditLogService.getRequestMetadata === 'function' && 
        typeof AuditLogService.logPasswordChange === 'function') {
      const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);
      await AuditLogService.logPasswordChange(user._id, userAgent, ipAddress);
    } else {
      // Fallback to old method
      AuditLogService.logEvent({
        type: 'SECURITY_PASSWORD_CHANGE',
        description: `User ${user._id} successfully changed their password.`,
        userId: user._id,
        ipAddress: req.ip,
      });
    }
  } catch (auditError) {
    console.error('Password change audit logging failed (non-critical):', auditError);
  }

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
    // SAFE APPROACH: Try new audit method first, fallback to old
    try {
      if (typeof AuditLogService.getRequestMetadata === 'function') {
        const { userAgent, ipAddress } = AuditLogService.getRequestMetadata(req);
        await AuditLogService.logEvent(
          'SECURITY_LOGOUT',
          req.user.id,
          {
            action: 'user_logout'
          },
          userAgent,
          ipAddress
        );
      } else {
        // Fallback to old method
        AuditLogService.logLogout({
          userId: req.user.id,
          ipAddress: req.ip,
          userAgent: req.headers['user-agent']
        });
      }
    } catch (auditError) {
      console.error('Logout audit logging failed (non-critical):', auditError);
    }
  }
  
  // 🔧 FIXED: Properly clear the cookie instead of setting it to 'none'
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'Strict',
    expires: new Date(0) // Set to past date to clear
  };
  
  if (process.env.NODE_ENV === 'production') {
    cookieOptions.secure = true;
  }
  
  res.clearCookie('token', cookieOptions);
  res.status(200).json({ success: true, data: {}, });
});