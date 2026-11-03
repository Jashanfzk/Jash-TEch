const { z } = require('zod');

const email = z.string().trim().toLowerCase().email('Enter a valid email address');

const signup = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const signin = z.object({
  email,
  password: z.string().min(1, 'Password is required').max(128),
});

// Admin creating a staff account
const staff = signup.extend({ role: z.enum(['user', 'admin']).default('user') });

module.exports = { signup, signin, staff };
