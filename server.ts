// Entry point: connect to MongoDB, start the HTTP server, and shut down cleanly.
const mongoose = require('mongoose');
const env = require('./src/config/env');
const logger = require('./src/utils/logger');
const { createApp } = require('./src/app');

async function start() {
  await mongoose.connect(env.MONGO_URI);
  logger.info('Connected to MongoDB');

  const server = createApp().listen(env.PORT, () => {
    logger.info(`Server running on http://localhost:${env.PORT}`);
  });

  // Graceful shutdown: stop accepting requests, let in-flight ones finish, then close the DB.
  // Hosts like Render and Docker send SIGTERM before stopping a container.
  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((error) => {
  logger.error({ err: error }, 'Failed to start server');
  process.exit(1);
});
