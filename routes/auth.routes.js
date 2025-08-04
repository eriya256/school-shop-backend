// backend/routes/auth.routes.js
const express = require('express');
const router = express.Router();

const { register, login, logout, getMe, updatePassword } = require('../controllers/auth.controller');
const { registerValidator, loginValidator, updatePasswordValidator } = require('../utils/validators/auth.validator');
const { validate } = require('../middleware/validation.middleware');
const { protect } = require('../middleware/auth.middleware');
const { authLimiter, strictLimiter } = require('../middleware/rateLimit.middleware'); // <-- Import strictLimiter

// Public routes with standard auth limiting
router.post('/register', authLimiter, registerValidator, validate, register);
router.post('/login', authLimiter, loginValidator, validate, login);

// Private routes
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);

// --- ADD THIS NEW ROUTE WITH STRICT RATE LIMITING ---
router.patch(
    '/updatepassword', 
    protect, 
    strictLimiter, 
    updatePasswordValidator, 
    validate, 
    updatePassword
);

module.exports = router;