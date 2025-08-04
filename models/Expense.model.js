const mongoose = require('mongoose');

const ExpenseSchema = new mongoose.Schema({
  // Unique ID for the expense record
  expenseId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  // Who created/authorized the expense
  recordedBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: false, // Could be system generated or specific user
  },
  // Date of the expense
  expenseDate: {
    type: Date,
    default: Date.now,
    required: true,
  },
  // Amount of the expense
  amount: {
    type: Number,
    required: [true, 'Please provide the expense amount'],
    min: [0, 'Expense amount cannot be negative'],
  },
  currency: {
    type: String,
    enum: ['USD', 'EUR', 'GBP', 'UGX'],
    default: 'UGX', // Your default currency
    required: true,
  },
  // Category of the expense (e.g., 'Payment Gateway Fees', 'Platform Maintenance', 'Refunds', 'Operational Costs')
  category: {
    type: String,
    required: [true, 'Please provide an expense category'],
  },
  description: {
    type: String,
    required: [true, 'Please provide a description for the expense'],
    maxlength: [500, 'Description can not be more than 500 characters'],
  },
  // If the expense is related to a specific payment transaction (e.g., payment gateway fees)
  relatedTransaction: {
    type: mongoose.Schema.ObjectId,
    ref: 'Transaction',
    required: false,
  },
  // Status, e.g., 'PENDING', 'PAID', 'RECONCILED'
  status: {
    type: String,
    enum: ['PENDING', 'PAID', 'RECONCILED'],
    default: 'PENDING',
  },
  isArchived: { // For soft-delete (Security G)
    type: Boolean,
    default: false,
    select: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  }
}, { timestamps: { createdAt: true, updatedAt: true } });


const Expense = mongoose.model('Expense', ExpenseSchema);

module.exports = Expense;