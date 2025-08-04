const mongoose = require('mongoose');
const { CURRENCIES, PRODUCT_CATEGORIES } = require('../config/constants'); // Import constants

const ProductSchema = new mongoose.Schema({
  // The vendor who offers this product
  vendor: {
    type: mongoose.Schema.ObjectId,
    ref: 'User', // A User can be a VENDOR_INTERNAL or VENDOR_EXTERNAL
    required: true,
  },
  // The school this product is associated with (e.g., canteen at Acme School)
  // Products can be specific to one school, or platform-wide (if school field is optional).
  school: {
    type: mongoose.Schema.ObjectId,
    ref: 'School',
    required: true, // For now, assume products are linked to a school.
  },
  name: {
    type: String,
    required: [true, 'Please add a product name'],
    trim: true,
  },
  description: {
    type: String,
    required: [true, 'Please add a description'],
    maxlength: [500, 'Description can not be more than 500 characters'],
  },
  price: {
    type: Number,
    required: [true, 'Please add a price'],
    min: [0, 'Price cannot be negative'],
  },
  currency: {
    type: String,
    enum: Object.values(CURRENCIES), // FIX: Use constant
    default: CURRENCIES.UGX,
    required: true,
  },
  category: {
    type: String,
    enum: Object.values(PRODUCT_CATEGORIES), // FIX: Use constant
    default: PRODUCT_CATEGORIES.OTHER,
    required: true,
  },
  imageUrl: {
    type: String,
    default: 'no-photo.jpg', // Placeholder for actual image URL
  },
  // To manage stock if necessary
  stock: {
    type: Number,
    default: 0,
    min: 0,
  },
  isActive: { // Can be used to make a product visible or hidden
    type: Boolean,
    default: true,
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

ProductSchema.index({ school: 1, name: 1 }, { unique: true });

const Product = mongoose.model('Product', ProductSchema);

module.exports = Product;