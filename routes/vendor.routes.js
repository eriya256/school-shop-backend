const express = require('express');
const router = express.Router();

const {
  getVendorProducts,
  createProduct,
  updateProduct,
  archiveProduct,
  activateProduct,
  getVendorOrders // To see entitlements/orders tied to this vendor
} = require('../controllers/vendor.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware');

// Middleware to ensure the user is a vendor before proceeding to any vendor-specific route
router.use(protect, authorize('VENDOR_INTERNAL', 'VENDOR_EXTERNAL'), apiLimiter);

// --- Product Management Routes for Vendors ---
router.route('/products')
  .get(getVendorProducts)    // Get all products managed by the vendor
  .post(createProduct);      // Create a new product

router.route('/products/:id')
  .put(updateProduct);       // Update an existing product

router.patch('/products/:id/archive', archiveProduct);   // Soft-delete a product
router.patch('/products/:id/activate', activateProduct); // Reactivate a product

// --- Order/Entitlement View for Vendors ---
router.get('/orders', getVendorOrders); // Get all entitlements/orders pending or redeemed for their products

module.exports = router;