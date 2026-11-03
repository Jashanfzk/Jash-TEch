// OpenAPI 3 description of the API, served as interactive docs at /api/docs

const error = (description) => ({ description, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } });
const json = (schema, description = 'OK') => ({ description, content: { 'application/json': { schema } } });
const body = (ref) => ({ required: true, content: { 'application/json': { schema: { $ref: ref } } } });
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'string', pattern: '^[a-f0-9]{24}$' } };

const listParams = (sortFields, extra = []) => [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 } },
  { name: 'q', in: 'query', description: 'Case-insensitive text search', schema: { type: 'string' } },
  { name: 'sort', in: 'query', schema: { type: 'string', enum: sortFields.flatMap((f) => [f, `-${f}`]), default: '-createdAt' } },
  ...extra,
];

function crudPaths(base, tag, schemaName, sortFields, filters) {
  const ref = `#/components/schemas/${schemaName}`;
  return {
    [base]: {
      get: {
        tags: [tag], summary: `List ${tag.toLowerCase()} (paginated)`, parameters: listParams(sortFields, filters),
        responses: {
          200: json({ allOf: [{ $ref: '#/components/schemas/Page' }, { properties: { data: { type: 'array', items: { $ref: ref } } } }] }),
          400: error('Invalid query'), 401: error('Not signed in'),
        },
      },
      post: {
        tags: [tag], summary: 'Create', requestBody: body(`${ref}Input`),
        responses: { 201: json({ $ref: ref }, 'Created'), 400: error('Validation failed'), 401: error('Not signed in') },
      },
    },
    [`${base}/{id}`]: {
      parameters: [idParam],
      get: { tags: [tag], summary: 'Get one', responses: { 200: json({ $ref: ref }), 404: error('Not found') } },
      put: {
        tags: [tag], summary: 'Update (partial)', requestBody: body(`${ref}Input`),
        responses: { 200: json({ $ref: ref }), 400: error('Validation failed'), 403: error('Not the owner'), 404: error('Not found') },
      },
      delete: { tags: [tag], summary: 'Delete', responses: { 204: { description: 'Deleted' }, 403: error('Not the owner'), 404: error('Not found') } },
    },
  };
}

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'JashTech Dashboard API',
    version: '3.0.0',
    description: 'Storefront + admin API. Public /store routes need no sign-in. Sign in via /auth/signin; the session is kept in httpOnly cookies, so "Try it out" works in this page after signing in.',
  },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: { cookieAuth: { type: 'apiKey', in: 'cookie', name: 'access_token' } },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              message: { type: 'string' },
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              details: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } },
            },
          },
        },
      },
      User: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' }, email: { type: 'string' }, role: { type: 'string', enum: ['user', 'admin'] } },
      },
      Page: {
        type: 'object',
        properties: { page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, totalPages: { type: 'integer' } },
      },
      ProductInput: {
        type: 'object', required: ['name', 'price'],
        properties: {
          name: { type: 'string', maxLength: 100 }, description: { type: 'string', maxLength: 1000 },
          price: { type: 'number', minimum: 0 }, category: { type: 'string', maxLength: 50 },
          stock: { type: 'integer', minimum: 0 }, lowStockThreshold: { type: 'integer', minimum: 0 }, imageUrl: { type: 'string', format: 'uri' },
        },
      },
      Product: {
        allOf: [{ $ref: '#/components/schemas/ProductInput' }, {
          type: 'object',
          properties: { _id: { type: 'string' }, createdBy: { type: 'object' }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } },
        }],
      },
      CartItems: {
        type: 'array', minItems: 1,
        items: { type: 'object', required: ['productId', 'quantity'], properties: { productId: { type: 'string' }, quantity: { type: 'integer', minimum: 1, maximum: 10 } } },
      },
      CheckoutInput: {
        type: 'object', required: ['items', 'customer', 'fulfillment', 'payment', 'idempotencyKey'],
        properties: {
          items: { $ref: '#/components/schemas/CartItems' },
          customer: { type: 'object', required: ['name', 'email'], properties: { name: { type: 'string' }, email: { type: 'string', format: 'email' }, phone: { type: 'string' } } },
          fulfillment: { type: 'object', required: ['method'], properties: { method: { type: 'string', enum: ['pickup', 'delivery'] }, address: { type: 'object', properties: { line1: { type: 'string' }, city: { type: 'string' }, postalCode: { type: 'string', example: 'M5V 2T6' } } } } },
          payment: { type: 'object', required: ['token', 'last4'], properties: { token: { type: 'string', example: 'tok_mock_success' }, brand: { type: 'string' }, last4: { type: 'string', example: '4242' } } },
          idempotencyKey: { type: 'string', description: 'Unique per checkout attempt; resending returns the same order' },
        },
      },
      Order: {
        type: 'object',
        properties: {
          orderNumber: { type: 'string' }, status: { type: 'string', enum: ['paid', 'ready', 'completed', 'cancelled'] },
          customer: { type: 'object' }, fulfillment: { type: 'object' }, items: { type: 'array', items: { type: 'object' } },
          subtotal: { type: 'integer', description: 'cents' }, shipping: { type: 'integer' }, tax: { type: 'integer' }, total: { type: 'integer' },
          payment: { type: 'object' }, statusHistory: { type: 'array', items: { type: 'object' } }, createdAt: { type: 'string', format: 'date-time' },
        },
      },
      ServiceInput: {
        type: 'object', required: ['title', 'price'],
        properties: {
          title: { type: 'string', maxLength: 100 }, details: { type: 'string', maxLength: 1000 },
          duration: { type: 'integer', minimum: 0, nullable: true, description: 'Minutes' },
          price: { type: 'number', minimum: 0 }, active: { type: 'boolean' },
        },
      },
      Service: {
        allOf: [{ $ref: '#/components/schemas/ServiceInput' }, {
          type: 'object',
          properties: { _id: { type: 'string' }, createdBy: { type: 'object' }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } },
        }],
      },
    },
  },
  security: [{ cookieAuth: [] }],
  paths: {
    '/health': { get: { tags: ['System'], summary: 'Health check', security: [], responses: { 200: json({ type: 'object' }), 503: json({ type: 'object' }, 'Database down') } } },
    '/auth/signup': {
      post: {
        tags: ['Auth'], summary: 'Create the first (admin) account. Closed once any account exists (403 SIGNUP_CLOSED).', security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'email', 'password'], properties: { name: { type: 'string' }, email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8 } } } } } },
        responses: { 201: json({ type: 'object', properties: { user: { $ref: '#/components/schemas/User' } } }, 'Created'), 400: error('Validation failed'), 409: error('Email taken'), 429: error('Too many attempts') },
      },
    },
    '/auth/signin': {
      post: {
        tags: ['Auth'], summary: 'Sign in', security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } } } } } },
        responses: { 200: json({ type: 'object', properties: { user: { $ref: '#/components/schemas/User' } } }), 401: error('Wrong email or password'), 429: error('Too many attempts') },
      },
    },
    '/auth/refresh': { post: { tags: ['Auth'], summary: 'Swap the refresh token cookie for a new session (rotation)', security: [], responses: { 200: json({ type: 'object', properties: { user: { $ref: '#/components/schemas/User' } } }), 401: error('Session expired') } } },
    '/auth/signout': { post: { tags: ['Auth'], summary: 'Revoke the refresh token and clear cookies', security: [], responses: { 200: json({ type: 'object' }) } } },
    '/auth/setup': { get: { tags: ['Auth'], summary: 'Whether the store still needs its first admin account', security: [], responses: { 200: json({ type: 'object', properties: { needsSetup: { type: 'boolean' } } }) } } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Current user', responses: { 200: json({ type: 'object', properties: { user: { $ref: '#/components/schemas/User' } } }), 401: error('Not signed in') } } },
    ...crudPaths('/products', 'Products', 'Product', ['createdAt', 'name', 'price', 'stock'], [
      { name: 'category', in: 'query', schema: { type: 'string' } },
      { name: 'stock', in: 'query', schema: { type: 'string', enum: ['in', 'low', 'out'] } },
    ]),
    ...crudPaths('/services', 'Services', 'Service', ['createdAt', 'title', 'price', 'duration'], [
      { name: 'active', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
    ]),
    // ---- Public storefront ----
    '/store/products': {
      get: {
        tags: ['Store'], summary: 'Browse products (public)', security: [],
        parameters: [...listParams(['createdAt', 'name', 'price']), { name: 'category', in: 'query', schema: { type: 'string' } }, { name: 'stock', in: 'query', schema: { type: 'string', enum: ['in', 'low', 'out'] } }],
        responses: { 200: json({ allOf: [{ $ref: '#/components/schemas/Page' }, { properties: { data: { type: 'array', items: { $ref: '#/components/schemas/Product' } } } }] }) },
      },
    },
    '/store/products/{id}': { get: { tags: ['Store'], summary: 'One product (public)', security: [], parameters: [idParam], responses: { 200: json({ $ref: '#/components/schemas/Product' }), 404: error('Not found') } } },
    '/store/categories': { get: { tags: ['Store'], summary: 'Categories with product counts', security: [], responses: { 200: json({ type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, count: { type: 'integer' } } } }) } } },
    '/store/services': { get: { tags: ['Store'], summary: 'Active repair services', security: [], responses: { 200: json({ type: 'array', items: { $ref: '#/components/schemas/Service' } }) } } },
    '/store/quote': {
      post: {
        tags: ['Store'], summary: 'Price a cart from the database (cents, with HST and delivery)', security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['items'], properties: { items: { $ref: '#/components/schemas/CartItems' }, fulfillmentMethod: { type: 'string', enum: ['pickup', 'delivery'] } } } } } },
        responses: { 200: json({ type: 'object', properties: { lines: { type: 'array', items: { type: 'object' } }, problems: { type: 'array', items: { type: 'object' } }, subtotal: { type: 'integer' }, shipping: { type: 'integer' }, tax: { type: 'integer' }, total: { type: 'integer' } } }) },
      },
    },
    '/store/checkout': {
      post: {
        tags: ['Store'], summary: 'Place an order with a demo payment token', security: [],
        description: 'Runs in a MongoDB transaction: reserve stock, charge, save the order. Test tokens: tok_mock_success, tok_mock_decline.',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CheckoutInput' } } } },
        responses: { 201: json({ $ref: '#/components/schemas/Order' }, 'Paid order'), 400: error('Validation failed'), 402: error('Card declined'), 409: error('Cart changed or sold out'), 429: error('Too many requests') },
      },
    },
    '/store/orders/{orderNumber}': {
      get: {
        tags: ['Store'], summary: 'Look up an order (guest)', security: [],
        parameters: [{ name: 'orderNumber', in: 'path', required: true, schema: { type: 'string', example: 'JT-20261030-123456' } }, { name: 'email', in: 'query', required: true, schema: { type: 'string', format: 'email' } }],
        responses: { 200: json({ $ref: '#/components/schemas/Order' }), 404: error('No order with that number and email') },
      },
    },
    // ---- Staff order management ----
    '/orders': {
      get: {
        tags: ['Orders'], summary: 'List orders', parameters: [...listParams(['createdAt', 'total']), { name: 'status', in: 'query', schema: { type: 'string', enum: ['paid', 'ready', 'completed', 'cancelled'] } }],
        responses: { 200: json({ allOf: [{ $ref: '#/components/schemas/Page' }, { properties: { data: { type: 'array', items: { $ref: '#/components/schemas/Order' } } } }] }), 401: error('Not signed in') },
      },
    },
    '/orders/{id}': { get: { tags: ['Orders'], summary: 'One order', parameters: [idParam], responses: { 200: json({ $ref: '#/components/schemas/Order' }), 404: error('Not found') } } },
    '/orders/{id}/status': {
      patch: {
        tags: ['Orders'], summary: 'paid → ready → completed; cancel (admin only) restocks and refunds', parameters: [idParam],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['ready', 'completed', 'cancelled'] } } } } } },
        responses: { 200: json({ $ref: '#/components/schemas/Order' }), 400: error('Invalid status change'), 403: error('Only admins can cancel') },
      },
    },
    '/stats': { get: { tags: ['Dashboard'], summary: 'Counts and averages for the Overview page', responses: { 200: json({ type: 'object' }), 401: error('Not signed in') } } },
    '/users': {
      get: { tags: ['Admin'], summary: 'List users (admin only)', responses: { 200: json({ type: 'array', items: { $ref: '#/components/schemas/User' } }), 403: error('Not an admin') } },
      post: {
        tags: ['Admin'], summary: 'Create a staff account (admin only)',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'email', 'password'], properties: { name: { type: 'string' }, email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8 }, role: { type: 'string', enum: ['user', 'admin'], default: 'user' } } } } } },
        responses: { 201: json({ $ref: '#/components/schemas/User' }, 'Created'), 403: error('Not an admin'), 409: error('Email taken') },
      },
    },
    '/users/{id}/role': {
      patch: {
        tags: ['Admin'], summary: "Change a user's role (admin only)", parameters: [idParam],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['role'], properties: { role: { type: 'string', enum: ['user', 'admin'] } } } } } },
        responses: { 200: json({ $ref: '#/components/schemas/User' }), 400: error('Cannot change own role'), 403: error('Not an admin'), 404: error('User not found') },
      },
    },
  },
};
