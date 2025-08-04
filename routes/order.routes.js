const express = require('express');
const router = express.Router();

const {
  // Direct child order
  createOrder,

  // Master order system
  createMasterOrder,
  getParentOrders,
  getSingleMasterOrder,

  // Vendor sub-order system
  getVendorSubOrders,
  getSingleSubOrder,
  updateSubOrderStatus
} = require('../controllers/order.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware'); // Make sure this is imported

// --- ORDER CREATION ROUTES ---
router.post(
  '/create',
  protect,
  authorize('PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  createOrder
);

router.post(
  '/',
  protect,
  authorize('PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  createMasterOrder
);

// --- PARENT ROUTES ---
router.get(
  '/my-master-orders',
  protect,
  authorize('PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  getParentOrders
);

router.get(
  '/master-order/:id',
  protect,
  authorize('PARENT', 'MANAGER', 'SPONSOR', 'PLATFORM_OWNER', 'SCHOOL_ADMIN'),
  apiLimiter,
  getSingleMasterOrder
);

// --- VENDOR ROUTES ---
router.get(
  '/my-sub-orders',
  protect,
  authorize('VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
  apiLimiter,
  getVendorSubOrders
);

router.get(
  '/sub-order/:id',
  protect,
  authorize('VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PLATFORM_OWNER', 'SCHOOL_ADMIN'),
  apiLimiter,
  getSingleSubOrder
);

router.patch(
  '/sub-order/:id/status',
  protect,
  authorize('VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PLATFORM_OWNER', 'SCHOOL_ADMIN'),
  apiLimiter,
  updateSubOrderStatus
);

module.exports = router;