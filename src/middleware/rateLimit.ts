const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const limiter = (limit, message) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { message, code: 'RATE_LIMITED' } },
});

// Slows down password guessing on sign in / sign up: N attempts per IP every 15 minutes
const authLimiter = limiter(env.AUTH_RATE_LIMIT, 'Too many attempts, please try again later');

// Placing and looking up orders: generous for real shoppers, blocks scripted abuse
const checkoutLimiter = limiter(env.AUTH_RATE_LIMIT * 3, 'Too many requests, please try again later');

module.exports = { authLimiter, checkoutLimiter };
