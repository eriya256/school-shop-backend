const express = require('express');
const router = express.Router();

const {
  getChild,
  getAllChildrenForGuardian,
  activateChildWithToken,
  updateChildProfile,
  archiveChild,
  activateChild
} = require('../controllers/child.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware');
const { validate } = require('../middleware/validation.middleware');
const { idValidator, updateChildProfileValidator } = require('../utils/validators/child.validator');

// Debug middleware for archive route
const debugArchiveMiddleware = (req, res, next) => {
  console.log('🔍 ====== ARCHIVE ROUTE DEBUG ======');
  console.log('📅 Timestamp:', new Date().toISOString());
  console.log('🛣️  Route: PATCH /children/:id/archive');
  console.log('🆔 Child ID:', req.params.id);
  console.log('👤 User from protect middleware:', req.user ? 'Present' : 'Missing');
  if (req.user) {
    console.log('👤 User ID:', req.user.id);
    console.log('🔐 User role:', req.user.role);
  }
  console.log('📝 Request body:', req.body);
  console.log('🌐 IP:', req.ip);
  console.log('🔍 Moving to next middleware...');
  next();
};

// --- Routes ---

router.get(
  '/',
  protect,
  authorize('PARENT', 'MANAGER', 'SPONSOR', 'SCHOOL_ADMIN'),
  apiLimiter,
  getAllChildrenForGuardian
);

router.get(
  '/:id',
  protect,
  authorize('PARENT', 'MANAGER', 'SPONSOR', 'SCHOOL_ADMIN', 'PLATFORM_OWNER', 'VENDOR_INTERNAL'),
  apiLimiter,
  idValidator,
  validate,
  getChild
);

router.post(
  '/activate-with-token',
  protect,
  authorize('PARENT'),
  apiLimiter,
  activateChildWithToken
);

router.patch(
  '/:id/archive',
  protect,  // Authentication first
  authorize('PARENT', 'MANAGER', 'SCHOOL_ADMIN', 'PLATFORM_OWNER'), // Authorization second
  debugArchiveMiddleware,  // Debug third (now req.user will be available)
  apiLimiter,
  idValidator,
  validate,
  archiveChild  // Controller last
);

// ✅ FIXED: Allow PARENT role since they can be Managers for specific children
router.patch(
  '/:id/archive',
  debugArchiveMiddleware,
  protect,
  authorize('PARENT', 'MANAGER', 'SCHOOL_ADMIN', 'PLATFORM_OWNER'), // Added PARENT
  apiLimiter,
  idValidator,
  validate,
  archiveChild
);

router.patch(
  '/:id/activate',
  protect,
  authorize('SCHOOL_ADMIN', 'PLATFORM_OWNER'),
  apiLimiter,
  idValidator,
  validate,
  activateChild
);

module.exports = router;