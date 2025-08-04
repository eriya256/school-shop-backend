// controllers/invoice.controller.js

const mongoose = require('mongoose');
const FeeInvoice = mongoose.model('FeeInvoice');
const asyncHandler = require('../utils/asyncHandler');
const CustomError = require('../utils/CustomError');

/**
 * @desc    Create a new fee invoice
 * @route   POST /api/v1/invoices
 * @access  Private (Platform Owner, School Admin)
 */
const createInvoice = asyncHandler(async (req, res, next) => {
  const { school, name, description, amount, currency, dueDate, applicableGrade } = req.body;

  if (!school || !name || !amount || !dueDate || !applicableGrade) {
    return next(new CustomError('Please provide school, name, amount, dueDate, and applicableGrade.', 400));
  }

  const invoice = await FeeInvoice.create(req.body);

  res.status(201).json({
    success: true,
    message: 'Fee invoice created successfully.',
    data: invoice,
  });
});

/**
 * @desc    Get all fee invoices, with filtering
 * @route   GET /api/v1/invoices
 * @access  Private (Authenticated Users)
 */
const getInvoices = asyncHandler(async (req, res, next) => {
  const { schoolId, grade } = req.query;

  if (!schoolId || !grade) {
    return next(new CustomError('School ID and grade are required query parameters.', 400));
  }

  const query = {
    school: schoolId,
    applicableGrade: { $in: [grade, 'All'] }, // Fetch invoices for the specific grade AND invoices for 'All' grades
    isArchived: false,
  };

  const invoices = await FeeInvoice.find(query).sort({ dueDate: 1 });

  res.status(200).json({
    success: true,
    count: invoices.length,
    data: invoices,
  });
});

/**
 * @desc    Get a single fee invoice by ID
 * @route   GET /api/v1/invoices/:id
 * @access  Private (Platform Owner, School Admin)
 */
const getInvoice = asyncHandler(async (req, res, next) => {
  const invoice = await FeeInvoice.findById(req.params.id);

  if (!invoice) {
    return next(new CustomError(`Invoice not found with id of ${req.params.id}`, 404));
  }

  res.status(200).json({ success: true, data: invoice });
});

/**
 * @desc    Update a fee invoice
 * @route   PATCH /api/v1/invoices/:id
 * @access  Private (Platform Owner, School Admin)
 */
const updateInvoice = asyncHandler(async (req, res, next) => {
  let invoice = await FeeInvoice.findById(req.params.id);

  if (!invoice) {
    return next(new CustomError(`Invoice not found with id of ${req.params.id}`, 404));
  }

  invoice = await FeeInvoice.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({
    success: true,
    message: 'Invoice updated successfully.',
    data: invoice,
  });
});

/**
 * @desc    Delete (soft) a fee invoice
 * @route   DELETE /api/v1/invoices/:id
 * @access  Private (Platform Owner, School Admin)
 */
const deleteInvoice = asyncHandler(async (req, res, next) => {
  let invoice = await FeeInvoice.findById(req.params.id);

  if (!invoice) {
    return next(new CustomError(`Invoice not found with id of ${req.params.id}`, 404));
  }
  
  invoice.isArchived = true;
  await invoice.save();

  res.status(200).json({
    success: true,
    message: 'Invoice archived successfully.',
    data: {},
  });
});

module.exports = {
  createInvoice,
  getInvoices,
  getInvoice,
  updateInvoice,
  deleteInvoice,
};