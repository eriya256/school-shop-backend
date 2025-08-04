/**
 * Placeholder for general validation utilities.
 * Most granular validation is handled by `express-validator` and `auth.validator.js`, `child.validator.js` etc.
 * This file can be expanded if non-route-specific data validation logic is needed.
 */
class ValidationHelper {
  // Example: Check if a value is a valid MongoDB ObjectId string (can be used manually in services)
  static isValidObjectId(id) {
    const mongoose = require('mongoose'); // Import locally to avoid circular dependency
    return mongoose.Types.ObjectId.isValid(id);
  }

  // Example: Basic email format check (if not using a library)
  static isValidEmailFormat(email) {
      const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
      return emailRegex.test(email);
  }

  // Example: Check if a value is an integer
  static isInteger(value) {
    return Number.isInteger(value);
  }
}

module.exports = ValidationHelper;