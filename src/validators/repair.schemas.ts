const { z } = require('zod');
const { listQuery } = require('./common');
const { STATUSES } = require('../models/repairBooking');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Choose a repair service');

module.exports = {
  slotsQuery: z.object({ serviceId: objectId }),

  booking: z.object({
    serviceId: objectId,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a day'),
    time: z.string().regex(/^\d{2}:\d{2}$/, 'Choose a time'),
    device: z.object({
      kind: z.enum(['phone', 'tablet', 'laptop', 'other'], { error: 'Choose a device type' }),
      model: z.string().trim().min(2, 'Tell us the make and model').max(80),
    }),
    issue: z.string().trim().min(5, 'Describe the problem in a few words').max(1000),
    customer: z.object({
      name: z.string().trim().min(1, 'Name is required').max(80),
      email: z.string().trim().toLowerCase().email('Enter a valid email address'),
      // A phone number is required so the technician can call about the repair
      phone: z.string().trim().regex(/^[\d\s()+-]{7,20}$/, 'Enter a valid phone number'),
    }),
    idempotencyKey: z.string().min(8).max(100),
  }),

  lookup: {
    params: z.object({ bookingNumber: z.string().trim().toUpperCase().max(30) }),
    query: z.object({ email: z.string().trim().toLowerCase().email('Enter the email used for the booking') }),
  },

  // Staff list: ?when=upcoming|today|all&status=&q=
  list: listQuery(['createdAt'], {
    status: z.enum(STATUSES).optional(),
    when: z.enum(['upcoming', 'today', 'all']).default('upcoming'),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
  status: z.object({ status: z.enum(['checked_in', 'in_repair', 'ready', 'collected', 'cancelled']) }),
};
