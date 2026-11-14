const { app, request, useTestDatabase, signedInAgent, lockedOutAgent } = require('./helpers/setup');

useTestDatabase();

const product = (overrides = {}) => ({ name: 'USB-C Cable', description: 'Braided', price: 9.99, category: 'Cables', ...overrides });

describe('products API', () => {
  let admin;
  let user;

  beforeEach(async () => {
    admin = await signedInAgent({ email: 'admin@test.com' });
    user = await signedInAgent({ email: 'user@test.com' });
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/products')).status).toBe(401);
    expect((await request(app).post('/api/products').send(product())).status).toBe(401);
  });

  it('creates a product owned by the current user, ignoring unknown fields', async () => {
    const res = await user.agent.post('/api/products').send(product({ _id: 'hack', createdBy: 'someone-else', isAdmin: true }));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'USB-C Cable', price: 9.99, stock: 0, createdBy: user.user.id });
    expect(res.body.isAdmin).toBeUndefined();
    expect(res.body.createdAt).toBeDefined();
  });

  it('accepts images hosted on the site', async () => {
    const res = await user.agent.post('/api/products').send(product({ imageUrl: '/products/usb-c-cable.svg' }));
    expect(res.status).toBe(201);
  });

  it('rejects fractional stock and non-http image URLs', async () => {
    const res = await user.agent.post('/api/products').send(product({ stock: 1.5, imageUrl: 'javascript:alert(1)' }));
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['imageUrl', 'stock']);
  });

  it('rejects a negative price and a missing name', async () => {
    const res = await user.agent.post('/api/products').send({ price: -5 });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['name', 'price']);
  });

  it('paginates newest first', async () => {
    for (let i = 1; i <= 12; i += 1) {
      await user.agent.post('/api/products').send(product({ name: `Item ${i}` }));
    }
    const page1 = await user.agent.get('/api/products?limit=5');
    expect(page1.body).toMatchObject({ page: 1, limit: 5, total: 12, totalPages: 3 });
    expect(page1.body.data.map((p) => p.name)).toEqual(['Item 12', 'Item 11', 'Item 10', 'Item 9', 'Item 8']);

    const page3 = await user.agent.get('/api/products?limit=5&page=3');
    expect(page3.body.data).toHaveLength(2);
  });

  it('searches, filters and sorts', async () => {
    await user.agent.post('/api/products').send(product({ name: 'Headphones', price: 89, category: 'Audio', stock: 4 }));
    await user.agent.post('/api/products').send(product({ name: 'Speaker', price: 49, category: 'Audio', stock: 0 }));
    await user.agent.post('/api/products').send(product({ name: 'Charger', price: 19, category: 'Power', stock: 50 }));

    const search = await user.agent.get('/api/products?q=head');
    expect(search.body.data.map((p) => p.name)).toEqual(['Headphones']);

    const audioInStock = await user.agent.get('/api/products?category=Audio&stock=in');
    expect(audioInStock.body.data.map((p) => p.name)).toEqual(['Headphones']);

    const low = await user.agent.get('/api/products?stock=low');
    expect(low.body.data.map((p) => p.name)).toEqual(['Headphones']);

    const out = await user.agent.get('/api/products?stock=out');
    expect(out.body.data.map((p) => p.name)).toEqual(['Speaker']);

    const cheapestFirst = await user.agent.get('/api/products?sort=price');
    expect(cheapestFirst.body.data.map((p) => p.price)).toEqual([19, 49, 89]);
  });

  it('treats search text literally (no regex injection)', async () => {
    await user.agent.post('/api/products').send(product({ name: 'Plain' }));
    const res = await user.agent.get('/api/products?q=.*');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  it('rejects invalid query params', async () => {
    expect((await user.agent.get('/api/products?limit=1000')).status).toBe(400);
    expect((await user.agent.get('/api/products?sort=password')).status).toBe(400);
  });

  it('returns 400 for a malformed id and 404 for a missing one', async () => {
    expect((await user.agent.get('/api/products/not-an-id')).status).toBe(400);
    const missing = await user.agent.get('/api/products/507f1f77bcf86cd799439011');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('lets the owner update and delete', async () => {
    const { body: created } = await user.agent.post('/api/products').send(product());
    const updated = await user.agent.put(`/api/products/${created._id}`).send({ price: 12.5, stock: 7 });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ name: 'USB-C Cable', price: 12.5, stock: 7 });

    expect((await user.agent.delete(`/api/products/${created._id}`)).status).toBe(204);
    expect((await user.agent.get(`/api/products/${created._id}`)).status).toBe(404);
  });

  it('locks out accounts without admin access', async () => {
    const { body: created } = await admin.agent.post('/api/products').send(product());
    const { agent: noAccess } = await lockedOutAgent({ email: 'noaccess@test.com' });

    expect((await noAccess.get('/api/products')).status).toBe(403);
    expect((await noAccess.post('/api/products').send(product())).status).toBe(403);
    expect((await noAccess.put(`/api/products/${created._id}`).send({ price: 1 })).status).toBe(403);
    expect((await noAccess.delete(`/api/products/${created._id}`)).status).toBe(403);
    expect((await admin.agent.get(`/api/products/${created._id}`)).body.price).toBe(9.99);
  });

  it("lets any admin change another admin's product", async () => {
    const { body: userProduct } = await user.agent.post('/api/products').send(product());
    expect((await admin.agent.put(`/api/products/${userProduct._id}`).send({ price: 2 })).status).toBe(200);
    expect((await admin.agent.delete(`/api/products/${userProduct._id}`)).status).toBe(204);
  });
});
