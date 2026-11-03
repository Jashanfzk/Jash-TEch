const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { ACCESS_COOKIE } = require('../services/auth.service');

// Authentication: who are you? Verifies the short-lived access token cookie.
function requireAuth(req, res, next) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return next(new AppError(401, 'Authentication required', 'UNAUTHENTICATED'));

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    req.user = { id: payload.sub, role: payload.role };
    return next();
  } catch (error) {
    const code = error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED';
    return next(new AppError(401, 'Invalid or expired session', code));
  }
}

// Authorization: what are you allowed to do? Use after requireAuth.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return next(new AppError(403, 'You do not have permission to do that', 'FORBIDDEN'));
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };
