/**
 * A wrapper for asynchronous Express route handlers.
 * Catches any errors that occur in an async function and passes them
 * to the next middleware (our global error handler).
 *
 * @param {Function} fn - The asynchronous function to execute.
 * @returns {Function} An Express middleware function.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;