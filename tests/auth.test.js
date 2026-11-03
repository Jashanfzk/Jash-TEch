const { app, request, useTestDatabase, signedInAgent } = require('./helpers/setup');
const RefreshToken = require('../src/models/refreshToken');

useTestDatabase();

const cookieNames = (res) => (res.headers['set-cookie'] ?? []).map((c) => c.split('=')[0]);

describe('POST /api/auth/signup', () => {
  it('creates the account, sets both session cookies and hides the password', async () => {
    const res = await request(app).post('/api/auth/signup')
      .send({ name: 'Ada', email: 'ADA@Example.com ', password: 'password123' });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Ada', email: 'ada@example.com' });
    expect(res.body.user.password).toBeUndefined();
    expect(cookieNames(res)).toEqual(expect.arrayContaining(['access_token', 'refresh_token']));
    expect(res.headers['set-cookie'].join(';')).toMatch(/HttpOnly/);
  });

  it('lets only the first account sign up, as admin', async () => {
    expect((await request(app).get('/api/auth/setup')).body.needsSetup).toBe(true);
    const first = await request(app).post('/api/auth/signup').send({ name: 'Owner', email: 'owner@test.com', password: 'password123' });
    expect(first.body.user.role).toBe('admin');
    expect((await request(app).get('/api/auth/setup')).body.needsSetup).toBe(false);

    const second = await request(app).post('/api/auth/signup').send({ name: 'Shopper', email: 'shopper@test.com', password: 'password123' });
    expect(second.status).toBe(403);
    expect(second.body.error.code).toBe('SIGNUP_CLOSED');
  });

  it('rejects a duplicate email with 409', async () => {
    await signedInAgent({ email: 'dup@test.com' });
    const res = await request(app).post('/api/auth/signup')
      .send({ name: 'Again', email: 'dup@test.com', password: 'password123' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns field-level validation errors', async () => {
    const res = await request(app).post('/api/auth/signup').send({ name: '', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['email', 'name', 'password']);
  });

  it('returns 400 for malformed JSON instead of crashing', async () => {
    const res = await request(app).post('/api/auth/signup').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('POST /api/auth/signin', () => {
  beforeEach(() => signedInAgent({ email: 'login@test.com', password: 'password123' }));

  it('signs in with the right password', async () => {
    const res = await request(app).post('/api/auth/signin').send({ email: 'login@test.com', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('login@test.com');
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
    const signup = await request(app).post('/api/auth/signup')
      .send({ name: 'Rot', email: 'rot@test.com', password: 'password123' });
    const oldRefresh = signup.headers['set-cookie'].find((c) => c.startsWith('refresh_token='));

    const first = await request(app).post('/api/auth/refresh').set('Cookie', oldRefresh);
    expect(first.status).toBe(200);
    expect(cookieNames(first)).toEqual(expect.arrayContaining(['access_token', 'refresh_token']));

    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', oldRefresh);
    expect(reuse.status).toBe(401);
  });

  it('revokes every session when an old refresh token is reused after the grace period', async () => {
    const signup = await request(app).post('/api/auth/signup')
      .send({ name: 'Theft', email: 'theft@test.com', password: 'password123' });
    const stolen = signup.headers['set-cookie'].find((c) => c.startsWith('refresh_token='));

    const legit = await request(app).post('/api/auth/refresh').set('Cookie', stolen);
    const newRefresh = legit.headers['set-cookie'].find((c) => c.startsWith('refresh_token='));

    // Pretend the first token was used a while ago, then an attacker replays it
    await RefreshToken.updateMany({ revokedAt: { $ne: null } }, { revokedAt: new Date(Date.now() - 60_000) });
    expect((await request(app).post('/api/auth/refresh').set('Cookie', stolen)).status).toBe(401);

    // The legitimate user's newer token was revoked too
    expect((await request(app).post('/api/auth/refresh').set('Cookie', newRefresh)).status).toBe(401);
  });

  it('signout revokes the refresh token and clears cookies', async () => {
    const { agent } = await signedInAgent({ email: 'bye@test.com' });
    const res = await agent.post('/api/auth/signout');
    expect(res.status).toBe(200);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});
