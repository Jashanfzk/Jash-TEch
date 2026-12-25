const { z } = require('zod');

const email = z.string().trim().toLowerCase().email('Enter a valid email address');

// Admin creating an account. New accounts are admins unless told otherwise;
// 'user' means the account exists but has no dashboard access.
const account = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const signin = z.object({
  email,
  password: z.string().min(1, 'Password is required').max(128),
});

const role = z.enum(['user', 'admin']);
const staff = account.extend({ role: role.default('admin') });

module.exports = { signin, staff, role };
