const { app, request, useTestDatabase, signedInAgent, lockedOutAgent } = require('./helpers/setup');
const Product = require('../src/models/product');
const Order = require('../src/models/order');

useTestDatabase();

let headphones;
let cable;

beforeEach(async () => {
  [headphones, cable] = await Product.create([
    { name: 'Headphones', price: 89.99, category: 'Audio', stock: 3, description: 'Noise cancelling' },
    { name: 'USB-C Cable', price: 9.99, category: 'Cables', stock: 50 },
  ]);
});

let keyCounter = 0;
const checkout = (overrides = {}) => ({
  items: [{ productId: headphones.id, quantity: 1 }, { productId: cable.id, quantity: 2 }],
  customer: { name: 'Sam Shopper', email: 'Sam@Example.com', phone: '416-555-0100' },
  fulfillment: { method: 'pickup' },
  payment: { token: 'tok_mock_success', brand: 'visa', last4: '4242' },
  idempotencyKey: `test-key-${(keyCounter += 1)}`,
  ...overrides,
});

describe('public catalog', () => {
  it('lists products without sign-in and hides internal fields', async () => {
    const res = await request(app).get('/api/store/products');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.data[0].createdBy).toBeUndefined();
  });

  it('filters by category and lists categories', async () => {
    const res = await request(app).get('/api/store/products?category=Audio');
    expect(res.body.data.map((p) => p.name)).toEqual(['Headphones']);

    const categories = await request(app).get('/api/store/categories');
    expect(categories.body).toEqual(expect.arrayContaining([{ name: 'Audio', count: 1 }, { name: 'Cables', count: 1 }]));
  });

  it('only shows active services', async () => {
    const { agent } = await signedInAgent();
    await agent.post('/api/services').send({ title: 'Screen repair', price: 79 });
    await agent.post('/api/services').send({ title: 'Retired service', price: 10, active: false });
    const res = await request(app).get('/api/store/services');
    expect(res.body.map((s) => s.title)).toEqual(['Screen repair']);
  });
});

describe('POST /api/store/quote', () => {
  it('prices the cart from the database in cents, with HST and delivery', async () => {
    const res = await request(app).post('/api/store/quote').send({
      items: [{ productId: headphones.id, quantity: 1 }, { productId: cable.id, quantity: 2 }],
      fulfillmentMethod: 'delivery',
    });
    expect(res.status).toBe(200);
    // 8999 + 2 * 999 = 10997 subtotal, + 999 delivery = 11996, 13% HST = 1559 (rounded)
    expect(res.body).toMatchObject({ subtotal: 10997, shipping: 999, tax: 1559, total: 13555, problems: [] });
  });

  it('reports items that are short on stock', async () => {
    const res = await request(app).post('/api/store/quote').send({ items: [{ productId: headphones.id, quantity: 5 }] });
    expect(res.body.problems).toEqual([{ productId: headphones.id, message: 'Only 3 left in stock', available: 3 }]);
  });
});

