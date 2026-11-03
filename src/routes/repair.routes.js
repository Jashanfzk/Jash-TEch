// Staff repair bookings (mounted behind requireAuth)
const express = require('express');
const repairService = require('../services/repair.service');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const schemas = require('../validators/repair.schemas');

const router = express.Router();

router.get('/', validate({ query: schemas.list }), async (req, res) => {
  res.json(await repairService.list(req.valid.query));
});

router.patch('/:id/status', validate({ params: idParams, body: schemas.status }), async (req, res) => {
  res.json(await repairService.updateStatus(req.valid.params.id, req.valid.body.status));
});

module.exports = router;
