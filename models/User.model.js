// backend/models/User.model.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ROLES, CURRENCIES } = require('../config/constants');

const UserSchema = new mongoose.Schema({
  firstName: { type: String, required: [true, 'Please provide a first name'] },
  lastName: { type: String, required: [true, 'Please provide a last name'] },
  email: {
    type: String,
    required: [true, 'Please provide an email'],
    unique: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email'],
  },
  phone: { type: String, required: [true, 'Please provide a phone number'] },
  password: { type: String, required: [true, 'Please provide a password'], minlength: 6, select: false },
  role: { type: String, enum: Object.values(ROLES), default: ROLES.PARENT },
  isActive: { type: Boolean, default: true },
  isArchived: { type: Boolean, default: false, select: false },

// In User.model.js, add this field after line 12 (after role field):

school: { 
  type: mongoose.Schema.ObjectId, 
  ref: 'School', 
  required: function() {
    return this.role === 'SCHOOL_ADMIN';
  }
},

  notificationPreferences: {
    email: {
      orderConfirmation: { type: Boolean, default: true },
      walletTopUp: { type: Boolean, default: true },
      itemRedeemed: { type: Boolean, default: false },
      newRequiredItem: { type: Boolean, default: true },
      schoolAnnouncements: { type: Boolean, default: true }, // <-- ADDED
    },
    sms: {
      orderConfirmation: { type: Boolean, default: false },
      itemRedeemed: { type: Boolean, default: false },
      schoolAnnouncements: { type: Boolean, default: false }, // <-- ADDED
    }
  },

  privacySettings: {
    allowMarketing: { type: Boolean, default: false },
    allowDataSharing: { type: Boolean, default: false },
  },

  payoutBalance: { type: Number, default: 0 },
  payoutCurrency: { type: String, enum: Object.values(CURRENCIES), default: CURRENCIES.UGX },
}, { timestamps: true });

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

UserSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

UserSchema.methods.getSignedJwtToken = function () {
  return jwt.sign({ id: this._id, role: this.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE,
  });
};

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);