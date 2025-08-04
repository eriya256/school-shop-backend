const mongoose = require('mongoose');

const ParentProfileSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
  },
  
  // --- ADDED FOR SOFT DELETE & AUDIT ---
  isArchived: {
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

const ParentProfile = mongoose.model('ParentProfile', ParentProfileSchema);

module.exports = ParentProfile;