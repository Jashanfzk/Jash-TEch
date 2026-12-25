const crypto = require('crypto');
const Product = require('../models/product');
const Service = require('../models/service');
const Order = require('../models/order');
const AppError = require('../utils/AppError');
const payments = require('./payments');
const { stockFilter } = require('./catalog.service');
const { storeNow } = require('../utils/storeTime');
const { runAtomically } = require('../utils/atomic');
const { CURRENCY, TAX_RATE, TAX_LABEL, DELIVERY_FEE } = require('../config/store');

// Only these product fields are ever shown to customers
const PUBLIC_PRODUCT_FIELDS = 'name description price category stock lowStockThreshold imageUrl createdAt';
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const toCents = (dollars) => Math.round(dollars * 100);

async function listProducts({ page, limit, q, sort, category, stock }) {
  const query = stockFilter(stock);
  if (category) query.category = category;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    query.$or = [{ name: pattern }, { description: pattern }, { category: pattern }];
  }
  const direction = sort.startsWith('-') ? -1 : 1;
  const [data, total] = await Promise.all([
    Product.find(query)
      .sort({ [sort.replace(/^-/, '')]: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(PUBLIC_PRODUCT_FIELDS)
      .lean(),
    Product.countDocuments(query),
  ]);
  return { data, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

async function getProduct(id) {
  const product = await Product.findById(id).select(PUBLIC_PRODUCT_FIELDS).lean();
  if (!product) throw new AppError(404, 'Product not found', 'NOT_FOUND');
  return product;
}

async function listCategories() {
  return Product.aggregate([
    { $match: { category: { $nin: [null, ''] } } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $project: { _id: 0, name: '$_id', count: 1 } },
  ]);
}

async function listServices() {
  return Service.find({ active: { $ne: false } }).sort({ price: 1 }).select('title details duration price').lean();
}

function totals(subtotal, fulfillmentMethod) {
  const shipping = fulfillmentMethod === 'delivery' ? DELIVERY_FEE : 0;
  const tax = Math.round((subtotal + shipping) * TAX_RATE);
  return { subtotal, shipping, tax, total: subtotal + shipping + tax, currency: CURRENCY, taxLabel: TAX_LABEL };
}

// Prices a cart using the database, never prices sent by the browser.
// Returns the priced lines plus any problems (deleted products, not enough stock).
async function quote(items, fulfillmentMethod = 'pickup') {
  const quantities = new Map();
  for (const { productId, quantity } of items) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }

  const products: any[] = await Product.find({ _id: { $in: [...quantities.keys()] } }).lean();
  const byId = new Map(products.map((p) => [p._id.toString(), p]));

  const lines = [];
  const problems = [];
  for (const [productId, quantity] of quantities) {
    const product = byId.get(productId);
    if (!product) {
      problems.push({ productId, message: 'This product is no longer available' });
      continue;
    }
    const available = Math.max(product.stock ?? 0, 0);
    if (available < quantity) {
      problems.push({ productId, message: available ? `Only ${available} left in stock` : 'Sold out', available });
    }
    const unitPrice = toCents(product.price);
    lines.push({
      product: product._id,
      name: product.name,
      imageUrl: product.imageUrl,
      unitPrice,
      quantity,
      lineTotal: unitPrice * quantity,
      available,
    });
  }

  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  return { lines, problems, ...totals(subtotal, fulfillmentMethod) };
}

const newOrderNumber = () => {
  const date = storeNow().date.replace(/-/g, '');
  return `JT-${date}-${crypto.randomInt(100000, 1000000)}`;
};

// Checkout is all-or-nothing: take the stock, charge the card, save the order. If any step
// fails (sold out, card declined) everything is rolled back (a transaction, or undo steps on a
// standalone MongoDB), so stock is never lost and no unpaid order is saved.
async function checkout({ items, customer, fulfillment, payment, idempotencyKey }) {
  const existing = await Order.findOne({ idempotencyKey });
  if (existing) return existing;

  const priced = await quote(items, fulfillment.method);
  if (priced.problems.length) {
    throw new AppError(409, 'Some items in your cart are no longer available', 'CART_CHANGED',
      priced.problems.map((p) => ({ field: p.productId, message: p.message })));
  }

  return runAtomically(async ({ session, onRollback }) => {
    for (const line of priced.lines) {
      // Only succeeds if enough stock is still there, so two shoppers can't buy the last item
      const result = await Product.updateOne(
        { _id: line.product, stock: { $gte: line.quantity } },
        { $inc: { stock: -line.quantity } },
        { session },
      );
      if (result.modifiedCount !== 1) throw new AppError(409, `${line.name} just sold out`, 'OUT_OF_STOCK');
      onRollback(() => Product.updateOne({ _id: line.product }, { $inc: { stock: line.quantity } }));
    }

    const charge = await payments.charge({ amount: priced.total, currency: CURRENCY, token: payment.token, idempotencyKey });
    onRollback(() => payments.refund({ reference: charge.reference, amount: priced.total }));

    const now = new Date();
    const [order] = await Order.create([{
        orderNumber: newOrderNumber(),
        idempotencyKey,
        customer,
        fulfillment,
        items: priced.lines.map(({ available: _available, ...line }) => line),
        subtotal: priced.subtotal,
        shipping: priced.shipping,
        tax: priced.tax,
        total: priced.total,
        currency: CURRENCY,
        payment: { provider: payments.name, reference: charge.reference, brand: payment.brand, last4: payment.last4, paidAt: now },
        status: 'paid',
        statusHistory: [{ status: 'paid', at: now }],
    }], { session });
    return order;
  });
}

// Guests look up an order with its number + email; a wrong email looks the same as a
// missing order, so order numbers can't be used to discover other people's orders
async function findOrder(orderNumber, email) {
  const order = await Order.findOne({ orderNumber, 'customer.email': email });
  if (!order) throw new AppError(404, 'We could not find an order with that number and email', 'NOT_FOUND');
  return order;
}

// The order fields a customer is allowed to see
function toPublicOrder(order) {
  const { orderNumber, customer, fulfillment, items, subtotal, shipping, tax, total, currency, status, statusHistory, createdAt } = order.toObject();
  return {
    orderNumber,
    customer,
    fulfillment,
    items: items.map(({ product, ...item }) => ({ ...item, productId: product })),
    subtotal,
    shipping,
    tax,
    total,
    currency,
    taxLabel: TAX_LABEL,
    status,
    statusHistory,
    payment: { brand: order.payment.brand, last4: order.payment.last4, status: order.payment.status, demo: order.payment.provider === 'mock' },
    createdAt,
  };
}

module.exports = { listProducts, getProduct, listCategories, listServices, quote, checkout, findOrder, toPublicOrder };
