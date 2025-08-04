// models/FeeInvoice.model.js

const mongoose = require('mongoose');
const { CURRENCIES } = require('../config/constants');

const FeeInvoiceSchema = new mongoose.Schema({
  school: {
    type: mongoose.Schema.ObjectId,
    ref: 'School',
    required: [true, 'An invoice must be associated with a school.'],
  },
  name: {
    type: String,
    required: [true, 'Please provide a name for the fee or invoice (e.g., "Term 1 School Fees").'],
    trim: true,
  },
  description: {
    type: String,
    required: [true, 'Please provide a brief description.'],
    trim: true,
  },
  amount: {
    type: Number,
    required: [true, 'Please provide the invoice amount.'],
    min: [0, 'Amount cannot be negative.'],
  },
  currency: {
    type: String,
    enum: Object.values(CURRENCIES),
    default: CURRENCIES.UGX,
    required: true,
  },
  dueDate: {
    type: Date,
    required: [true, 'Please provide a due date for the invoice.'],
  },
  applicableGrade: {
    type: String,
    required: [true, 'Please specify the grade this invoice applies to (e.g., "P.1", "S.3", "All").'],
    trim: true,
  },
  isArchived: {
    type: Boolean,
    default: false,
    select: false,
  },
}, {
  timestamps: true,
});

// Add an index for the most common query: finding invoices for a specific grade at a specific school.
FeeInvoiceSchema.index({ school: 1, applicableGrade: 1 });

const FeeInvoice = mongoose.model('FeeInvoice', FeeInvoiceSchema);

module.exports = FeeInvoice;