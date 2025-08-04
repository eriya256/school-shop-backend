const mongoose = require('mongoose');

const MasterOrderSchema = new mongoose.Schema({
  // The user (parent/guardian) who placed the order
  buyer: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true,
  },

  // The child for whom the order is placed
  child: {
    type: mongoose.Schema.ObjectId,
    ref: 'ChildProfile',
    required: [true, 'Orders must be associated with a child.'],
  },

  // School tied to the order
  school: {
    type: mongoose.Schema.ObjectId,
    ref: 'School',
    required: true,
  },

  // Items in this order
  orderItems: [
    {
      product: {
        type: mongoose.Schema.ObjectId,
        ref: 'Product',
        required: true,
      },
      quantity: {
        type: Number,
        required: true,
        min: [1, 'Quantity must be at least 1'],
      },
      price: {
        type: Number,
        required: true,
      },
      itemTotal: {
        type: Number,
        required: true,
      },
    },
  ],

  totalAmount: {
    type: Number,
    required: true,
    min: 0,
  },

  currency: {
    type: String,
    enum: ['USD', 'EUR', 'GBP', 'UGX'],
    default: 'UGX',
    required: true,
  },

  orderStatus: {
    type: String,
    enum: ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'COMPLETED', 'CANCELLED', 'REFUNDED'],
    default: 'PENDING_PAYMENT',
  },

  paymentTransaction: {
    type: mongoose.Schema.ObjectId,
    ref: 'Transaction',
  },

  isArchived: {
    type: Boolean,
    default: false,
    select: false,
  },

}, {
  timestamps: true, // auto-manages createdAt and updatedAt
});

const MasterOrder = mongoose.model('MasterOrder', MasterOrderSchema);

module.exports = MasterOrder;