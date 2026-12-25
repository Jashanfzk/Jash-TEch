// Creates an admin account, or gives an existing account admin access.
// This is the only way to make the first admin: the dashboard has no public sign-up.
//
//   npm run create-admin -- you@example.com "Your Name"
//
// The password is asked for without echoing it. For scripts/CI, set ADMIN_PASSWORD
// instead (never pass it as an argument, it would end up in your shell history).
const readline = require('readline');
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/user');
const { createUser } = require('../src/services/auth.service');
const { staff } = require('../src/validators/auth.schemas');

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (text) => { if (!muted) process.stdout.write(text); };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    muted = true;
  });
}

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const name = process.argv[3]?.trim();
  if (!email) {
    console.error('Usage: npm run create-admin -- <email> ["Full Name"]');
    process.exit(1);
  }

  await mongoose.connect(env.MONGO_URI);

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = 'admin';
    await existing.save();
    console.log(`${email} already had an account; it now has admin access.`);
  } else {
    if (!name) throw new Error('A name is needed for a new account: npm run create-admin -- <email> "Full Name"');
    const password = process.env.ADMIN_PASSWORD || await askHidden('Password (min 8 characters): ');
    const data = staff.parse({ name, email, password, role: 'admin' });
    await createUser(data);
    console.log(`Admin account created for ${email}. Sign in at /admin.`);
  }

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error.issues ? error.issues.map((i) => i.message).join('\n') : error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
