const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { CURRENCIES, STATUS_TYPES } = require('../config/constants');
const School = require('./School.model'); // <-- IMPORT THE SCHOOL MODEL

const ChildProfileSchema = new mongoose.Schema({
  school: {
    type: mongoose.Schema.ObjectId,
    ref: 'School',
    required: true,
  },
  firstName: {
    type: String,
    required: [true, 'Please provide the child\'s first name'],
    trim: true,
  },
  lastName: {
    type: String,
    required: [true, 'Please provide the child\'s last name'],
    trim: true,
  },
  dateOfBirth: {
    type: Date,
    required: [true, 'Please provide the child\'s date of birth']
  },
  gender: {
    type: String,
    enum: ['Male', 'Female', 'Other'],
    required: [true, 'Please specify the child\'s gender']
  },
  schoolIdNumber: {
    type: String,
    required: [true, 'Please provide the school ID number'],
  },
  grade: {
    type: String,
    required: [true, 'Please provide the child\'s grade or class'],
  },
  status: {
    type: String,
    enum: Object.values(STATUS_TYPES).filter(s => s !== 'INVITED'),
    default: STATUS_TYPES.PRE_ACTIVATED,
  },
  walletPin: {
    type: String,
    required: true,
    select: false,
  },
  walletBalance: {
    type: Number,
    default: 0
  },
  walletCurrency: {
    type: String,
    enum: Object.values(CURRENCIES),
    default: CURRENCIES.UGX,
    required: true
  },
  isArchived: {
    type: Boolean,
    default: false,
    select: false,
  },
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

ChildProfileSchema.virtual('age').get(function () {
  if (!this.dateOfBirth) return undefined;
  const today = new Date();
  const birthDate = new Date(this.dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDifference = today.getMonth() - birthDate.getMonth();
  if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birthDate.getDate())) age--;
  return age;
});

// --- THIS IS THE ENFORCEMENT LOGIC ---
ChildProfileSchema.pre('save', async function (next) {
  if (this.isModified('walletPin')) {
    const salt = await bcrypt.genSalt(10);
    this.walletPin = await bcrypt.hash(this.walletPin, salt);
  }

  if (this.isModified('grade') || this.isModified('school')) {
    const school = await School.findById(this.school);
    if (!school) {
      return next(new Error('Cannot validate grade because the associated school was not found.'));
    }

    if (!school.availableGrades.includes(this.grade)) {
      const available = school.availableGrades.join(', ');
      return next(new Error(`'${this.grade}' is not a valid grade for ${school.name}. Available grades are: ${available}.`));
    }
  }

  next();
});

ChildProfileSchema.methods.matchPin = async function (enteredPin) {
  if (!this.walletPin) {
    const freshDoc = await this.constructor.findById(this._id).select('+walletPin').exec();
    this.walletPin = freshDoc.walletPin;
  }
  return await bcrypt.compare(enteredPin, this.walletPin);
};

ChildProfileSchema.virtual('guardianships', {
  ref: 'Guardianship',
  localField: '_id',
  foreignField: 'child',
  justOne: false
});

const ChildProfile = mongoose.model('ChildProfile', ChildProfileSchema);
module.exports = ChildProfile;