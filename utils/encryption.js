const crypto = require('crypto');

const algorithm = process.env.ENCRYPTION_ALGORITHM || 'aes-256-cbc';
const key = Buffer.from(process.env.ENCRYPTION_KEY, 'utf8'); // must be 32 bytes
const ivLength = 16; // AES uses a 16-byte IV

/**
 * Encrypts a given string using AES-256-CBC
 * @param {string} text - plain text to encrypt
 * @returns {string} - encrypted string in base64
 */
exports.encrypt = (text) => {
  const iv = crypto.randomBytes(ivLength);
  const cipher = crypto.createCipheriv(algorithm, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  return iv.toString('base64') + ':' + encrypted;
};

/**
 * Decrypts a previously encrypted string
 * @param {string} data - the encrypted string in base64 with IV
 * @returns {string} - decrypted plain text
 */
exports.decrypt = (data) => {
  const [ivBase64, encryptedData] = data.split(':');
  const iv = Buffer.from(ivBase64, 'base64');
  const decipher = crypto.createDecipheriv(algorithm, key, iv);
  let decrypted = decipher.update(encryptedData, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
};