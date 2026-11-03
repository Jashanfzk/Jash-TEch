// Loads and validates environment variables once, so the rest of the app can trust them.
require('dotenv').config({ quiet: true });
const { z } = require('zod');

const PLACEHOLDER_SECRET = 'replace-this-with-a-long-random-secret';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  AUTH_RATE_LIMIT: z.coerce.number().int().positive().default(20),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration (see .env.example):');
  for (const issue of parsed.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

const env = {
  ...parsed.data,
  // Secure cookies need HTTPS; default to on in production, overridable for local Docker over http
  COOKIE_SECURE: parsed.data.COOKIE_SECURE
    ? parsed.data.COOKIE_SECURE === 'true'
    : parsed.data.NODE_ENV === 'production',
};

if (env.JWT_SECRET === PLACEHOLDER_SECRET) {
  if (env.NODE_ENV === 'production') {
    console.error('JWT_SECRET is still the placeholder value. Set a unique secret before deploying.');
    process.exit(1);
  }
  console.warn('JWT_SECRET is using the development placeholder; set a unique secret before deployment.');
}

module.exports = env;
