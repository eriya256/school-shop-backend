// --- Code for middleware/validation.middleware.js ---
const { validationResult } = require('express-validator');
const CustomError = require('../utils/CustomError');
const logger = require('../utils/logger'); 

exports.validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const extractedErrors = errors.array().map(err => ({
      message: err.msg,
      field: err.path,
      value: err.value
    }));

    const errorMessage = extractedErrors[0].field ? 
                         `${extractedErrors[0].field}: ${extractedErrors[0].message}` :
                         extractedErrors[0].message;

    logger.warn('Validation Error Occurred:', {
        ip: req.ip,
        method: req.method,
        url: req.originalUrl,
        errors: extractedErrors
    });

    return next(new CustomError(errorMessage, 400, extractedErrors));
  }
  next();
};
// --- End Code ---