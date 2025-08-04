const express = require('express');
const router = express.Router();

const {
  createProduct,
  getAllProducts,
  getProduct,
  updateProduct,
  deleteProductSoft, // Soft delete a product
  activateProduct,   // Unarchive a product
} = require('../controllers/product.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware'); // For general API limits

// --- Routes ---

// Create a new product (only for internal/external vendors, and admins)
router.post(
  '/',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
  apiLimiter,
  createProduct
);

// Get all products (can be filtered by query parameters)
// Accessible by most roles, especially Parents for browsing, and Vendors for their own lists.
router.get(
  '/',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  getAllProducts
);

// Get a single product by ID
// Accessible by most roles.
router.get(
  '/:id',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  getProduct
);

// Update a product (only by the product's owner or admins)
router.put(
  '/:id',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
  apiLimiter,
  updateProduct
);

// Soft delete (archive) a product
router.delete(
  '/:id',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'), // Vendors can archive their own products
  apiLimiter,
  deleteProductSoft
);

// Activate (unarchive) a product
router.patch(
  '/:id/activate',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
  apiLimiter,
  activateProduct
);

module.exports = router;