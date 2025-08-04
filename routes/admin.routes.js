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
    getSchoolGrades, // <-- IMPORT THE NEW FUNCTION
} = require('../controllers/admin.controller');

// Note: settlement routes are correctly in their own file, so they are not needed here.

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

// --- THIS IS THE NEW, CORRECTLY PLACED ROUTE ---
router.route('/schools/:schoolId/grades').get(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), getSchoolGrades);
// ---------------------------------------------

router.route('/schools/:id')
    .put(protect, authorize(ROLES.PLATFORM_OWNER), updateSchool); // Using PUT for consistency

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

// In admin.routes.js, add this route:
router.route('/children/seed')
    .post(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), createChildAndPrimaryGuardian);

module.exports = router;