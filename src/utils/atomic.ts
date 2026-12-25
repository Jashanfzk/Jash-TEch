const mongoose = require('mongoose');

// Transactions need a replica set (MongoDB Atlas, or Docker started with --replSet).
// A plain local MongoDB install is "standalone" and rejects them, so we check once.
let transactionsSupported;

async function supportsTransactions() {
  if (transactionsSupported === undefined) {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName) || hello.msg === 'isdbgrid';
  }
  return transactionsSupported;
}

// Runs several writes as one all-or-nothing unit.
//
// work({ session, onRollback }) does the writes, passing `session` to each one, and registers
// an undo step with onRollback() after each write that changes data.
// - With a replica set: a real transaction. If work throws, MongoDB rolls everything back
//   (the undo steps aren't needed and are skipped).
// - Standalone MongoDB: no transaction. If work throws, the undo steps run in reverse order,
//   so stock and time slots are given back. This is the "compensation" pattern.
async function runAtomically(work) {
  if (await supportsTransactions()) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await work({ session, onRollback: () => {} });
      });
      return result;
    } finally {
      await session.endSession();
    }
  }

  const undo = [];
  try {
    return await work({ session: null, onRollback: (step) => undo.push(step) });
  } catch (error) {
    for (const step of undo.reverse()) {
      // Keep undoing the rest even if one step fails; the original error is what matters
      await step().catch(() => {});
    }
    throw error;
  }
}

// For tests: forget the cached answer when switching databases
function resetTransactionSupportCache() {
  transactionsSupported = undefined;
}

module.exports = { runAtomically, supportsTransactions, resetTransactionSupportCache };
