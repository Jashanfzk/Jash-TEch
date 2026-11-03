const express = require('express');
const { z } = require('zod');
const swaggerUi = require('swagger-ui-express');
const misc = require('../controllers/misc.controller');
const catalogService = require('../services/catalog.service');
const catalogSchemas = require('../validators/catalog.schemas');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const authSchemas = require('../validators/auth.schemas');
const { requireAuth, requireRole } = require('../middleware/auth');
const { notFound } = require('../middleware/error');
const { createCrudRouter } = require('./crud.routes');
const openapi = require('../docs/openapi');

const router = express.Router();

// Public routes
router.get('/health', misc.health);
router.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
router.get('/openapi.json', (req, res) => res.json(openapi));
router.use('/auth', require('./auth.routes'));
router.use('/store', require('./store.routes'));

// Signed-in users
router.use('/products', requireAuth, createCrudRouter(catalogService.products, catalogSchemas.products));
router.use('/services', requireAuth, createCrudRouter(catalogService.services, catalogSchemas.services));
router.get('/stats', requireAuth, misc.stats);
router.use('/orders', requireAuth, require('./order.routes'));
router.use('/repairs', requireAuth, require('./repair.routes'));

// Admin only
router.get('/users', requireAuth, requireRole('admin'), misc.listUsers);
router.post('/users', requireAuth, requireRole('admin'), validate({ body: authSchemas.staff }), misc.createStaff);
router.patch(
  '/users/:id/role',
  requireAuth,
  requireRole('admin'),
  validate({ params: idParams, body: z.object({ role: z.enum(['user', 'admin']) }) }),
  misc.setUserRole,
);

// Unknown /api routes get a JSON 404 instead of the React page
router.use(notFound);

module.exports = router;
