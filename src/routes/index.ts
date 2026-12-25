const { z } = require('zod');
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const misc = require('../controllers/misc.controller');
const catalogService = require('../services/catalog.service');
const catalogSchemas = require('../validators/catalog.schemas');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const authSchemas = require('../validators/auth.schemas');
const { requireAdmin } = require('../middleware/auth');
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

// Dashboard API: admins only. Every request re-checks the role in the database.
router.use('/products', requireAdmin, createCrudRouter(catalogService.products, catalogSchemas.products));
router.use('/services', requireAdmin, createCrudRouter(catalogService.services, catalogSchemas.services));
router.get('/stats', requireAdmin, misc.stats);
router.use('/orders', requireAdmin, require('./order.routes'));
router.use('/repairs', requireAdmin, require('./repair.routes'));
router.get('/users', requireAdmin, misc.listUsers);
router.post('/users', requireAdmin, validate({ body: authSchemas.staff }), misc.createStaff);
router.patch(
  '/users/:id/role',
  requireAdmin,
  validate({ params: idParams, body: z.object({ role: authSchemas.role }) }),
  misc.setUserRole,
);

// Unknown /api routes get a JSON 404 instead of the React page
router.use(notFound);

module.exports = router;
