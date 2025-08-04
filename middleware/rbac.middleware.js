const CustomError = require('../utils/CustomError');

/**
 * Middleware for Role-Based Access Control (RBAC).
 * Checks if the authenticated user's role is in the list of allowed roles.
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new CustomError('You do not have permission to perform this action', 403)
      );
    }
    next();
  };
};

/**
 * Middleware to authorize ONLY the Super Admin.
 * Checks if the user's ID matches the one in the environment variables.
 * This provides a hardcoded, ultimate level of security for critical actions.
 */
const authorizeSuperAdmin = (req, res, next) => {
  // Check if the environment variable is set
  if (!process.env.SUPER_ADMIN_USER_ID) {
    console.error('CRITICAL SECURITY ALERT: SUPER_ADMIN_USER_ID is not set in .env file!');
    return next(new CustomError('Action cannot be performed due to server misconfiguration.', 500));
  }

  // Check if the logged-in user's ID matches the super admin ID
  if (!req.user || req.user.id !== process.env.SUPER_ADMIN_USER_ID) {
    return next(
      new CustomError('This action is restricted to the primary platform owner only.', 403)
    );
  }

  next();
};

module.exports = {
  authorize,
  authorizeSuperAdmin,
};