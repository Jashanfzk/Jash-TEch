// Shop rules. All money is in cents.
module.exports = {
  CURRENCY: 'CAD',
  TAX_RATE: 0.13,
  TAX_LABEL: 'HST (13%)',
  DELIVERY_FEE: 999,
  MAX_QUANTITY_PER_ITEM: 10,

  // The shop's clock: repair times are store-local, whatever time zone the server runs in
  TIMEZONE: 'America/Toronto',
  // Opening hours by day of the week (0 = Sunday), 24-hour clock. Mirrored in client/src/store/storeInfo.js
  HOURS: {
    0: [12, 17],
    1: [10, 20],
    2: [10, 20],
    3: [10, 20],
    4: [10, 20],
    5: [10, 20],
    6: [10, 18],
  },

  // Repair appointments
  REPAIR_SLOT_MINUTES: 30, // appointments start every 30 minutes
  REPAIR_SLOT_CAPACITY: 2, // two technicians, so two bookings can start at the same time
  REPAIR_BOOKING_DAYS: 14, // how far ahead customers can book
  REPAIR_MIN_NOTICE_MINUTES: 60, // earliest booking is one hour from now
};
