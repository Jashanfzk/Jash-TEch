const mongoose = require('mongoose');

// How many bookings each appointment time already has, e.g. { key: 'repair:2026-10-31T14:30', count: 1 }.
// A booking only succeeds if it can raise the count while it is still below capacity,
// the same "check and change in one step" trick checkout uses for stock.
const slotCounterSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0, min: 0 },
});

module.exports = mongoose.model('SlotCounter', slotCounterSchema);
