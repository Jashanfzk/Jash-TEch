const env = require('../config/env');
const authService = require('../services/auth.service');

const { ACCESS_COOKIE, REFRESH_COOKIE, ACCESS_TTL_MS, REFRESH_TTL_MS } = authService;

const baseCookie = { httpOnly: true, sameSite: 'lax', secure: env.COOKIE_SECURE };
// The refresh cookie is only sent to /api/auth, so normal API calls never carry it
const refreshCookie = { ...baseCookie, path: '/api/auth' };

async function startSession(res, user) {
  const { accessToken, refreshToken } = await authService.issueSession(user);
  res.cookie(ACCESS_COOKIE, accessToken, { ...baseCookie, maxAge: ACCESS_TTL_MS });
  res.cookie(REFRESH_COOKIE, refreshToken, { ...refreshCookie, maxAge: REFRESH_TTL_MS });
}

function clearSession(res) {
  res.clearCookie(ACCESS_COOKIE, baseCookie);
  res.clearCookie(REFRESH_COOKIE, refreshCookie);
}

async function signup(req, res) {
  const user = await authService.signup(req.valid.body);
  await startSession(res, user);
  res.status(201).json({ user: user.toPublic() });
}

async function signin(req, res) {
  const user = await authService.signin(req.valid.body);
  await startSession(res, user);
  res.json({ user: user.toPublic() });
}

async function refresh(req, res) {
  try {
    const { user, accessToken, refreshToken } = await authService.refreshSession(req.cookies?.[REFRESH_COOKIE]);
    res.cookie(ACCESS_COOKIE, accessToken, { ...baseCookie, maxAge: ACCESS_TTL_MS });
    res.cookie(REFRESH_COOKIE, refreshToken, { ...refreshCookie, maxAge: REFRESH_TTL_MS });
    res.json({ user: user.toPublic() });
  } catch (error) {
    clearSession(res);
    throw error;
  }
}

async function signout(req, res) {
  await authService.signout(req.cookies?.[REFRESH_COOKIE]);
  clearSession(res);
  res.json({ message: 'Signed out' });
}

// Tells the sign-in page whether to offer "create the first admin account"
async function setup(req, res) {
  res.json({ needsSetup: await authService.needsSetup() });
}

async function me(req, res) {
  const user = await authService.getUser(req.user.id);
  res.json({ user: user.toPublic() });
}

module.exports = { signup, signin, refresh, signout, me, setup };
