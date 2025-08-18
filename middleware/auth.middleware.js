const jwt = require('jsonwebtoken');
const asyncHandler = require('../utils/asyncHandler');
const CustomError = require('../utils/CustomError');
const User = require('../models/User.model'); // This require is critical

exports.protect = asyncHandler(async (req, res, next) => {
  let token;

  console.log('🔐 PROTECT MIDDLEWARE DEBUG:');
  console.log('🍪 Raw cookies header:', req.headers.cookie);
  console.log('🔑 Authorization header:', req.headers.authorization);

  // Check for token in cookies - FIXED VERSION
  if (req.headers.cookie) {
    // Parse all cookies properly
    const cookies = req.headers.cookie.split(';').reduce((acc, cookie) => {
      const [key, value] = cookie.trim().split('=');
      acc[key] = value;
      return acc;
    }, {});
    
    console.log('🍪 Parsed cookies:', cookies);
    token = cookies.token;
    
    // 🔧 FIXED: Check for invalid token values
    if (token && token !== 'none' && token !== 'null' && token !== 'undefined') {
      console.log('✅ Valid token found in cookies');
    } else {
      console.log('❌ Invalid or cleared token in cookies:', token);
      token = null; // Reset token to null so we don't try to verify it
    }
  }

  // Fallback to Authorization header (for tools like Postman)
  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
    console.log('✅ Token found in Authorization header');
  }

  if (!token) {
    console.log('❌ No valid token found anywhere');
    return next(new CustomError('Not authorized to access this route', 401));
  }

  console.log('🔍 Token (first 20 chars):', token.substring(0, 20) + '...');

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    console.log('✅ Token verified, decoded user ID:', decoded.id);

    // The User model is guaranteed to be available here because of the require at the top
    req.user = await User.findById(decoded.id);

    if (!req.user) {
        console.log('❌ User not found in database');
        // This can happen if a user is deleted but their token is still valid
        return next(new CustomError('The user belonging to this token does no longer exist.', 401));
    }

    if (req.user.isArchived) {
        console.log('❌ User account is archived');
        return next(new CustomError('User account is archived. Access denied.', 403));
    }

    console.log('✅ User authenticated successfully:', req.user.id, req.user.role);
    next();
  } catch (error) {
    console.log('❌ Token verification failed:', error.message);
    return next(new CustomError('Not authorized to access this route, token is invalid or expired', 401));
  }
});