const { body } = require('express-validator');
const { PAYMENT_PROVIDERS } = require('../../config/constants'); // Use constants for providers

exports.initiatePaymentValidator = [
  body('provider')
    .notEmpty()
    .withMessage('Payment provider is required.')
    .isIn(Object.values(PAYMENT_PROVIDERS))
    .withMessage('Invalid payment provider.'),
  body('childId')
    .notEmpty()
    .withMessage('Child ID is required.')
    .isMongoId()
    .withMessage('Invalid Child ID format.'),
  body('amount')
    .notEmpty()
    .withMessage('Amount is required.')
    .isNumeric()
    .withMessage('Amount must be a number.')
    .toFloat()
    .isFloat({ gt: 0 })
    .withMessage('Amount must be a positive number.'),
  body('currency')
    .optional() // Currency might have a default set by the service
    .isString()
    .trim()
    .toUpperCase(),
  body('customerMsisdn') // Mobile money phone number
    .notEmpty()
    .withMessage('Customer mobile number (MSISDN) is required.')
    .isMobilePhone('any', { strictMode: false }) // Validate as a mobile number. Adjust locale if specific country.
    .withMessage('Please provide a valid mobile phone number.'),
  body('payerMessage').optional().isString().trim().escape().isLength({ max: 250 }).withMessage('Payer message too long.'),
  body('payeeNote').optional().isString().trim().escape().isLength({ max: 250 }).withMessage('Payee note too long.'),
];