// Staff order management (mounted behind requireAuth)
const express = require('express');
const { z } = require('zod');
const orderService = require('../services/order.service');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const { idParams, listQuery } = require('../validators/common');
const { STATUSES } = require('../models/order');

const router = express.Router();

const listSchema = listQuery(['createdAt', 'total'], { status: z.enum(STATUSES).optional() });
const statusSchema = z.object({ status: z.enum(['ready', 'completed', 'cancelled']) });

router.get('/', validate({ query: listSchema }), async (req, res) => {
  res.json(await orderService.list(req.valid.query));
});

router.get('/:id', validate({ params: idParams }), async (req, res) => {
  res.json(await orderService.get(req.valid.params.id));
});

// Any staff member can move an order along; only admins can cancel (it refunds money)
router.patch('/:id/status', validate({ params: idParams, body: statusSchema }), (req, res, next) => {
  if (req.valid.body.status === 'cancelled') return requireRole('admin')(req, res, next);
  return next();
}, async (req, res) => {
  res.json(await orderService.updateStatus(req.valid.params.id, req.valid.body.status));
});

module.exports = router;
