//
// Filename: services/core/validation.service.js
// Purpose: Centralizes validation rules for reuse across controllers.
//
const { body, validationResult } = require('express-validator');

// Validation rules for a single School record
const schoolValidationRules = () => [
    body('name').notEmpty().withMessage('School name is required').trim(),
    body('address').notEmpty().withMessage('School address is required').trim(),
    body('city').notEmpty().withMessage('City is required').trim(),
    body('country').notEmpty().withMessage('Country is required').trim(),
    body('mainContactEmail').isEmail().withMessage('A valid contact email is required.').normalizeEmail(),
    body('mainContactPhone').notEmpty().withMessage('A contact phone number is required.').trim(),
    body('currency').optional().isIn(['UGX', 'USD']).withMessage('Invalid currency.'),
    body('schoolType').optional().isIn(['Primary', 'Secondary', 'International', 'Nursery', 'Vocational']).withMessage('Invalid school type.'),
    body('platformPlan').optional().isIn(['Free', 'Basic', 'Premium']).withMessage('Invalid platform plan.'),
    body('registrationNumber').optional({ checkFalsy: true }).trim(),
    body('tinNumber').optional({ checkFalsy: true }).trim(),
    body('schoolLogoUrl').optional({ checkFalsy: true }).isURL().withMessage('Please provide a valid URL for the school logo.'),
];

// This helper function allows us to run express-validator rules on a plain object,
// which is perfect for validating each row of a CSV.
const validateObject = async (data, rules) => {
    const req = { body: data }; // Mock the request object
    
    // Run all validation rules on the mocked request
    await Promise.all(rules().map(validation => validation.run(req)));
    
    const errors = validationResult(req);
    
    if (errors.isEmpty()) {
        return { isValid: true, errors: [] };
    }
    
    return { isValid: false, errors: errors.array() };
};

module.exports = {
    schoolValidationRules,
    validateObject
};
