const mongoose = require('mongoose');
const { TRANSACTION_TYPES, PAYMENT_PROVIDERS } = require('../config/constants'); // Import constants

const TransactionSchema = new mongoose.Schema({
  transactionId: { type: String, required: true, unique: true, trim: true },
  type: {
    type: String,
    enum: Object.values(TRANSACTION_TYPES),
    required: true,
  },
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: function () {
      return this.type.startsWith('SECURITY') || this.type.startsWith('FINANCIAL');
    },
  },
  child: { type: mongoose.Schema.ObjectId, ref: 'ChildProfile', required: false },
  school: { type: mongoose.Schema.ObjectId, ref: 'School', required: false },
  amount: {
    type: Number,
    required: function () {
      return this.type.startsWith('FINANCIAL');
    },
    default: 0,
  },
  currency: {
    type: String,
    required: function () {
      return this.type.startsWith('FINANCIAL');
    },
    default: 'UGX',
  },
  provider: {
    type: String,
    required: function () {
      return this.type.startsWith('FINANCIAL');
    },
    enum: Object.values(PAYMENT_PROVIDERS),
  },
  providerTransactionId: { type: String, required: false },
  debitAccount: { type: String, required: false },
  creditAccount: { type: String, required: false },
  description: { type: String, required: true, trim: true },
  details: { type: mongoose.Schema.Types.Mixed, default: {} },

  // ✅ Updated according to your request:
  ipAddress: {
    type: String,
    required: false,
  },
  userAgent: {
    type: String,
    required: false,
    select: false,
  },
}, { timestamps: { createdAt: true } });

const Transaction = mongoose.model('Transaction', TransactionSchema);
module.exports = Transaction;