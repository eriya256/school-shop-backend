const rateLimit = require('express-rate-limit');

// General purpose limiter for most APIs
exports.apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  message: { status: 'error', message: 'Too many requests from this IP, please try again after 15 minutes.' },
});


// Stricter limiter for authentication routes
exports.authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5, // Limit each IP to 5 requests per 10 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: 'error', message: 'Too many login attempts from this IP, please try again after 10 minutes.' },
});

// Even stricter limiter for sensitive actions like password resets
exports.strictLimiter = rateLimit({
    windowMs: 10 * 60 * 1000, // 10 minutes
    max: 3, // Limit each IP to 3 requests
    standardHeaders: true,
    legacyHeaders: false,
    message: { status: 'error', message: 'Too many attempts for this action, please try again after 10 minutes.' },
});