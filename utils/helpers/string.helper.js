/**
 * Utility functions for string manipulations.
 */
class StringHelper {
  /**
   * Capitalizes the first letter of a string.
   * @param {string} str
   * @returns {string}
   */
  static capitalizeFirstLetter(str) {
    if (!str || typeof str !== 'string') return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  /**
   * Converts a string to kebab-case.
   * @param {string} str
   * @returns {string}
   */
  static toKebabCase(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/[\s_]+/g, '-')
      .toLowerCase();
  }

  /**
   * Basic HTML sanitization (escape key characters to prevent XSS).
   * @param {string} text
   * @returns {string}
   */
  static sanitizeText(text) {
    if (!text || typeof text !== 'string') return '';
    return text.trim()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Generates a URL-friendly slug from text.
   * @param {string} text
   * @returns {string}
   */
  static generateSlug(text) {
    if (!text || typeof text !== 'string') return '';
    return text.toString().toLowerCase()
      .replace(/\s+/g, '-')       // Replace spaces with -
      .replace(/[^\w-]+/g, '')    // Remove non-word characters
      .replace(/--+/g, '-')       // Collapse multiple -
      .replace(/^-+/, '')         // Trim starting -
      .replace(/-+$/, '');        // Trim trailing -
  }
}

module.exports = StringHelper;