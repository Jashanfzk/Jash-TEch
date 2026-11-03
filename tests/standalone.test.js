// The same guarantees as store.test.js and repairs.test.js, but on a standalone MongoDB
// (a plain local install), where transactions aren't available and undo steps are used instead.
const { app, request, useTestDatabase, signedInAgent } = require('./helpers/setup');
const Product = require('../src/models/product');
const Service = require('../src/models/service');
const Order = require('../src/models/order');
const RepairBooking = require('../src/models/repairBooking');
const SlotCounter = require('../src/models/slotCounter');
const { supportsTransactions } = require('../src/utils/atomic');

useTestDatabase({ standalone: true });

let product;
let service;
let key = 0;

beforeEach(async () => {
  product = await Product.create({ name: 'Earbuds', price: 79.99, stock: 3 });
  service = await Service.create({ title: 'Screen Replacement', price: 129, duration: 60 });
});

const order = (overrides = {}) => ({
  items: [{ productId: product.id, quantity: 1 }],
  customer: { name: 'Sam', email: 'sam@example.com' },
  fulfillment: { method: 'pickup' },
  payment: { token: 'tok_mock_success', brand: 'visa', last4: '4242' },
  idempotencyKey: `standalone-order-${(key += 1)}`,
  ...overrides,
});

async function firstOpenSlot() {
  const { body } = await request(app).get(`/api/store/repairs/slots?serviceId=${service.id}`);
  for (const day of body.days) {
    const slot = day.slots.find((s) => s.available);
    if (slot) return { date: day.date, time: slot.time };
  }
  throw new Error('No open slot');
}

const repair = (slot) => ({
  serviceId: service.id,
  ...slot,
  device: { kind: 'phone', model: 'Pixel 8' },
  issue: 'Cracked screen',
  customer: { name: 'Riya', email: 'riya@example.com', phone: '416-555-0199' },
  idempotencyKey: `standalone-repair-${(key += 1)}`,
});

it('is really running without transactions', async () => {
  expect(await supportsTransactions()).toBe(false);
});

describe('checkout on standalone MongoDB', () => {
  it('places an order and takes the stock', async () => {
    const res = await request(app).post('/api/store/checkout').send(order());
    expect(res.status).toBe(201);
    expect((await Product.findById(product.id)).stock).toBe(2);
  });

  it('gives the stock back when the card is declined', async () => {
    const res = await request(app).post('/api/store/checkout')
      .send(order({ payment: { token: 'tok_mock_decline', brand: 'visa', last4: '0002' } }));
    expect(res.status).toBe(402);
    expect((await Product.findById(product.id)).stock).toBe(3);
    expect(await Order.countDocuments()).toBe(0);
  });

  it('gives back stock already taken when a later item in the cart has sold out', async () => {
    const soldOut = await Product.create({ name: 'Last one', price: 10, stock: 1 });
    const body = order({ items: [{ productId: product.id, quantity: 2 }, { productId: soldOut.id, quantity: 1 }] });
    // Another shopper buys the last unit just before our second stock update runs
    const realUpdate = Product.updateOne.bind(Product);
    let calls = 0;
    const spy = jest.spyOn(Product, 'updateOne').mockImplementation((filter, ...rest) => {
      calls += 1;
      if (calls === 2) return realUpdate({ _id: soldOut.id }, { stock: 0 }).then(() => realUpdate(filter, ...rest));
      return realUpdate(filter, ...rest);
    });
    const res = await request(app).post('/api/store/checkout').send(body);
    spy.mockRestore();

    expect(res.status).toBe(409);
    expect((await Product.findById(product.id)).stock).toBe(3);
  });

  it('sells the last unit only once', async () => {
    await Product.updateOne({ _id: product.id }, { stock: 1 });
    const results = await Promise.all([1, 2].map(() => request(app).post('/api/store/checkout').send(order())));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await Product.findById(product.id)).stock).toBe(0);
  });

  it('cancelling restocks once, even if clicked twice', async () => {
    const admin = await signedInAgent();
    const { body: placed } = await request(app).post('/api/store/checkout').send(order({ items: [{ productId: product.id, quantity: 2 }] }));
    const saved = await Order.findOne({ orderNumber: placed.orderNumber });

    const results = await Promise.all([1, 2].map(() => admin.agent.patch(`/api/orders/${saved.id}/status`).send({ status: 'cancelled' })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await Product.findById(product.id)).stock).toBe(3);
  });
});

describe('repair booking on standalone MongoDB', () => {
  it('books, and never lets more than two people take one time', async () => {
    const slot = await firstOpenSlot();
    const results = await Promise.all([1, 2, 3, 4].map(() => request(app).post('/api/store/repairs').send(repair(slot))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    expect(await RepairBooking.countDocuments()).toBe(2);
  });

  it('gives the time slot back if saving the booking fails', async () => {
    const slot = await firstOpenSlot();
    const spy = jest.spyOn(RepairBooking, 'create').mockRejectedValueOnce(new Error('disk full'));
    const res = await request(app).post('/api/store/repairs').send(repair(slot));
    spy.mockRestore();

    expect(res.status).toBe(500);
    const counter = await SlotCounter.findOne();
    expect(counter.count).toBe(0);
  });

  it('cancelling frees the time slot', async () => {
    const { agent } = await signedInAgent();
    const slot = await firstOpenSlot();
    await request(app).post('/api/store/repairs').send(repair(slot));
    await request(app).post('/api/store/repairs').send(repair(slot));
    expect((await request(app).post('/api/store/repairs').send(repair(slot))).status).toBe(409);

    const first = await RepairBooking.findOne();
    expect((await agent.patch(`/api/repairs/${first.id}/status`).send({ status: 'cancelled' })).status).toBe(200);
    expect((await request(app).post('/api/store/repairs').send(repair(slot))).status).toBe(201);
  });
});
