const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/user');
const RefreshToken = require('../models/refreshToken');
const AppError = require('../utils/AppError');

const ACCESS_COOKIE = 'access_token';
const REFRESH_COOKIE = 'refresh_token';
const ACCESS_TTL_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// A refresh token reused within this window is treated as a harmless race
// (e.g. two tabs refreshing at once), not as a stolen token
const REUSE_GRACE_MS = 10 * 1000;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const hashPassword = (password) => bcrypt.hash(password, 12);

// Only admins may use the dashboard. Accounts are created by an existing admin
// (POST /api/users) or from the command line (npm run create-admin). There is no
// public sign-up.
async function createUser({ name, email, password, role = 'admin' }) {
  if (await User.exists({ email })) {
    throw new AppError(409, 'An account with that email already exists', 'EMAIL_TAKEN');
  }
  return User.create({ name, email, password: await hashPassword(password), role });
}

const notAdmin = () => new AppError(403, 'This account does not have admin access', 'NOT_ADMIN');

async function signin({ email, password }) {
  const user = await User.findOne({ email }).select('+password');
  // Same message for unknown email and wrong password, so emails can't be discovered
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  // Checked only after the password is right, so this never reveals which emails exist
  if (user.role !== 'admin') throw notAdmin();
  return user;
}

// Short-lived access token (JWT) + long-lived refresh token (random, stored hashed in the DB)
async function issueSession(user) {
  const accessToken = jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, { expiresIn: ACCESS_TTL_MS / 1000 });
  const refreshToken = crypto.randomBytes(48).toString('hex');
  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });
  return { accessToken, refreshToken };
}

// Refresh token rotation: each refresh token works once and is swapped for a new one.
// If an already-used token shows up again, someone may have stolen it, so every
// session for that user is revoked.
async function refreshSession(refreshToken) {
  if (!refreshToken) throw new AppError(401, 'Session expired, please sign in again', 'SESSION_EXPIRED');

  const now = new Date();
  const stored = await RefreshToken.findOneAndUpdate(
    { tokenHash: hashToken(refreshToken), revokedAt: null, expiresAt: { $gt: now } },
    { revokedAt: now },
  );

  if (!stored) {
    const reused = await RefreshToken.findOne({ tokenHash: hashToken(refreshToken), revokedAt: { $ne: null } });
    if (reused && now.getTime() - new Date(reused.revokedAt).getTime() > REUSE_GRACE_MS) {
      await RefreshToken.updateMany({ user: reused.user, revokedAt: null }, { revokedAt: now });
    }
    throw new AppError(401, 'Session expired, please sign in again', 'SESSION_EXPIRED');
  }

  const user = await User.findById(stored.user);
  if (!user) throw new AppError(401, 'User account not found', 'SESSION_EXPIRED');
  if (user.role !== 'admin') throw notAdmin();
  return { user, ...(await issueSession(user)) };
}

async function signout(refreshToken) {
  if (!refreshToken) return;
  await RefreshToken.updateOne({ tokenHash: hashToken(refreshToken), revokedAt: null }, { revokedAt: new Date() });
}

// Signs a user out everywhere (used when their admin access is removed)
async function revokeAllSessions(userId) {
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
}

async function getUser(id) {
  const user = await User.findById(id);
  if (!user) throw new AppError(401, 'User account not found', 'UNAUTHENTICATED');
  return user;
}

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  ACCESS_TTL_MS,
  REFRESH_TTL_MS,
  createUser,
  signin,
  issueSession,
  refreshSession,
  signout,
  revokeAllSessions,
  getUser,
};
