/**
 * Utility functions for sending consistent API responses.
 */
class ResponseHandler {

    /**
     * Sends a success response.
     * @param {object} res - Express response object.
     * @param {number} statusCode - HTTP status code.
     * @param {string} message - Success message.
     * @param {object} data - Data to send in the response.
     */
    static success(res, statusCode, message, data = {}) {
        res.status(statusCode).json({
            success: true,
            message: message,
            data: data,
        });
    }

    /**
     * Sends an error response.
     * Not typically used for general errors, but could be for specific, controlled client-side errors.
     * Global error handler (`error.middleware.js`) handles most server errors.
     * @param {object} res - Express response object.
     * @param {number} statusCode - HTTP status code.
     * @param {string} message - Error message.
     * @param {Array<object>} [errors] - Optional array of specific errors.
     */
    static error(res, statusCode, message, errors = []) {
        res.status(statusCode).json({
            success: false,
            message: message,
            errors: errors,
        });
    }

    /**
     * Sends a validation error response.
     * Primarily handled by `validation.middleware.js` and `error.middleware.js`,
     * but this utility provides a manual option.
     * @param {object} res - Express response object.
     * @param {Array<object>} errors - Array of validation error objects.
     */
    static validationError(res, errors) {
        res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.map(err => ({ field: err.path, message: err.msg, value: err.value })),
        });
    }
}

module.exports = ResponseHandler;