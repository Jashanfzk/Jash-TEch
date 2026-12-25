const Order = require('../models/order');
const Product = require('../models/product');
const AppError = require('../utils/AppError');
const { runAtomically } = require('../utils/atomic');
const payments = require('./payments');

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Allowed status changes. Anything else (e.g. completed -> paid) is rejected.
const TRANSITIONS = {
  paid: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

async function list({ page, limit, q, sort, status }) {
  const query: Record<string, any> = {};
  if (status) query.status = status;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    query.$or = [{ orderNumber: pattern }, { 'customer.name': pattern }, { 'customer.email': pattern }];
  }
  const direction = sort.startsWith('-') ? -1 : 1;
  const [data, total] = await Promise.all([
    Order.find(query)
      .sort({ [sort.replace(/^-/, '')]: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Order.countDocuments(query),
  ]);
  return { data, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

async function get(id) {
  const order = await Order.findById(id);
  if (!order) throw new AppError(404, 'Order not found', 'NOT_FOUND');
  return order;
}

async function updateStatus(id, status) {
  return runAtomically(async ({ session, onRollback }) => {
    const current = await Order.findById(id).session(session);
    if (!current) throw new AppError(404, 'Order not found', 'NOT_FOUND');
    if (!TRANSITIONS[current.status].includes(status)) {
      throw new AppError(400, `An order that is ${current.status} cannot be marked ${status}`, 'INVALID_STATUS_CHANGE');
    }

    // Only matches while the status is still what we just read, so a double-click can't
    // cancel (and restock and refund) the same order twice
    const update = { $set: { status }, $push: { statusHistory: { status, at: new Date() } } };
    if (status === 'cancelled') update.$set['payment.status'] = 'refunded';
    const order = await Order.findOneAndUpdate({ _id: id, status: current.status }, update, { new: true, session });
    if (!order) throw new AppError(409, 'This order was just updated by someone else. Refresh and try again.', 'CONFLICT');
    onRollback(() => Order.updateOne(
      { _id: id, status },
      { $set: { status: current.status, 'payment.status': current.payment.status }, $pop: { statusHistory: 1 } },
    ));

    // Cancelling puts the items back on the shelf and refunds the payment
    if (status === 'cancelled') {
      for (const item of order.items) {
        if (!item.product) continue;
        await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
        onRollback(() => Product.updateOne({ _id: item.product }, { $inc: { stock: -item.quantity } }));
      }
      await payments.refund({ reference: order.payment.reference, amount: order.total });
    }
    return order;
  });
}

module.exports = { list, get, updateStatus, TRANSITIONS };
