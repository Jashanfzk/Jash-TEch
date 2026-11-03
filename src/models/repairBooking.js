const mongoose = require('mongoose');

const STATUSES = ['booked', 'checked_in', 'in_repair', 'ready', 'collected', 'cancelled'];

const repairBookingSchema = new mongoose.Schema({
  bookingNumber: { type: String, required: true, unique: true },
  // Sent by the browser once per booking form, so a double-click can't book twice
  idempotencyKey: { type: String, unique: true, sparse: true },
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service' },
  // Snapshot of the service at booking time, so later price edits don't change this booking
  serviceSnapshot: {
    title: { type: String, required: true },
    price: { type: Number, required: true },
    duration: { type: Number, required: true },
  },
  // Shop-local date and start time, e.g. { date: '2026-10-31', time: '14:30' }
  slot: {
    date: { type: String, required: true },
    time: { type: String, required: true },
  },
  // "kind", not "type": Mongoose would read a nested `type` key as a type declaration
  device: {
    kind: { type: String, enum: ['phone', 'tablet', 'laptop', 'other'], required: true },
    model: { type: String, required: true },
  },
  issue: { type: String, required: true },
  customer: {
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, index: true },
    phone: { type: String, required: true },
  },
  status: { type: String, enum: STATUSES, default: 'booked', index: true },
  statusHistory: [{ status: { type: String, enum: STATUSES }, at: { type: Date, default: Date.now }, _id: false }],
}, { timestamps: true });

repairBookingSchema.index({ 'slot.date': 1, 'slot.time': 1 });

module.exports = mongoose.model('RepairBooking', repairBookingSchema);
module.exports.STATUSES = STATUSES;
