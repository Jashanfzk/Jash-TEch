const { app, request, useTestDatabase, signedInAgent, lockedOutAgent } = require('./helpers/setup');
const RefreshToken = require('../src/models/refreshToken');
const User = require('../src/models/user');
const authService = require('../src/services/auth.service');

useTestDatabase();

const cookieNames = (res) => (res.headers['set-cookie'] ?? []).map((c) => c.split('=')[0]);

describe('no public sign-up', () => {
  it('has no sign-up or setup endpoint', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: 'Ada', email: 'ada@test.com', password: 'password123' });
    expect(res.status).toBe(404);
    expect((await request(app).get('/api/auth/setup')).status).toBe(404);
    expect(await User.countDocuments()).toBe(0);
  });

  it('does not make the first account an admin', async () => {
    const first = await authService.createUser({ name: 'First', email: 'first@test.com', password: 'password123', role: 'user' });
    const res = await request(app).post('/api/auth/signin').send({ email: 'first@test.com', password: 'password123' });
    expect(first.role).toBe('user');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_ADMIN');
    expect(cookieNames(res)).not.toContain('access_token');
  });
});

describe('POST /api/auth/signin', () => {
  beforeEach(() => signedInAgent({ email: 'login@test.com', password: 'password123' }));

  it('signs an admin in, sets HttpOnly session cookies and hides the password', async () => {
    const res = await request(app).post('/api/auth/signin').send({ email: 'LOGIN@test.com ', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'login@test.com', role: 'admin' });
    expect(res.body.user.password).toBeUndefined();
    expect(cookieNames(res)).toEqual(expect.arrayContaining(['access_token', 'refresh_token']));
    expect(res.headers['set-cookie'].join(';')).toMatch(/HttpOnly/);
  });

  it('refuses accounts without admin access, but only after checking the password', async () => {
    await authService.createUser({ name: 'No Access', email: 'noaccess@test.com', password: 'password123', role: 'user' });
    const right = await request(app).post('/api/auth/signin').send({ email: 'noaccess@test.com', password: 'password123' });
    expect(right.status).toBe(403);
    expect(right.body.error.code).toBe('NOT_ADMIN');

    const wrong = await request(app).post('/api/auth/signin').send({ email: 'noaccess@test.com', password: 'wrong-password' });
    expect(wrong.status).toBe(401);
  });

  it('returns field-level validation errors', async () => {
    const res = await request(app).post('/api/auth/signin').send({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['email', 'password']);
  });

  it('returns 400 for malformed JSON instead of crashing', async () => {
    const res = await request(app).post('/api/auth/signin').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const wrongPassword = await request(app).post('/api/auth/signin').send({ email: 'login@test.com', password: 'nope-nope' });
    const unknownEmail = await request(app).post('/api/auth/signin').send({ email: 'ghost@test.com', password: 'password123' });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });

  it('rejects non-string input with 400 instead of a 500', async () => {
    const res = await request(app).post('/api/auth/signin').send({ email: { $ne: null }, password: 'x' });
    expect(res.status).toBe(400);
  });
});

describe('session lifecycle', () => {
  it('GET /me requires a session', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('GET /me returns the signed-in user', async () => {
    const { agent } = await signedInAgent({ email: 'me@test.com' });
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('me@test.com');
  });

  it('rotates the refresh token: the old one stops working', async () => {
    await authService.createUser({ name: 'Rot', email: 'rot@test.com', password: 'password123' });
    const signin = await request(app).post('/api/auth/signin').send({ email: 'rot@test.com', password: 'password123' });
    const oldRefresh = signin.headers['set-cookie'].find((c) => c.startsWith('refresh_token='));

    const first = await request(app).post('/api/auth/refresh').set('Cookie', oldRefresh);
    expect(first.status).toBe(200);
    expect(cookieNames(first)).toEqual(expect.arrayContaining(['access_token', 'refresh_token']));

    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', oldRefresh);
    expect(reuse.status).toBe(401);
  });

  it('revokes every session when an old refresh token is reused after the grace period', async () => {
    await authService.createUser({ name: 'Theft', email: 'theft@test.com', password: 'password123' });
    const signin = await request(app).post('/api/auth/signin').send({ email: 'theft@test.com', password: 'password123' });
    const stolen = signin.headers['set-cookie'].find((c) => c.startsWith('refresh_token='));

    const legit = await request(app).post('/api/auth/refresh').set('Cookie', stolen);
    const newRefresh = legit.headers['set-cookie'].find((c) => c.startsWith('refresh_token='));

    // Pretend the first token was used a while ago, then an attacker replays it
    await RefreshToken.updateMany({ revokedAt: { $ne: null } }, { revokedAt: new Date(Date.now() - 60_000) });
    expect((await request(app).post('/api/auth/refresh').set('Cookie', stolen)).status).toBe(401);

    // The legitimate user's newer token was revoked too
    expect((await request(app).post('/api/auth/refresh').set('Cookie', newRefresh)).status).toBe(401);
  });

  it('locks out an account the moment its admin access is removed', async () => {
    const { agent } = await lockedOutAgent({ email: 'gone@test.com' });
    expect((await agent.get('/api/auth/me')).status).toBe(403);
    expect((await agent.get('/api/products')).status).toBe(403);
    // Its refresh token cannot start a new session either
    const refresh = await agent.post('/api/auth/refresh');
    expect(refresh.status).toBe(403);
    expect(refresh.body.error.code).toBe('NOT_ADMIN');
  });

  it('signout revokes the refresh token and clears cookies', async () => {
    const { agent } = await signedInAgent({ email: 'bye@test.com' });
    const res = await agent.post('/api/auth/signout');
    expect(res.status).toBe(200);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});
