const { z } = require('zod');
const { listQuery, booleanQuery } = require('./common');

const price = z.number({ error: 'Price must be a number' }).min(0, 'Price cannot be negative').max(1_000_000);
const wholeNumber = (label, max) => z.number({ error: `${label} must be a number` })
  .int(`${label} must be a whole number`).min(0, `${label} cannot be negative`).max(max);

// Only http(s) links or images hosted on this site (/products/...), so nothing like
// "javascript:" can be stored as an image
const imageUrl = z.union([
  z.literal(''),
  z.string().trim().max(500).regex(/^(https?:\/\/\S+|\/[\w\-./]+)$/i, 'Image URL must start with https:// or /'),
]);

// Unknown keys (e.g. _id, createdBy) are stripped, so clients can only set these fields
const productBody = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  description: z.string().trim().max(1000).optional(),
  price,
  category: z.string().trim().max(50).optional(),
  stock: wholeNumber('Stock', 100_000).optional(),
  lowStockThreshold: wholeNumber('Low stock threshold', 10_000).optional(),
  imageUrl: imageUrl.optional(),
});

const serviceBody = z.object({
  title: z.string().trim().min(1, 'Title is required').max(100),
  details: z.string().trim().max(1000).optional(),
  // null clears the duration on update
  duration: z.number().int('Duration must be whole minutes').min(0, 'Duration cannot be negative').max(1440).nullable().optional(),
  price,
  active: z.boolean().optional(),
});

// ?stock=in|low|out is computed from the stock count, not stored
const stockFilter = z.enum(['in', 'low', 'out']).optional();

module.exports = {
  products: {
    create: productBody,
    update: productBody.partial(),
    list: listQuery(['createdAt', 'name', 'price', 'stock'], { category: z.string().trim().max(50).optional(), stock: stockFilter }),
  },
  services: {
    create: serviceBody,
    update: serviceBody.partial(),
    list: listQuery(['createdAt', 'title', 'price', 'duration'], { active: booleanQuery }),
  },
  stockFilter,
};
