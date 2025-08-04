const express = require('express');
const router = express.Router();

const {
  initiatePaymentRequest,
  handleMtnCallback
} = require('../controllers/payment.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { verifyMtnWebhookSignature } = require('../middleware/webhook.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware'); // ✅ Import apiLimiter
const { validate } = require('../middleware/validation.middleware'); // <-- Already imported now

// Import specific payment validators
const { initiatePaymentValidator } = require('../utils/validators/payment.validator'); // <-- ADD THIS IMPORT

// Route for internal application payment initiation (e.g., parent topping up wallet)
router.post(
  '/initiate',
  protect,
  authorize('PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,                            // ✅ Apply rate limiter here
  initiatePaymentValidator,              // <-- ADD THIS VALIDATION CHAIN
  validate,                              // <-- ADD THIS TO CHECK VALIDATION RESULTS
  initiatePaymentRequest
);

// --- Webhook Callback Routes ---
router.post(
  '/mtn/callback',
  verifyMtnWebhookSignature,
  handleMtnCallback
);

module.exports = router;