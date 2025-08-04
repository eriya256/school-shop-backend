const express = require('express');
const router = express.Router();

const {
  getEntitlementsForChild,
  redeemEntitlement,
  cancelEntitlement
} = require('../controllers/entitlement.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware'); // General API limiter

// --- Routes ---

// Get all entitlements for a specific child (for Parent/Guardian dashboard)
router.get(
  '/child/:childId',
  protect,
  authorize('PARENT', 'MANAGER', 'SPONSOR', 'SCHOOL_ADMIN'), // Define who can view children's entitlements
  apiLimiter,
  getEntitlementsForChild
);

// Vendor-facing endpoint to redeem an entitlement
// This is typically accessed by a POS (Point of Sale) system in school canteen/store
router.post(
  '/redeem',
  protect,
  authorize('VENDOR_INTERNAL', 'VENDOR_EXTERNAL'), // Only vendors can redeem
  apiLimiter,
  redeemEntitlement
);

// Cancel an active entitlement (e.g., if child misses meal, and school allows cancellation)
router.patch(
  '/cancel/:id',
  protect,
  authorize('MANAGER', 'SCHOOL_ADMIN', 'PLATFORM_OWNER'), // Only managers or admins can cancel
  apiLimiter,
  cancelEntitlement
);

module.exports = router;