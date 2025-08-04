// models/SubOrder.js

const mongoose = require('mongoose');
const { CURRENCIES } = require('../config/constants');

const SubOrderSchema = new mongoose.Schema({
  masterOrder: { 
    type: mongoose.Schema.ObjectId, 
    ref: 'MasterOrder', 
    required: true 
  },
  vendor: { 
    type: mongoose.Schema.ObjectId, 
    ref: 'User', 
    required: true 
  },
  school: { 
    type: mongoose.Schema.ObjectId, 
    ref: 'School', 
    required: true 
  },
  child: { 
    type: mongoose.Schema.ObjectId, 
    ref: 'ChildProfile', 
    required: true 
  },
  items: [
    {
      product: { 
        type: mongoose.Schema.ObjectId, 
        ref: 'Product', 
        required: true 
      },
      quantity: { 
        type: Number, 
        required: true, 
        min: [1, 'Quantity must be at least 1'] 
      },
      price: { 
        type: Number, 
        required: true 
      },
      itemTotal: { 
        type: Number, 
        required: true 
      },
    },
  ],
  subTotalAmount: { 
    type: Number, 
    required: true, 
    min: 0 
  },
  currency: {
    type: String,
    enum: Object.values(CURRENCIES),
    default: CURRENCIES.UGX,
    required: true,
  },
  orderStatus: {
    type: String,
    enum: [ 
      'PENDING', 
      'PROCESSING', 
      'READY_FOR_PICKUP', 
      'DELIVERED', 
      'COMPLETED', 
      'CANCELLED', 
      'REFUNDED' 
    ],
    default: 'PENDING',
  },
  
  // --- NEW FIELD TO LINK TO SETTLEMENT ---
  settlementBatch: {
    type: mongoose.Schema.ObjectId,
    ref: 'Settlement',
    required: false, // Will be null until settled
  },

  deliveryDate: { 
    type: Date, 
    required: false 
  },

  isArchived: { 
    type: Boolean, 
    default: false, 
    select: false 
  },

}, { timestamps: true });

const SubOrder = mongoose.model('SubOrder', SubOrderSchema);

module.exports = SubOrder;