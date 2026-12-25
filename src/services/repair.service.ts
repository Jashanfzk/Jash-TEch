const crypto = require('crypto');
const Service = require('../models/service');
const RepairBooking = require('../models/repairBooking');
const SlotCounter = require('../models/slotCounter');
const AppError = require('../utils/AppError');
const { runAtomically } = require('../utils/atomic');
const { storeNow, addDays, weekday, toMinutes, toTime } = require('../utils/storeTime');
const {
  HOURS, REPAIR_SLOT_MINUTES, REPAIR_SLOT_CAPACITY, REPAIR_BOOKING_DAYS, REPAIR_MIN_NOTICE_MINUTES,
} = require('../config/store');

const DEFAULT_DURATION = 60;
const slotKey = (date, time) => `repair:${date}T${time}`;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function activeService(serviceId) {
  const service = await Service.findOne({ _id: serviceId, active: { $ne: false } }).lean();
  if (!service) throw new AppError(404, 'That repair service is not available', 'NOT_FOUND');
  return service;
}

// Every start time on a day where the whole appointment fits inside opening hours
function startTimes(date, duration) {
  const hours = HOURS[weekday(date)];
  if (!hours) return [];
  const [open, close] = hours.map((h) => h * 60);
  const times = [];
  for (let m = open; m + duration <= close; m += REPAIR_SLOT_MINUTES) times.push(toTime(m));
  return times;
}

// Too soon to book? (today, and less than an hour away)
const tooSoon = (date, time, now) => date === now.date && toMinutes(time) < now.minutes + REPAIR_MIN_NOTICE_MINUTES;

// The booking calendar for one service: the next 14 days, each with its start times and
// whether there's still a technician free
async function availability(serviceId) {
  const service = await activeService(serviceId);
  const duration = service.duration || DEFAULT_DURATION;
  const now = storeNow();
  const dates = Array.from({ length: REPAIR_BOOKING_DAYS }, (_, i) => addDays(now.date, i));

  const counters = await SlotCounter.find({
    key: { $gte: slotKey(dates[0], '00:00'), $lte: slotKey(dates.at(-1), '99:99') },
  }).lean();
  const booked = new Map(counters.map((c) => [c.key, c.count]));

  return {
    service: { _id: service._id, title: service.title, price: service.price, duration },
    days: dates.map((date) => {
      const slots = startTimes(date, duration).map((time) => ({
        time,
        available: !tooSoon(date, time, now) && (booked.get(slotKey(date, time)) ?? 0) < REPAIR_SLOT_CAPACITY,
      }));
      return { date, open: slots.length > 0, slots };
    }),
  };
}

const newBookingNumber = () => {
  const date = storeNow().date.replace(/-/g, '');
  return `RB-${date}-${crypto.randomInt(100000, 1000000)}`;
};

// Reserves a place in the time slot and saves the booking, in one transaction.
// If the slot is already at capacity, nothing is saved.
async function book({ serviceId, date, time, device, issue, customer, idempotencyKey }) {
  const existing = await RepairBooking.findOne({ idempotencyKey });
  if (existing) return existing;

  const service = await activeService(serviceId);
  const duration = service.duration || DEFAULT_DURATION;
  const now = storeNow();

  const inWindow = date >= now.date && date <= addDays(now.date, REPAIR_BOOKING_DAYS - 1);
  if (!inWindow || !startTimes(date, duration).includes(time)) {
    throw new AppError(400, 'Please choose one of the available appointment times', 'INVALID_SLOT');
  }
  if (tooSoon(date, time, now)) {
    throw new AppError(400, 'That time is too soon. Please choose a later time.', 'INVALID_SLOT');
  }

  return runAtomically(async ({ session, onRollback }) => {
    const key = slotKey(date, time);
    try {
      // Raise the count only while it is below capacity. When the slot is full the filter
      // doesn't match, the upsert tries to insert a second document with the same key,
      // and the unique index rejects it (error 11000).
      await SlotCounter.findOneAndUpdate(
        { key, count: { $lt: REPAIR_SLOT_CAPACITY } },
        { $inc: { count: 1 } },
        { upsert: true, session },
      );
    } catch (error) {
      if (error.code === 11000) throw new AppError(409, 'That time was just booked. Please choose another.', 'SLOT_FULL');
      throw error;
    }
    onRollback(() => SlotCounter.updateOne({ key, count: { $gt: 0 } }, { $inc: { count: -1 } }));

    const [booking] = await RepairBooking.create([{
      bookingNumber: newBookingNumber(),
      idempotencyKey,
      service: service._id,
      serviceSnapshot: { title: service.title, price: service.price, duration },
      slot: { date, time },
      device,
      issue,
      customer,
      status: 'booked',
      statusHistory: [{ status: 'booked', at: new Date() }],
    }], { session });
    return booking;
  });
}

