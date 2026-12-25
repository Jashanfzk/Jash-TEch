const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const User = require('../models/user');
const { ACCESS_COOKIE } = require('../services/auth.service');

// Authentication: who are you? Verifies the short-lived access token cookie, then
// reads the account's current role from the database, so removing someone's admin
// access takes effect on their very next request (not when their token expires).
async function requireAuth(req, res, next) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return next(new AppError(401, 'Authentication required', 'UNAUTHENTICATED'));

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (error) {
    const code = error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED';
    return next(new AppError(401, 'Invalid or expired session', code));
  }

  try {
    const user = await User.findById(payload.sub).select('role').lean();
    if (!user) return next(new AppError(401, 'User account not found', 'UNAUTHENTICATED'));
    req.user = { id: payload.sub, role: user.role };
    return next();
  } catch (error) {
    return next(error);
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

// Everything in the dashboard API is for admins only
const requireAdmin = [requireAuth, requireRole('admin')];

module.exports = { requireAuth, requireRole, requireAdmin };
