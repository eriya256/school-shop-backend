const CustomError = require('../utils/CustomError');

// Handles sending a formatted error response during development
const sendErrorDev = (err, res) => {
  res.status(err.statusCode).json({
    status: err.status,
    error: err,
    message: err.message,
    stack: err.stack,
  });
};

// Handles sending a formatted error response during production
const sendErrorProd = (err, res) => {
  // Operational, trusted error: send message to client
  if (err.isOperational) {
    // SECURITY IMPROVEMENT (Point F): Sanitize sensitive authentication errors
    // If it's a 401 error related to authentication, provide a generic message.
    if (err.statusCode === 401 && err.message.includes('credentials')) {
        res.status(401).json({
            status: 'fail',
            message: 'Invalid email or password', // Generic message for login
        });
    } else if (err.statusCode === 401 && err.message.includes('authorized')) {
        // For token-related authorization errors, also generic
        res.status(401).json({
            status: 'fail',
            message: 'Unauthorized access',
        });
    } else {
        res.status(err.statusCode).json({
            status: err.status,
            message: err.message,
        });
    }
  }
  // Programming or other unknown error: don't leak error details
  else {
    // 1) Log programming errors (for us to debug)
    console.error('UNEXPECTED SERVER ERROR 💥', err); // Using console.error directly if logger fails

    // 2) Send generic message to client
    res.status(500).json({
      status: 'error',
      message: 'Something went very wrong on our end!',
    });
  }
};

// This is the main error handling middleware function
module.exports = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  if (process.env.NODE_ENV === 'development') {
    sendErrorDev(err, res);
  } else if (process.env.NODE_ENV === 'production') {
    let error = { ...err };
    error.message = err.message; // Ensure message property is copied

    // Example of handling specific Mongoose errors in production (if needed)
    // if (error.name === 'CastError') error = handleCastErrorDB(error);
    // if (error.code === 11000) error = handleDuplicateFieldsDB(error); // Duplicate unique field
    // if (error.name === 'ValidationError') error = handleValidationErrorDB(error); // Mongoose validation failed
    
    sendErrorProd(error, res);
  }
};