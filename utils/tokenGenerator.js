const crypto = require('crypto');

/**
 * Utility for generating various types of tokens (e.g., reset tokens, activation codes).
 */
class TokenGenerator {

  /**
   * Generates a random alphanumeric token suitable for email verification or password resets.
   * Uses cryptographically strong random bytes.
   * @param {number} length - Desired length of the token string.
   * @returns {string} The generated token.
   */
  static generateRandomToken(length = 32) {
    // Generate random bytes and convert to a hex string
    return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
  }

  /**
   * Generates a numeric PIN (e.g., 4-digit for children's wallets).
   * Note: This is for initial generation, actual storage should be hashed (e.g. bcrypt).
   * @param {number} length - Desired length of the PIN (e.g., 4 for 4 digits).
   * @returns {string} The generated numeric PIN string.
   */
  static generateNumericPin(length = 4) {
    if (length <= 0) throw new Error('PIN length must be positive.');
    // Generate random number up to max specified digits, then pad with leading zeros
    const min = Math.pow(10, length - 1); // e.g., 1000 for length 4
    const max = Math.pow(10, length) - 1; // e.g., 9999 for length 4
    const num = Math.floor(Math.random() * (max - min + 1)) + min;
    return String(num);
  }

  /**
   * Hashes a plain text string (e.g., token, PIN) for secure storage.
   * While bcrypt is good for passwords, sometimes a simpler hash for tokens/pins is okay if salt isn't needed.
   * For strong token storage (not what our User/Child models do, which use bcrypt for passwords/pins),
   * consider if simple crypto is sufficient for non-password tokens.
   * This example is just a placeholder.
   * @param {string} plaintext - The string to hash.
   * @returns {string} The hashed string.
   */
  static hashString(plaintext) {
      return crypto.createHash('sha256').update(plaintext).digest('hex');
  }

}

module.exports = TokenGenerator;