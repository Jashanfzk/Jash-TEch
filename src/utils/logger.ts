const pino = require('pino');
const env = require('../config/env');

const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  // Human-readable logs locally, JSON logs in production (easier for log tools to parse)
  transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty' } : undefined,
});

module.exports = logger;
