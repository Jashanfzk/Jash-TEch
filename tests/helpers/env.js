// Runs before every test file (jest "setupFiles"), before the app reads its config
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-long-enough';
process.env.MONGO_URI = 'mongodb://set-by-tests';
process.env.AUTH_RATE_LIMIT = '1000';
