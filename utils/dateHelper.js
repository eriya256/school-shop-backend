const moment = require('moment'); // For easy date manipulation

/**
 * Utility functions for date and time manipulations.
 * Leverages `moment` library for robust handling.
 */
class DateHelper {

  /**
   * Checks if a given date string is valid.
   * @param {string} dateString - The date string to validate.
   * @returns {boolean} True if the date string is valid, false otherwise.
   */
  static isValidDate(dateString) {
    return moment(dateString, moment.ISO_8601, true).isValid();
  }

  /**
   * Formats a Date object or string into a standard YYYY-MM-DD string.
   * @param {Date|string} date - The date to format.
   * @returns {string} The formatted date string.
   */
  static formatToYYYYMMDD(date) {
    return moment(date).format('YYYY-MM-DD');
  }

  /**
   * Adds a specified number of days to a date.
   * @param {Date|string} date - The starting date.
   * @param {number} days - Number of days to add.
   * @returns {Date} The new Date object.
   */
  static addDays(date, days) {
    return moment(date).add(days, 'days').toDate();
  }

  /**
   * Gets the start of the day for a given date in UTC.
   * This is crucial for date-based comparisons in databases.
   * @param {Date|string} date - The date.
   * @returns {Date} A new Date object representing the start of the day in UTC.
   */
  static getStartOfDayUTC(date) {
    return moment.utc(date).startOf('day').toDate();
  }
}

module.exports = DateHelper;
```**Action:** Also install the `moment` library:
```bash
npm install moment