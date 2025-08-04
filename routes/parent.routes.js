const express = require('express');
const router = express.Router();

const { inviteGuardian, manageGuardianRole, removeGuardian } = require('../controllers/parent.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { apiLimiter } = require('../middleware/rateLimit.middleware'); // ✅ Ensure apiLimiter is imported

// --- Routes ---

// The user must be logged in (protect) and must have a 'Manager' role for the *specific child*
// The authorization for the specific child happens inside the controller logic.
router.post('/invite', protect, apiLimiter, inviteGuardian);
router.patch('/manage-role', protect, apiLimiter, manageGuardianRole);
router.delete('/remove', protect, apiLimiter, removeGuardian);

module.exports = router;