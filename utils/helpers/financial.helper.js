/**
 * Utility functions for financial calculations and formatting.
 */
class FinancialHelper {

  /**
   * Rounds a monetary value to a specified number of decimal places (e.g., 2 for currency).
   * @param {number} value - The number to round.
   * @param {number} decimals - Number of decimal places.
   * @returns {number} The rounded number.
   */
  static roundCurrency(value, decimals = 2) {
    return Number(Math.round(value + 'e' + decimals) + 'e-' + decimals);
  }

  /**
   * Formats a monetary value to a currency string.
   * @param {number} amount - The monetary amount.
   * @param {string} currencyCode - The currency code (e.g., 'UGX', 'USD').
   * @param {string} locale - The locale for formatting (e.g., 'en-US', 'en-UG').
   * @returns {string} The formatted currency string.
   */
  static formatCurrency(amount, currencyCode = 'UGX', locale = 'en-US') {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
    }).format(amount);
  }

  /**
   * Calculates a percentage of a value.
   * @param {number} value - The base value.
   * @param {number} percentage - The percentage to calculate (e.g., 5 for 5%).
   * @returns {number} The calculated percentage amount.
   */
  static calculatePercentage(value, percentage) {
    return (value * percentage) / 100;
  }
}

module.exports = FinancialHelper;