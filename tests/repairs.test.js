const { app, request, useTestDatabase, signedInAgent } = require('./helpers/setup');
const Service = require('../src/models/service');
const RepairBooking = require('../src/models/repairBooking');
const { storeNow, addDays } = require('../src/utils/storeTime');

useTestDatabase();

let screen;
let keyCounter = 0;

beforeEach(async () => {
  screen = await Service.create({ title: 'Screen Replacement', price: 129, duration: 60, details: 'New screen' });
});

// The first bookable time from the public calendar (whatever day the tests run)
async function firstOpenSlot(serviceId = screen.id) {
  const { body } = await request(app).get(`/api/store/repairs/slots?serviceId=${serviceId}`);
  for (const day of body.days) {
    const slot = day.slots.find((s) => s.available);
    if (slot) return { date: day.date, time: slot.time };
  }
  throw new Error('No open slot found');
}

const booking = (slot, overrides = {}) => ({
  serviceId: screen.id,
  ...slot,
  device: { kind: 'phone', model: 'iPhone 13' },
  issue: 'Cracked screen after a drop',
  customer: { name: 'Riya Patel', email: 'Riya@Example.com', phone: '416-555-0199' },
  idempotencyKey: `repair-key-${(keyCounter += 1)}`,
  ...overrides,
});

describe('repair availability', () => {
  it('lists 14 days of start times that fit inside opening hours', async () => {
    const res = await request(app).get(`/api/store/repairs/slots?serviceId=${screen.id}`);
    expect(res.status).toBe(200);
    expect(res.body.service).toMatchObject({ title: 'Screen Replacement', duration: 60 });
    expect(res.body.days).toHaveLength(14);
    expect(res.body.days[0].date).toBe(storeNow().date);

    // A 60-minute repair on a 10am-8pm day can start from 10:00 to 19:00
    const weekdayRow = res.body.days.find((d) => d.slots.length && d.slots[0].time === '10:00' && d.slots.at(-1).time === '19:00');
    expect(weekdayRow).toBeDefined();
  });

  it('does not offer inactive services', async () => {
    const retired = await Service.create({ title: 'Old', price: 1, active: false });
    expect((await request(app).get(`/api/store/repairs/slots?serviceId=${retired.id}`)).status).toBe(404);
  });
});

describe('POST /api/store/repairs', () => {
  it('books an appointment with a snapshot of the service', async () => {
    const slot = await firstOpenSlot();
    const res = await request(app).post('/api/store/repairs').send(booking(slot));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'booked',
      slot,
      service: { title: 'Screen Replacement', price: 129, duration: 60 },
      customer: { email: 'riya@example.com' },
    });
    expect(res.body.bookingNumber).toMatch(/^RB-\d{8}-\d{6}$/);
  });

  it('allows two bookings per time (two technicians), then says the time is full', async () => {
    const slot = await firstOpenSlot();
    expect((await request(app).post('/api/store/repairs').send(booking(slot))).status).toBe(201);
    expect((await request(app).post('/api/store/repairs').send(booking(slot))).status).toBe(201);

    const third = await request(app).post('/api/store/repairs').send(booking(slot));
    expect(third.status).toBe(409);
    expect(third.body.error.code).toBe('SLOT_FULL');

    const { body } = await request(app).get(`/api/store/repairs/slots?serviceId=${screen.id}`);
    const day = body.days.find((d) => d.date === slot.date);
    expect(day.slots.find((s) => s.time === slot.time).available).toBe(false);
  });

  it('never overbooks when many people grab the same time at once', async () => {
    const slot = await firstOpenSlot();
    const results = await Promise.all([1, 2, 3, 4].map(() => request(app).post('/api/store/repairs').send(booking(slot))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(await RepairBooking.countDocuments({ 'slot.date': slot.date, 'slot.time': slot.time })).toBe(2);
  });

  it('rejects times that are not on the calendar', async () => {
    const slot = await firstOpenSlot();
    const offGrid = await request(app).post('/api/store/repairs').send(booking({ date: slot.date, time: '10:10' }));
    expect(offGrid.status).toBe(400);
    const tooLate = await request(app).post('/api/store/repairs').send(booking({ date: slot.date, time: '23:00' }));
    expect(tooLate.status).toBe(400);
    const tooFar = await request(app).post('/api/store/repairs').send(booking({ date: addDays(storeNow().date, 30), time: '12:00' }));
    expect(tooFar.status).toBe(400);
    const past = await request(app).post('/api/store/repairs').send(booking({ date: addDays(storeNow().date, -1), time: '12:00' }));
    expect(past.status).toBe(400);
  });

  it('requires a phone number and a description of the problem', async () => {
    const slot = await firstOpenSlot();
    const res = await request(app).post('/api/store/repairs')
      .send(booking(slot, { issue: '', customer: { name: 'A', email: 'a@b.com', phone: '' } }));
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['customer.phone', 'issue']);
  });

  it('does not book twice when the same form is submitted twice', async () => {
    const slot = await firstOpenSlot();
    const body = booking(slot);
    const first = await request(app).post('/api/store/repairs').send(body);
    const second = await request(app).post('/api/store/repairs').send(body);
    expect(second.body.bookingNumber).toBe(first.body.bookingNumber);
    expect(await RepairBooking.countDocuments()).toBe(1);
  });
});

describe('booking lookup and staff workflow', () => {
  it('finds a booking only with the matching email', async () => {
    const { body: made } = await request(app).post('/api/store/repairs').send(booking(await firstOpenSlot()));
    expect((await request(app).get(`/api/store/repairs/${made.bookingNumber}?email=riya@example.com`)).status).toBe(200);
    expect((await request(app).get(`/api/store/repairs/${made.bookingNumber}?email=other@example.com`)).status).toBe(404);
  });

  it('moves a repair from booked to collected, in order', async () => {
    const { agent } = await signedInAgent();
    const slot = await firstOpenSlot();
    await request(app).post('/api/store/repairs').send(booking(slot));
    const saved = await RepairBooking.findOne();

    expect((await request(app).get('/api/repairs')).status).toBe(401);
    const upcoming = await agent.get('/api/repairs?when=upcoming');
    expect(upcoming.body.total).toBe(1);

    expect((await agent.patch(`/api/repairs/${saved.id}/status`).send({ status: 'ready' })).status).toBe(400);
    for (const status of ['checked_in', 'in_repair', 'ready', 'collected']) {
      expect((await agent.patch(`/api/repairs/${saved.id}/status`).send({ status })).body.status).toBe(status);
    }
    const done = await RepairBooking.findById(saved.id);
    expect(done.statusHistory.map((h) => h.status)).toEqual(['booked', 'checked_in', 'in_repair', 'ready', 'collected']);
  });

  it('cancelling frees the time for someone else', async () => {
    const { agent } = await signedInAgent();
    const slot = await firstOpenSlot();
    await request(app).post('/api/store/repairs').send(booking(slot));
    await request(app).post('/api/store/repairs').send(booking(slot));
    expect((await request(app).post('/api/store/repairs').send(booking(slot))).status).toBe(409);

    const first = await RepairBooking.findOne();
    await agent.patch(`/api/repairs/${first.id}/status`).send({ status: 'cancelled' });
    expect((await request(app).post('/api/store/repairs').send(booking(slot))).status).toBe(201);
  });
});
