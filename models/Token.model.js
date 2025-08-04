const mongoose = require('mongoose');

const TokenSchema = new mongoose.Schema({
  // The actual unique token string (e.g., a UUID or a strong random string)
  token: {
    type: String,
    required: true,
    unique: true,
  },
  
  // The user ID who can claim this token (optional, could be public)
  // Or the intended parent's email/phone for linking
  intendedUser: {
      type: mongoose.Schema.ObjectId,
      ref: 'User',
      // required: false // Make required if token is tied to specific existing user
  },
  
  // The child profile this token is intended to activate/link
  child: {
      type: mongoose.Schema.ObjectId,
      ref: 'ChildProfile',
      required: true, // A token must always be for a specific child
      unique: true // A child should generally only have one active token at a time for activation
  },

  // What kind of token is it? (e.g., 'activation', 'passwordReset')
  type: {
    type: String,
    enum: ['childActivation', 'passwordReset', 'guardianInvite'], // We will expand this as needed
    required: true,
  },

  // Whether the token has been used
  isUsed: {
    type: Boolean,
    default: false,
  },

  // When the token expires (essential for security)
  expiresAt: {
    type: Date,
    required: true,
  },
  
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Token = mongoose.model('Token', TokenSchema);

module.exports = Token;