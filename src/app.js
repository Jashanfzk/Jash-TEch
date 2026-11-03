const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const pinoHttp = require('pino-http');
const env = require('./config/env');
const logger = require('./utils/logger');
const apiRouter = require('./routes');
const { errorHandler } = require('./middleware/error');

const clientDist = path.join(__dirname, '..', 'client', 'dist');

// Builds the Express app without starting it, so tests can import it directly
function createApp() {
  const app = express();

  // Render (and most hosts) sit behind one proxy; needed for correct client IPs in rate limiting
  app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      // Only tell browsers to force HTTPS when we are actually served over HTTPS (not local Docker)
      directives: {
        upgradeInsecureRequests: env.COOKIE_SECURE ? [] : null,
        // Product images can be hosted anywhere on https (e.g. a CDN)
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  app.use('/api', apiRouter);

  // The React app: static files, then index.html for any other path so React Router can handle it
  app.use(express.static(clientDist));
  app.get('/{*path}', (req, res, next) => {
    res.sendFile(path.join(clientDist, 'index.html'), (error) => {
      if (error) next();
    });
  });

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
