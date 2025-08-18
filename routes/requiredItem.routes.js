const express = require('express');
const router = express.Router();

const {
  createRequiredItem,
  getAllRequiredItems,
  getRequiredItem,
  updateRequiredItem,
  deleteRequiredItemSoft, // Soft delete a required item
  activateRequiredItem,   // Unarchive a required item
  getRequiredItemsForChild, // ADD THIS NEW IMPORT
} = require('../controllers/requiredItem.controller'); // <-- Make sure controller is updated

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware');

// --- Routes ---

// Create a new required item (only for Platform Owner and School Admins)
router.post(
  '/',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'),
  apiLimiter,
  createRequiredItem
);

// Get all required items (accessible by all relevant roles)
router.get(
  '/',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  getAllRequiredItems
);

// NEW ROUTE: Get required items for a specific child (more specific endpoint)
router.get(
  '/for-child',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  getRequiredItemsForChild
);

// Get a single required item by ID (accessible by all relevant roles)
router.get(
  '/:id',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  getRequiredItem
);

// Update a required item (only by Platform Owner and School Admins)
router.put(
  '/:id',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'),
  apiLimiter,
  updateRequiredItem
);

// Soft delete (archive) a required item
router.delete(
  '/:id',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'),
  apiLimiter,
  deleteRequiredItemSoft
);

// Activate (unarchive) a required item
router.patch(
  '/:id/activate',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'),
  apiLimiter,
  activateRequiredItem
);

module.exports = router;