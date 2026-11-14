// Each test file gets its own throwaway in-memory MongoDB, so tests never touch real data.
// By default it's a single-node replica set (like Atlas), so checkout uses real transactions.
// useTestDatabase({ standalone: true }) tests a plain local MongoDB, where the undo steps are used.
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryReplSet, MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../../src/app');
const authService = require('../../src/services/auth.service');
const User = require('../../src/models/user');
const { resetTransactionSupportCache } = require('../../src/utils/atomic');

const app = createApp();
let mongo;

function useTestDatabase({ standalone = false } = {}) {
  beforeAll(async () => {
    mongo = standalone ? await MongoMemoryServer.create() : await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(mongo.getUri());
    resetTransactionSupportCache();
  });

  afterEach(async () => {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
}

// A supertest agent keeps cookies between requests, like a browser.
// There is no public sign-up, so the account is created directly (as `npm run
// create-admin` or an admin would) and then signs in through the API.
async function signedInAgent({ name = 'Test User', email = 'user@test.com', password = 'password123' } = {}) {
  const agent = request.agent(app);
  await authService.createUser({ name, email, password, role: 'admin' });
  const res = await agent.post('/api/auth/signin').send({ email, password });
  if (!res.ok) throw new Error(`Sign in failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.user };
}

// An agent whose admin access was removed after signing in (its cookies are still set)
async function lockedOutAgent(options) {
  const signedIn = await signedInAgent(options);
  await User.updateOne({ _id: signedIn.user.id }, { role: 'user' });
  return signedIn;
}

module.exports = { app, request, useTestDatabase, signedInAgent, lockedOutAgent };
