// Load environment variables locally, but Vercel will provide them in production
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const logger = require('./utils/logger');

// --- DATABASE CONNECTION MANAGEMENT ---
// Cache the database connection to avoid reconnecting on every serverless function invocation
let cachedDb = null;
const connectToDatabase = require('./config/database');

async function getDbConnection() {
  if (cachedDb) {
    return cachedDb;
  }
  await connectToDatabase();
  cachedDb = mongoose.connection;
  return cachedDb;
}

// --- MODEL REGISTRATION ---
// Ensure models are registered only once
require('./models/index');
logger.info('All Mongoose models registered successfully.');

// --- LOAD OTHER MODULES ---
const swaggerSpec = require('./config/swagger');
const errorHandler = require('./middleware/error.middleware');
const CustomError = require('./utils/CustomError');

// --- CREATE EXPRESS APP ---
const app = express();

// --- CONFIGURE EXPRESS APP ---

// Setup Docs Route before security middleware
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use(helmet({
  strictTransportSecurity: false,
  contentSecurityPolicy: false,
}));

// Configure CORS (IMPORTANT: Update for production)
const allowedOrigins = [
  'http://localhost:5173',
  process.env.FRONTEND_URL, // Add your frontend's Vercel URL here via an env variable
];
app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Log development origins for convenience
      if (process.env.NODE_ENV === 'development' && (origin.includes('localhost') || origin.includes('10.0.0.'))) {
        return callback(null, true);
      }
      const msg = 'CORS policy violation';
      return callback(new Error(msg), false);
    },
    credentials: true,
  })
);

// Body Parsers: Handle JSON and URL-encoded data.
// Vercel handles raw body for us if we export the handler correctly.
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Logging Middleware
app.use((req, res, next) => {
  if (process.env.NODE_ENV === 'development') {
    logger.http(`${req.method} ${req.originalUrl}`);
  }
  next();
});

// --- USE ROUTES ---
app.use('/api/v1/auth', require('./routes/auth.routes'));
app.use('/api/v1/admin', require('./routes/admin.routes'));
app.use('/api/v1/users', require('./routes/user.routes'));
app.use('/api/v1/children', require('./routes/child.routes'));
app.use('/api/v1/parents', require('./routes/parent.routes'));
app.use('/api/v1/payments', require('./routes/payment.routes'));
app.use('/api/v1/products', require('./routes/product.routes'));
app.use('/api/v1/requireditems', require('./routes/requiredItem.routes'));
app.use('/api/v1/orders', require('./routes/order.routes'));
app.use('/api/v1/transactions', require('./routes/transaction.routes'));
app.use('/api/v1/vendor', require('./routes/vendor.routes'));
app.use('/api/v1/entitlements', require('./routes/entitlement.routes'));
app.use('/api/v1/upload', require('./routes/upload.routes'));
app.use('/api/v1/accounting', require('./routes/accounting.routes'));
app.use('/api/v1/settlements', require('./routes/settlement.routes'));
app.use('/api/v1/notifications', require('./routes/notification.routes'));
app.use('/api/v1/invoices', require('./routes/invoice.routes'));

// --- ERROR HANDLING ---
app.all('*', (req, res, next) => next(new CustomError(`URL not found: ${req.originalUrl}`, 404)));
app.use(errorHandler);

// --- MAIN HANDLER FOR VERCEL ---
// This function connects to the DB and then processes the request.
const handler = async (req, res) => {
  try {
    await getDbConnection();
    app(req, res);
  } catch (error) {
    logger.error('Error connecting to database or processing request:', error);
    res.status(500).send('Internal Server Error');
  }
};

// Export the handler for Vercel.
module.exports = handler;