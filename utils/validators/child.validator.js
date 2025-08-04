const { body, param } = require('express-validator');
const validator = require('validator'); // Direct use of validator for some checks
const ChildProfile = require('../../models/ChildProfile.model'); // For custom validation existence check
const User = require('../../models/User.model'); // To validate guardian existence if needed

// --- FIX: Reverted to check for 'childId' for routes like /:childId/top-up ---
// but also check for 'id' for routes like /children/:id
// The best fix is to have two validators or make the param name consistent.
// Let's make this one generic.
const validateMongoId = (paramName) => 
    param(paramName)
      .notEmpty().withMessage(`${paramName} is required.`)
      .isMongoId().withMessage(`Invalid ${paramName} format.`);

exports.childIdValidator = validateMongoId('childId');
exports.idValidator = validateMongoId('id');

exports.childActivationValidator = [
    body('token')
      .notEmpty()
      .withMessage('Activation token is required.')
      .isString()
      .withMessage('Token must be a string.')
      .isLength({ min: 10, max: 50 })
      .withMessage('Invalid token length.'),
];

exports.addChildDetailsValidator = [
    body('firstName')
      .notEmpty()
      .withMessage('First name is required for child.')
      .trim()
      .escape(),
    body('lastName')
      .notEmpty()
      .withMessage('Last name is required for child.')
      .trim()
      .escape(),
    body('dateOfBirth')
      .notEmpty()
      .withMessage('Date of Birth is required for child.')
      .isISO8601()
      .withMessage('Invalid Date of Birth format. Use YYYY-MM-DD.'),
    body('gender')
      .notEmpty()
      .withMessage('Gender is required.')
      .isIn(['Male', 'Female', 'Other'])
      .withMessage('Invalid gender value.'),
    body('schoolIdNumber')
      .notEmpty()
      .withMessage('School ID Number is required for child.')
      .isString()
      .withMessage('School ID Number must be a string.'),
    body('grade')
      .notEmpty()
      .withMessage('Grade is required for child.')
      .isString()
      .withMessage('Grade must be a string.'),
    body('walletPin')
      .notEmpty()
      .withMessage('Wallet PIN is required for child.')
      .isLength({ min: 4, max: 4 })
      .withMessage('Wallet PIN must be exactly 4 digits.'),
    body('primaryGuardianEmail')
      .notEmpty()
      .withMessage('Primary Guardian Email is required.')
      .isEmail()
      .withMessage('Please provide a valid email for the primary guardian.')
      .normalizeEmail(),
    body('schoolId')
      .notEmpty()
      .withMessage('School ID is required.')
      .isMongoId()
      .withMessage('Invalid School ID format.'),
];

exports.updateChildProfileValidator = [
    param('id')
      .notEmpty().withMessage('Child ID is required.')
      .isMongoId().withMessage('Invalid Child ID format.'),
    body('firstName').optional().trim().escape(),
    body('lastName').optional().trim().escape(),
    body('dateOfBirth').optional().isISO8601().withMessage('Invalid date of birth format.'),
    body('gender').optional().isIn(['Male', 'Female', 'Other']).withMessage('Invalid gender value.'),
    body('grade').optional().isString(),
    body('status').optional().isIn(['ACTIVE', 'SUSPENDED', 'INACTIVE']).withMessage('Invalid child status.'),
];