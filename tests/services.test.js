const { useTestDatabase, signedInAgent } = require('./helpers/setup');

useTestDatabase();

describe('services API', () => {
  let agent;
  beforeEach(async () => {
    ({ agent } = await signedInAgent());
  });

  it('creates, lists and filters by active', async () => {
    await agent.post('/api/services').send({ title: 'Screen repair', duration: 60, price: 79 });
    await agent.post('/api/services').send({ title: 'Data recovery', price: 120, active: false });

    const all = await agent.get('/api/services');
    expect(all.body.total).toBe(2);

    const active = await agent.get('/api/services?active=true');
    expect(active.body.data.map((s) => s.title)).toEqual(['Screen repair']);
  });

  it('validates duration and lets null clear it', async () => {
    expect((await agent.post('/api/services').send({ title: 'Bad', price: 10, duration: -1 })).status).toBe(400);
    expect((await agent.post('/api/services').send({ title: 'Bad', price: 10, duration: 1.5 })).status).toBe(400);

    const { body: created } = await agent.post('/api/services').send({ title: 'Setup', price: 30, duration: 45 });
    const cleared = await agent.put(`/api/services/${created._id}`).send({ duration: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.duration).toBeNull();
  });

  it('sorts by price descending', async () => {
    await agent.post('/api/services').send({ title: 'A', price: 10 });
    await agent.post('/api/services').send({ title: 'B', price: 30 });
    await agent.post('/api/services').send({ title: 'C', price: 20 });
    const res = await agent.get('/api/services?sort=-price');
    expect(res.body.data.map((s) => s.title)).toEqual(['B', 'C', 'A']);
  });
});
