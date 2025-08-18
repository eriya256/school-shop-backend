// routes/admin.routes.js

const express = require('express');
const router = express.Router();
const {
    createSchool,
    updateSchool,
    getAllSchools,
    getPlatformStats,
    archiveSchool,
    activateSchool,
    createChildAndPrimaryGuardian,
    getAllChildrenAdmin,
    validateBulkSchoolImport,
    commitBulkSchoolImport,
    getSchoolGrades,
    checkEmailExists,
    sendSchoolNotification,
} = require('../controllers/admin.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { ROLES } = require('../config/constants');
const upload = require('../middleware/upload.middleware');

// Routes for Platform Stats
router.get('/stats', protect, authorize(ROLES.PLATFORM_OWNER), getPlatformStats);

// Routes for Schools
router.route('/schools')
    .post(protect, authorize(ROLES.PLATFORM_OWNER), createSchool)
    .get(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), getAllSchools);

// School-specific routes
router.route('/schools/:schoolId/grades').get(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), getSchoolGrades);

router.route('/schools/:id')
    .put(protect, authorize(ROLES.PLATFORM_OWNER), updateSchool);

router.route('/schools/:id/archive').patch(protect, authorize(ROLES.PLATFORM_OWNER), archiveSchool);
router.route('/schools/:id/activate').patch(protect, authorize(ROLES.PLATFORM_OWNER), activateSchool);

// Routes for Bulk School Import
router.route('/schools/bulk-validate')
    .post(protect, authorize(ROLES.PLATFORM_OWNER), upload.single('file'), validateBulkSchoolImport);
router.route('/schools/bulk-commit')
    .post(protect, authorize(ROLES.PLATFORM_OWNER), commitBulkSchoolImport);

// Routes for Children (Admin perspective)
router.route('/children')
    .post(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), createChildAndPrimaryGuardian)
    .get(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), getAllChildrenAdmin);

// Child seeding route (alias for compatibility)
router.route('/children/seed')
    .post(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), createChildAndPrimaryGuardian);

// Email validation route
router.route('/users/check-email')
    .get(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), checkEmailExists);

// School Notifications Route
router.route('/schools/:schoolId/notifications')
    .post(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), sendSchoolNotification);

module.exports = router;