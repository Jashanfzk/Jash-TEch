const { z } = require('zod');

const idParams = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id'),
});

// Shared query params for list endpoints: ?page=1&limit=10&q=text&sort=-price
function listQuery(sortFields, filters = {}) {
  const sortOptions = sortFields.flatMap((field) => [field, `-${field}`]);
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    q: z.string().trim().max(100).optional(),
    sort: z.enum(sortOptions).default('-createdAt'),
    ...filters,
  });
}

// Query strings are always text, so turn "true"/"false" into a real boolean
const booleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true').optional();

module.exports = { idParams, listQuery, booleanQuery };
