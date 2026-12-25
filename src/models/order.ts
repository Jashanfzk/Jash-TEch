const mongoose = require('mongoose');

const STATUSES = ['paid', 'ready', 'completed', 'cancelled'];

// Items are a snapshot: name and price are copied at purchase time, so editing or
// deleting a product later never changes what an old order says.
// All money fields are integer cents (8999 = $89.99) to avoid floating-point rounding errors.
const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  name: { type: String, required: true },
  imageUrl: String,
  unitPrice: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
  lineTotal: { type: Number, required: true },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  // Sent by the browser once per checkout, so a double-click can't create two orders
  idempotencyKey: { type: String, unique: true, sparse: true },
  customer: {
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, index: true },
    phone: String,
  },
  fulfillment: {
    method: { type: String, enum: ['pickup', 'delivery'], required: true },
    address: { line1: String, city: String, postalCode: String },
  },
  items: { type: [orderItemSchema], validate: (items) => items.length > 0 },
  subtotal: { type: Number, required: true },
  shipping: { type: Number, required: true },
  tax: { type: Number, required: true },
  total: { type: Number, required: true },
  currency: { type: String, default: 'CAD' },
  payment: {
    provider: { type: String, required: true },
    reference: { type: String, required: true },
    status: { type: String, enum: ['paid', 'refunded'], default: 'paid' },
    brand: String,
    last4: String,
    paidAt: Date,
  },
  status: { type: String, enum: STATUSES, default: 'paid', index: true },
  statusHistory: [{ status: { type: String, enum: STATUSES }, at: { type: Date, default: Date.now }, _id: false }],
}, { timestamps: true });

orderSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
module.exports.STATUSES = STATUSES;
