// routes/adminNotification.routes.js

const express = require('express');
const router = express.Router();

const { sendSchoolWideNotification } = require('../controllers/adminNotification.controller');
const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { ROLES } = require('../config/constants');

// This route is now more specific and isolated.
// The base path will be /api/v1/admin-notifications
router.route('/schools/:schoolId/notifications')
  .post(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), sendSchoolWideNotification);

module.exports = router;