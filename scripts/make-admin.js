// Usage: npm run make-admin -- someone@example.com
// Promotes an existing account to admin (useful for databases that already had users).
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/user');

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error('Usage: npm run make-admin -- <email>');
    process.exit(1);
  }

  await mongoose.connect(env.MONGO_URI);
  const user = await User.findOneAndUpdate({ email }, { role: 'admin' }, { new: true });
  console.log(user ? `${user.email} is now an admin.` : `No user found with email ${email}.`);
  await mongoose.disconnect();
  process.exit(user ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
