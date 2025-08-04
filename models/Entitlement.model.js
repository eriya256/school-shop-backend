const mongoose = require('mongoose');
const { CURRENCIES, ENTITLEMENT_STATUS } = require('../config/constants'); // Import constants

const EntitlementSchema = new mongoose.Schema({
  // ... other fields
  child: { type: mongoose.Schema.ObjectId, ref: 'ChildProfile', required: true },
  product: { type: mongoose.Schema.ObjectId, ref: 'Product', required: true },
  vendor: { type: mongoose.Schema.ObjectId, ref: 'User', required: true },
  school: { type: mongoose.Schema.ObjectId, ref: 'School', required: true },
  validForDate: { type: Date, required: [true, 'Please provide the valid date for this entitlement.'] },
  value: { type: Number, required: true, min: 0 },
  currency: {
    type: String,
    enum: Object.values(CURRENCIES), // FIX: Use constant
    default: CURRENCIES.UGX,
    required: true,
  },
  status: {
    type: String,
    enum: Object.values(ENTITLEMENT_STATUS), // FIX: Use constant
    default: ENTITLEMENT_STATUS.ACTIVE,
  },
  // ... other fields
  redeemedBy: { type: mongoose.Schema.ObjectId, ref: 'User', required: false },
  redeemedAt: { type: Date, required: false },
  isArchived: { type: Boolean, default: false, select: false },
}, { timestamps: true });

EntitlementSchema.index({ child: 1, product: 1, validForDate: 1 }, { unique: true });

const Entitlement = mongoose.model('Entitlement', EntitlementSchema);

module.exports = Entitlement;