const crypto = require('crypto');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const logger = require('../utils/logger');

/**
 * Middleware to verify incoming MTN MoMo webhook signatures.
 * MTN typically uses an HMAC-SHA256 signature, where the raw request body
 * is signed using a secret key provided to you by MTN or configured.
 * This middleware needs access to the raw request body (ensure raw-body package is used in server.js for this route).
 *
 * NOTE: The exact header name for the signature may vary by MTN's specific setup.
 *       You will need to consult MTN MoMo API webhook documentation to confirm
 *       what header name they use for the signature (e.g., 'X-Callback-Signature', 'X-Mtn-Signature').
 *       For now, we'll assume a generic header name. Replace 'x-mtn-signature' below
 *       with the correct header name if you find it in MTN's docs.
 */
exports.verifyMtnWebhookSignature = asyncHandler(async (req, res, next) => {
  const mtnSignatureHeader = req.headers['x-mtn-signature']; // Placeholder: Confirm MTN's actual header name

  if (!mtnSignatureHeader) {
    logger.warn('MTN webhook received without signature header.', { ip: req.ip });
    return next(new CustomError('Webhook signature missing.', 403));
  }

  // Retrieve the secret key for webhook verification from environment variables
  // IMPORTANT: Ensure you configure MTN_WEBHOOK_SECRET in your .env
  const webhookSecret = process.env.MTN_WEBHOOK_SECRET;

  if (!webhookSecret) {
    logger.error('MTN_WEBHOOK_SECRET environment variable is not configured.', { ip: req.ip });
    // In production, you might want to return 500 here as this is a server misconfiguration
    return next(new CustomError('Webhook validation internal error.', 500));
  }

  // The rawBody must be available on the request object from previous middleware
  if (!req.rawBody) {
    logger.error('Raw body not available for MTN webhook signature verification.', { ip: req.ip });
    return next(new CustomError('Webhook parsing error, raw body missing.', 500));
  }

  try {
    // Compute our own signature from the raw body and the secret
    // Note: MTN usually prefixes the signature type, e.g., 'sha256=<hash>'
    // Adapt `hmac` generation based on exact format if necessary.
    const hmac = crypto.createHmac('sha256', webhookSecret);
    hmac.update(req.rawBody);
    const digest = hmac.digest('hex');

    // Expected format: `sha256=abcdef123456...`
    const expectedSignature = `sha256=${digest}`; // Adjust based on MTN's expected format if different

    // SECURITY: Use timing-safe comparison to prevent timing attacks
    // Convert both to buffers and compare byte by byte
    const signatureBuffer = Buffer.from(mtnSignatureHeader);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) {
      logger.warn('MTN webhook signature mismatch.', {
        ip: req.ip,
        provided: mtnSignatureHeader,
        computed: expectedSignature.slice(0, 20) + '...', // Log truncated to avoid leaking full signature
        details: 'Potential spoofing attempt or misconfiguration'
      });
      return next(new CustomError('Webhook signature validation failed.', 403));
    }

    logger.info('MTN webhook signature successfully verified.', { ip: req.ip });
    next(); // Signature valid, proceed to the webhook handler
  } catch (error) {
    logger.error('Error during MTN webhook signature verification:', { error: error.message, stack: error.stack, ip: req.ip });
    return next(new CustomError('Internal error verifying webhook signature.', 500));
  }
});