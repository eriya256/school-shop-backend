// routes/accounting.routes.js
const express = require('express');
const router = express.Router();

const {
    getVendorDashboard,
    getVendorSettlements,
    getPlatformLedger,
    getPlatformStats,
    topUpChildWalletAdmin, // <-- NEW IMPORT
} = require('../controllers/accounting.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware');

// --- Vendor Accounting Routes ---
router.get(
    '/vendor-dashboard',
    protect,
    authorize('VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
    apiLimiter,
    getVendorDashboard
);

router.get(
    '/my-settlements',
    protect,
    authorize('VENDOR_INTERNAL', 'VENDOR_EXTERNAL'),
    apiLimiter,
    getVendorSettlements
);

// --- Admin/Platform Owner Accounting Routes ---
router.get(
    '/ledger',
    protect,
    authorize('PLATFORM_OWNER'),
    apiLimiter,
    getPlatformLedger
);

router.get(
    '/platform-stats',
    protect,
    authorize('PLATFORM_OWNER'),
    apiLimiter,
    getPlatformStats
);

// --- NEW ROUTE FOR ADMIN WALLET TOP-UP ---
router.post(
    '/children/:childId/top-up',
    protect,
    authorize('PLATFORM_OWNER', 'SCHOOL_ADMIN'),
    apiLimiter,
    topUpChildWalletAdmin
);

module.exports = router;