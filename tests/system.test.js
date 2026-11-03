const { app, request, useTestDatabase, signedInAgent } = require('./helpers/setup');

useTestDatabase();

describe('system routes', () => {
  it('GET /api/health reports the database status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('unknown API routes return a JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('sets security headers', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects request bodies over 10kb', async () => {
    const res = await request(app).post('/api/auth/signin').send({ email: 'a@b.com', password: 'x'.repeat(20_000) });
    expect(res.status).toBe(413);
  });

  it('serves the API docs', async () => {
    const res = await request(app).get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.paths['/products']).toBeDefined();
  });
});

describe('GET /api/stats', () => {
  it('summarises products and services', async () => {
    const { agent } = await signedInAgent();
    await agent.post('/api/products').send({ name: 'A', price: 10, category: 'Audio', stock: 20 });
    await agent.post('/api/products').send({ name: 'B', price: 30, category: 'Audio', stock: 0 });
    await agent.post('/api/products').send({ name: 'C', price: 20, stock: 3 });
    await agent.post('/api/services').send({ title: 'S', price: 50, active: false });

    const res = await agent.get('/api/stats');
    expect(res.status).toBe(200);
    expect(res.body.products).toEqual({ total: 3, inStock: 2, lowStock: 1, outOfStock: 1, units: 23, inventoryValue: 260, averagePrice: 20 });
    expect(res.body.lowStock.map((p) => p.name)).toEqual(['B', 'C']);
    expect(res.body.orders).toMatchObject({ total: 0, revenue: 0 });
    expect(res.body.services).toMatchObject({ total: 1, active: 0, inactive: 1 });
    expect(res.body.topCategories[0]).toEqual({ category: 'Audio', count: 2 });
  });
});

describe('admin user management', () => {
  it('only admins can list, create and change the role of users', async () => {
    const admin = await signedInAgent({ email: 'admin@test.com' });
    const user = await signedInAgent({ email: 'user@test.com' });

    expect((await user.agent.get('/api/users')).status).toBe(403);
    expect((await user.agent.post('/api/users').send({ name: 'X', email: 'x@test.com', password: 'password123' })).status).toBe(403);

    const list = await admin.agent.get('/api/users');
    expect(list.body.map((u) => u.email)).toEqual(['admin@test.com', 'user@test.com']);

    const promoted = await admin.agent.patch(`/api/users/${user.user.id}/role`).send({ role: 'admin' });
    expect(promoted.body.role).toBe('admin');

    const created = await admin.agent.post('/api/users').send({ name: 'New Staff', email: 'staff@test.com', password: 'password123' });
    expect(created.status).toBe(201);
    expect(created.body.role).toBe('user');

    const self = await admin.agent.patch(`/api/users/${admin.user.id}/role`).send({ role: 'user' });
    expect(self.status).toBe(400);
  });
});
