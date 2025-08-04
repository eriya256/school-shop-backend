const mongoose = require('mongoose');

const GuardianshipSchema = new mongoose.Schema({
  guardian: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true,
  },
  child: {
    type: mongoose.Schema.ObjectId,
    ref: 'ChildProfile',
    required: true,
  },
  role: {
    type: String,
    enum: ['Manager', 'Contributor'],
    required: true,
    default: 'Manager',
  },
  isPrimary: {
    type: Boolean,
    default: false,
  },
  status: {
    type: String,
    enum: ['INVITED', 'ACTIVE', 'INACTIVE'],
    default: 'ACTIVE',
  },
  isArchived: {
    type: Boolean,
    default: false,
    select: false,
  }
}, {
  timestamps: true
});

GuardianshipSchema.index({ guardian: 1, child: 1 }, { unique: true });

module.exports = mongoose.model('Guardianship', GuardianshipSchema);