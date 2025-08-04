const mongoose = require('mongoose');
const { CURRENCIES } = require('../config/constants');

const SettlementSchema = new mongoose.Schema({
  batchId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  vendor: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true,
  },
  school: {
    type: mongoose.Schema.ObjectId,
    ref: 'School',
    required: false,
  },
  periodEndDate: {
    type: Date,
    required: [true, 'Please provide the settlement period end date.'],
  },
  grossSalesAmount: {
    type: Number,
    required: true,
    min: 0,
  },
  platformCommission: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
  },
  netPayableAmount: {
    type: Number,
    required: true,
  },
  currency: {
    type: String,
    enum: Object.values(CURRENCIES),
    default: CURRENCIES.UGX,
    required: true,
  },
  // --- FIX: Changed to String for flexibility with external provider IDs ---
  payoutTransaction: {
    type: String, 
    required: false,
  },
  status: {
    type: String,
    enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'],
    default: 'PENDING',
  },
  includedSubOrders: [
    {
      type: mongoose.Schema.ObjectId,
      ref: 'SubOrder',
    }
  ],
  details: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  isArchived: {
    type: Boolean,
    default: false,
    select: false,
  }
}, { timestamps: true });

const Settlement = mongoose.model('Settlement', SettlementSchema);
module.exports = Settlement;