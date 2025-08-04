// backend/routes/user.routes.js
const express = require('express');
const router = express.Router();

const {
  updateMe,
  updateMyPreferences,
  deleteMe,
  exportMyData, // <-- IMPORT THE NEW FUNCTION
  getAllUsers,
  getUser,
  updateUserRole,
  archiveUser,
  activateUser,
  deleteUser
} = require('../controllers/user.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter, strictLimiter } = require('../middleware/rateLimit.middleware');

// --- Routes for the authenticated user to manage their own account ---
router.patch('/updateme', protect, apiLimiter, updateMe);
router.patch('/me/preferences', protect, apiLimiter, updateMyPreferences);

router.delete('/me', protect, strictLimiter, deleteMe);

// --- ADD THIS NEW ROUTE ---
router.get('/me/export-data', protect, strictLimiter, exportMyData);

// --- Admin-only routes ---
router.get('/', protect, authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'), getAllUsers);
router.get('/:id', protect, authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'), getUser);
router.patch('/:id/role', protect, authorize('PLATFORM_OWNER'), updateUserRole);
router.patch('/:id/archive', protect, authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'), archiveUser);
router.patch('/:id/activate', protect, authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'), activateUser);
router.delete('/:id', protect, authorize('PLATFORM_OWNER'), deleteUser);

module.exports = router;