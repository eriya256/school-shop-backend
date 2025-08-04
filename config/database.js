const mongoose = require('mongoose');
const logger = require('../utils/logger'); // Import the logger

const connectDB = async () => {
  try {
    // Aggressive step to clear existing Mongoose models after a database drop (for development)
    // This helps avoid schema re-registration issues if database is reset often without server restart.
    // In production, server usually restarts with fresh connections.
    if (mongoose.connection.models && process.env.NODE_ENV === 'development') {
        Object.keys(mongoose.connection.models).forEach(key => {
            delete mongoose.connection.models[key];
        });
        logger.warn('Mongoose models explicitly cleared (development only).');
    }

    const conn = await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      // Setting explicit directConnection might resolve intermittent replica set timeout if it's struggling
      // However, it should only be set to true if you are SURE you are connecting to a single Mongod process directly,
      // not a sharded cluster or a load balancer. It IS suitable for a single node replica set for local dev.
      directConnection: true // Ensure direct connection, bypasses topology discovery if complex
    });

    logger.info(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    logger.error(`MongoDB Connection Error: ${error.message}`);
    // Exit process with failure
    process.exit(1);
  }
};

module.exports = connectDB;