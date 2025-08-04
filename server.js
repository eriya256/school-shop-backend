process.on('uncaughtException', (error) => {
  console.error('=== UNCAUGHT EXCEPTION ===', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('=== UNHANDLED REJECTION ===', reason, promise);
  process.exit(1);
});

require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const getRawBody = require('raw-body');
const swaggerUi = require('swagger-ui-express');
const logger = require('./utils/logger');

// --- Main application startup function ---
const startServer = async () => {
  // 1. Establish Database Connection FIRST.
  await require('./config/database')();

  // 2. Register all Mongoose Models.
  require('./models/index');
  logger.info('All Mongoose models registered successfully.');

  // 3. NOW, load all other services, routes, and middleware.
  const swaggerSpec = require('./config/swagger');
  const errorHandler = require('./middleware/error.middleware');
  const CustomError = require('./utils/CustomError');
  const CronService = require('./services/external/cron.service');

  const app = express();

  // 4. Configure Express App

  // Setup Docs Route FIRST, before any security middleware.
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  // Configure Helmet with specific settings for development to avoid SSL issues.
  app.use(
    helmet({
      // This policy forces HTTPS, which we don't want in local dev.
      strictTransportSecurity: false,
      // This can also cause issues with local non-HTTPS resources.
      contentSecurityPolicy: false,
    })
  );

  // Configure CORS for all routes
  const allowedOrigins = [
    'http://localhost:5173',
    'http://172.20.10.2:5050'
  ];
  app.use(
    cors({
      origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        if (origin.includes('localhost') || origin.includes('10.0.0.152')) {
          return callback(null, true);
        }
        if (allowedOrigins.indexOf(origin) === -1) {
          const msg = 'CORS policy violation';
          return callback(new Error(msg), false);
        }
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use('/api/v1/payments/mtn/callback', (req, res, next) => {
    getRawBody(req, { length: req.headers['content-length'], limit: '1mb', encoding: 'utf8' }, (err, string) => {
      if (err) return next(err);
      req.rawBody = string;
      next();
    });
  });

  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: true, limit: '10kb' }));

  app.use((req, res, next) => {
    if (process.env.NODE_ENV === 'development') {
      logger.http(`${req.method} ${req.originalUrl}`);
    }
    next();
  });

  // 5. Use Routes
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
  app.use('/api/v1/admin-notifications', require('./routes/adminNotification.routes'));
  //app.use('/api/v1/admin/notifications', require('./routes/adminNotification.routes'));
  app.use('/api/v1/invoices', require('./routes/invoice.routes'));

  app.all('*', (req, res, next) => next(new CustomError(`URL not found: ${req.originalUrl}`, 404)));
  app.use(errorHandler);

  // 6. Listen for connections.
  const PORT = process.env.PORT || 5050;
  const server = app.listen(PORT, () => {
    logger.info(`Server is running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode.`);
    CronService.startScheduledJobs();
  });

  process.on('SIGTERM', () => {
    logger.info('SIGTERM RECEIVED. Shutting down gracefully.');
    server.close(() => logger.info('Process terminated.'));
  });
};

// --- Execute the server startup ---
startServer();