const express = require('express');
const router = express.Router();

const {
  createProduct,
  getAllProducts,
  getProduct,
  updateProduct,
  deleteProductSoft,
  activateProduct,
  getProductsByCategory,
  findMatchingProducts,
} = require('../controllers/product.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware');

// --- Enhanced Routes ---

// Create a new product (only for internal/external vendors, and admins)
router.post(
  '/',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
  apiLimiter,
  createProduct
);

// Get all products with enhanced filtering
// Query params: schoolId, category, search, preferredCategory, inStock, minPrice, maxPrice, sortBy, sortOrder
router.get(
  '/',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  getAllProducts
);

// Get products by specific category
// GET /products/category/UNIFORMS?schoolId=123
router.get(
  '/category/:category',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  getProductsByCategory
);

// Smart matching endpoint for required items
// POST /products/match?schoolId=123
// Body: { requiredItems: [...] }
router.post(
  '/match',
  protect,
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PARENT', 'MANAGER', 'SPONSOR'),
  apiLimiter,
  findMatchingProducts
);

// Get a single product by ID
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
  authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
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