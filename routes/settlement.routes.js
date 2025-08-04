// routes/settlement.routes.js
const express = require('express');
const router = express.Router();

const {
  runVendorSettlement,
  getSettlementReport,
} = require('../controllers/settlement.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize, authorizeSuperAdmin } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware');

router.post(
  '/run',
  protect,
  authorize('PLATFORM_OWNER'), // Authorization check
  apiLimiter,
  ...runVendorSettlement // FIX: Spread operator for array of handlers
);

router.get(
  '/report/:batchId',
  protect,
  authorize('PLATFORM_OWNER'),
  apiLimiter,
  ...getSettlementReport // FIX: Spread operator for array of handlers
);

module.exports = router;