const mongoose = require('mongoose');

const RequiredItemSchema = new mongoose.Schema({
  // The school that mandates or approves this item
  school: {
    type: mongoose.Schema.ObjectId,
    ref: 'School',
    required: true,
  },
  name: {
    type: String,
    required: [true, 'Please provide the required item name'],
    trim: true,
  },
  description: {
    type: String,
    maxlength: [500, 'Description can not be more than 500 characters'],
  },
  category: {
    type: String,
    required: [true, 'Please provide a category for the item'],
  },
  // FIX: Add missing quantity field
  quantity: {
    type: Number,
    required: true,
    min: 1,
    default: 1,
  },
  // FIX: Add grade field for better targeting
  grade: {
    type: String,
    required: false,
  },
  // If this item has a specific academic year it's required for
  academicYear: {
    type: String,
    required: false,
  },
  // To indicate if this item is currently required or just an approved type
  isCurrentlyRequired: {
    type: Boolean,
    default: true,
  },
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

// Ensure a required item is unique per school for a given name and category
RequiredItemSchema.index({ school: 1, name: 1, category: 1 }, { unique: true });

const RequiredItem = mongoose.model('RequiredItem', RequiredItemSchema);

module.exports = RequiredItem;