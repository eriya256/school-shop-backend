// routes/invoice.routes.js

const express = require('express');
const router = express.Router();

const {
  createInvoice,
  getInvoices,
  getInvoice,
  updateInvoice,
  deleteInvoice,
} = require('../controllers/invoice.controller');

const { protect } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/rbac.middleware');
const { ROLES } = require('../config/constants');

// The main route for GET (for mobile app) and POST (for admins)
router.route('/')
  .get(protect, getInvoices) // Any authenticated user can get invoices for their child's school/grade
  .post(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), createInvoice);

// Routes for managing a specific invoice by its ID (admins only)
router.route('/:id')
  .get(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), getInvoice)
  .patch(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), updateInvoice)
  .delete(protect, authorize(ROLES.PLATFORM_OWNER, ROLES.SCHOOL_ADMIN), deleteInvoice);

module.exports = router;