describe('POST /api/store/checkout', () => {
  it('creates a paid order, decreases stock, and never stores the card number', async () => {
    const res = await request(app).post('/api/store/checkout').send(checkout());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'paid',
      total: 12427, // 10997 subtotal + 1430 HST (13%), pickup is free
      customer: { email: 'sam@example.com' },
      payment: { brand: 'visa', last4: '4242', demo: true },
    });
    expect(res.body.orderNumber).toMatch(/^JT-\d{8}-\d{6}$/);

    expect((await Product.findById(headphones.id)).stock).toBe(2);
    expect((await Product.findById(cable.id)).stock).toBe(48);
  });

  it('ignores any price the browser sends', async () => {
    const body = checkout({ items: [{ productId: headphones.id, quantity: 1, price: 0.01, unitPrice: 1 }] });
    const res = await request(app).post('/api/store/checkout').send(body);
    expect(res.body.subtotal).toBe(8999);
  });

  it('rolls everything back when the card is declined', async () => {
    const res = await request(app).post('/api/store/checkout')
      .send(checkout({ payment: { token: 'tok_mock_decline', brand: 'visa', last4: '0002' } }));
    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('PAYMENT_DECLINED');
    expect(await Order.countDocuments()).toBe(0);
    expect((await Product.findById(headphones.id)).stock).toBe(3);
  });

  it('refuses to oversell', async () => {
    const res = await request(app).post('/api/store/checkout')
      .send(checkout({ items: [{ productId: headphones.id, quantity: 4 }] }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CART_CHANGED');
    expect((await Product.findById(headphones.id)).stock).toBe(3);
  });

  it('sells the last unit only once when two shoppers check out at the same time', async () => {
    await Product.updateOne({ _id: headphones.id }, { stock: 1 });
    const buyLast = () => request(app).post('/api/store/checkout')
      .send(checkout({ items: [{ productId: headphones.id, quantity: 1 }] }));
    const results = await Promise.all([buyLast(), buyLast()]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await Product.findById(headphones.id)).stock).toBe(0);
    expect(await Order.countDocuments()).toBe(1);
  });

  it('does not create a second order when the same checkout is submitted twice', async () => {
    const body = checkout();
    const first = await request(app).post('/api/store/checkout').send(body);
    const second = await request(app).post('/api/store/checkout').send(body);
    expect(second.body.orderNumber).toBe(first.body.orderNumber);
    expect(await Order.countDocuments()).toBe(1);
    expect((await Product.findById(headphones.id)).stock).toBe(2);
  });

  it('adds the delivery fee and validates the address', async () => {
    const bad = await request(app).post('/api/store/checkout')
      .send(checkout({ fulfillment: { method: 'delivery', address: { line1: '1 King St', city: 'Toronto', postalCode: '12345' } } }));
    expect(bad.status).toBe(400);

    const ok = await request(app).post('/api/store/checkout')
      .send(checkout({ fulfillment: { method: 'delivery', address: { line1: '1 King St W', city: 'Toronto', postalCode: 'm5h 1a1' } } }));
    expect(ok.status).toBe(201);
    expect(ok.body.shipping).toBe(999);
    expect(ok.body.fulfillment.address.postalCode).toBe('M5H 1A1');
  });
});

describe('order lookup', () => {
  it('needs the matching email', async () => {
    const { body: order } = await request(app).post('/api/store/checkout').send(checkout());

    const found = await request(app).get(`/api/store/orders/${order.orderNumber}?email=sam@example.com`);
    expect(found.status).toBe(200);
    expect(found.body.items).toHaveLength(2);

    const wrongEmail = await request(app).get(`/api/store/orders/${order.orderNumber}?email=someone@else.com`);
    expect(wrongEmail.status).toBe(404);
  });
});

describe('staff order management', () => {
  it('moves an order through its statuses and blocks invalid changes', async () => {
    const { agent } = await signedInAgent();
    const { body: placed } = await request(app).post('/api/store/checkout').send(checkout());
    const order = await Order.findOne({ orderNumber: placed.orderNumber });

    expect((await request(app).get('/api/orders')).status).toBe(401);
    const list = await agent.get('/api/orders?status=paid');
    expect(list.body.total).toBe(1);

    expect((await agent.patch(`/api/orders/${order.id}/status`).send({ status: 'completed' })).status).toBe(400);
    expect((await agent.patch(`/api/orders/${order.id}/status`).send({ status: 'ready' })).body.status).toBe('ready');
    const done = await agent.patch(`/api/orders/${order.id}/status`).send({ status: 'completed' });
    expect(done.body.statusHistory.map((h) => h.status)).toEqual(['paid', 'ready', 'completed']);
  });

  it('cancelling restocks the items and refunds, and needs an admin', async () => {
    const admin = await signedInAgent({ email: 'admin@test.com' });
    const staff = await lockedOutAgent({ email: 'staff@test.com' });
    const { body: placed } = await request(app).post('/api/store/checkout').send(checkout());
    const order = await Order.findOne({ orderNumber: placed.orderNumber });

    expect((await staff.agent.patch(`/api/orders/${order.id}/status`).send({ status: 'cancelled' })).status).toBe(403);

    const cancelled = await admin.agent.patch(`/api/orders/${order.id}/status`).send({ status: 'cancelled' });
    expect(cancelled.body).toMatchObject({ status: 'cancelled', payment: { status: 'refunded' } });
    expect((await Product.findById(headphones.id)).stock).toBe(3);
    expect((await Product.findById(cable.id)).stock).toBe(50);

    const stats = await admin.agent.get('/api/stats');
    expect(stats.body.orders.revenue).toBe(0);
  });
});