async function findBooking(bookingNumber, email) {
  const booking = await RepairBooking.findOne({ bookingNumber, 'customer.email': email });
  if (!booking) throw new AppError(404, 'We could not find a booking with that number and email', 'NOT_FOUND');
  return booking;
}

function toPublicBooking(booking) {
  const { bookingNumber, serviceSnapshot, slot, device, issue, customer, status, statusHistory, createdAt } = booking.toObject();
  return { bookingNumber, service: serviceSnapshot, slot, device, issue, customer, status, statusHistory, createdAt };
}

// ---- Staff side ----

const TRANSITIONS = {
  booked: ['checked_in', 'cancelled'],
  checked_in: ['in_repair', 'cancelled'],
  in_repair: ['ready'],
  ready: ['collected'],
  collected: [],
  cancelled: [],
};

async function list({ page, limit, q, status, when }) {
  const query: Record<string, any> = {};
  const today = storeNow().date;
  if (status) query.status = status;
  if (when === 'today') query['slot.date'] = today;
  if (when === 'upcoming') {
    query['slot.date'] = { $gte: today };
    if (!status) query.status = { $nin: ['collected', 'cancelled'] };
  }
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    query.$or = [{ bookingNumber: pattern }, { 'customer.name': pattern }, { 'customer.email': pattern }, { 'device.model': pattern }];
  }
  // Upcoming work reads best soonest-first; history reads best newest-first
  const direction = when === 'all' ? -1 : 1;
  const [data, total] = await Promise.all([
    RepairBooking.find(query)
      .sort({ 'slot.date': direction, 'slot.time': direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RepairBooking.countDocuments(query),
  ]);
  return { data, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

async function updateStatus(id, status) {
  return runAtomically(async ({ session, onRollback }) => {
    const current = await RepairBooking.findById(id).session(session);
    if (!current) throw new AppError(404, 'Booking not found', 'NOT_FOUND');
    if (!TRANSITIONS[current.status].includes(status)) {
      throw new AppError(400, `A booking that is ${current.status.replace('_', ' ')} cannot be marked ${status.replace('_', ' ')}`, 'INVALID_STATUS_CHANGE');
    }

    // Only matches while the status is still what we just read, so if two staff click at once
    // only one change goes through (and a slot is never freed twice)
    const booking = await RepairBooking.findOneAndUpdate(
      { _id: id, status: current.status },
      { $set: { status }, $push: { statusHistory: { status, at: new Date() } } },
      { new: true, session },
    );
    if (!booking) throw new AppError(409, 'This booking was just updated by someone else. Refresh and try again.', 'CONFLICT');
    onRollback(() => RepairBooking.updateOne({ _id: id, status }, { $set: { status: current.status }, $pop: { statusHistory: 1 } }));

    // Cancelling gives the time slot back
    if (status === 'cancelled') {
      await SlotCounter.updateOne({ key: slotKey(booking.slot.date, booking.slot.time), count: { $gt: 0 } }, { $inc: { count: -1 } }, { session });
    }
    return booking;
  });
}

module.exports = { availability, book, findBooking, toPublicBooking, list, updateStatus, startTimes, TRANSITIONS };
