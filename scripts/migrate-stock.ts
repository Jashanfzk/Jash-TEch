// One-time upgrade for databases created before stock quantities existed.
// Usage: npm run migrate
// Products that were "in stock" get 10 units, "out of stock" get 0. Safe to run twice.
const mongoose = require('mongoose');
const env = require('../src/config/env');

async function main() {
  await mongoose.connect(env.MONGO_URI);
  const products = mongoose.connection.collection('products');
  const legacy = { stock: { $exists: false } };

  const inStock = await products.updateMany({ ...legacy, inStock: { $ne: false } }, { $set: { stock: 10, lowStockThreshold: 5 }, $unset: { inStock: '' } });
  const outOfStock = await products.updateMany({ ...legacy, inStock: false }, { $set: { stock: 0, lowStockThreshold: 5 }, $unset: { inStock: '' } });

  console.log(`Migrated ${inStock.modifiedCount} in-stock and ${outOfStock.modifiedCount} out-of-stock products.`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
