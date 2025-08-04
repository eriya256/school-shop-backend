// backend/routes/upload.routes.js

const express = require('express');
const router = express.Router();
const { uploadFile } = require('../controllers/upload.controller');
const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const upload = require('../middleware/upload.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware'); 

// A generic upload route, protected and authorized for relevant roles
router.post(
    '/', // Path
    protect, // Middleware 1
    authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN', 'VENDOR_INTERNAL', 'VENDOR_EXTERNAL'), // Middleware 2
    apiLimiter, // Middleware 3: Apply standard rate limiting
    upload.single('file'), // Middleware 4: Multer middleware for single file upload
    uploadFile // Controller function
);

module.exports = router;