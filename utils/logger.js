// --- START OF FILE utils/logger.js ---
const winston = require('winston');
const path = require('path');
const { combine, timestamp, printf, colorize, align, json } = winston.format;

const logDir = path.join(__dirname, '../logs');

const errorLog = path.join(logDir, 'error', 'error.log');
const combinedLog = path.join(logDir, 'access', 'combined.log');
const debugLog = path.join(logDir, 'debug', 'debug.log');

const customLevels = {
  levels: {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    verbose: 4,
    debug: 5,
    silly: 6,
  },
  colors: {
    error: 'red',
    warn: 'yellow',
    info: 'green',
    http: 'magenta',
    debug: 'blue',
  },
};

winston.addColors(customLevels.colors);

const logFormat = combine(
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS A' }),
  align(),
  printf((info) => `[${info.timestamp}] ${info.level}: ${info.message}`)
);

const consoleFormat = combine(
  colorize({ all: true }),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS A' }),
  align(),
  printf((info) => `[${info.timestamp}] ${info.level}: ${info.message}`)
);

const logger = winston.createLogger({
  levels: customLevels.levels,
  level: process.env.LOG_LEVEL || 'debug',
  transports: [
    new winston.transports.Console({
      format: consoleFormat,
    }),
    new winston.transports.File({
      filename: errorLog,
      level: 'error',
      format: combine(logFormat, json()),
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: combinedLog,
      format: combine(logFormat, json()),
      maxsize: 5242880,
      maxFiles: 5,
    }),
     new winston.transports.File({
      filename: debugLog,
      level: 'debug',
      format: combine(logFormat, json()),
      maxsize: 5242880,
      maxFiles: 5,
    }),
  ],
  exitOnError: false, // Do not exit on handled exceptions
});

module.exports = logger;
// --- END OF FILE utils/logger.js ---