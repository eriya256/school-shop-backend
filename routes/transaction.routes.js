const express = require('express');
const router = express.Router();

const {
  getAllTransactions,
  getTransaction,
} = require('../controllers/transaction.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware'); // General API limiter

// --- Routes ---

// Get all transactions (for auditing/reporting based on roles)
router.get(
  '/',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'PARENT', 'MANAGER', 'SPONSOR', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
  apiLimiter,
  getAllTransactions
);

// Get a single transaction by ID
router.get(
  '/:id',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'PARENT', 'MANAGER', 'SPONSOR', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
  apiLimiter,
  getTransaction
);

module.exports = router;