// Public storefront API: no sign-in needed
const express = require('express');
const controller = require('../controllers/store.controller');
const validate = require('../middleware/validate');
const { checkoutLimiter } = require('../middleware/rateLimit');
const { idParams } = require('../validators/common');
const schemas = require('../validators/store.schemas');
const repairSchemas = require('../validators/repair.schemas');
const repairService = require('../services/repair.service');

const router = express.Router();

router.get('/products', validate({ query: schemas.productList }), controller.listProducts);
router.get('/products/:id', validate({ params: idParams }), controller.getProduct);
router.get('/categories', controller.listCategories);
router.get('/services', controller.listServices);
router.post('/quote', validate({ body: schemas.quote }), controller.quote);
router.post('/checkout', checkoutLimiter, validate({ body: schemas.checkout }), controller.checkout);
router.get('/orders/:orderNumber', checkoutLimiter, validate(schemas.orderLookup), controller.getOrder);

// Repair appointments: see free times, book one, look one up
router.get('/repairs/slots', validate({ query: repairSchemas.slotsQuery }), async (req, res) => {
  res.json(await repairService.availability(req.valid.query.serviceId));
});
router.post('/repairs', checkoutLimiter, validate({ body: repairSchemas.booking }), async (req, res) => {
  res.status(201).json(repairService.toPublicBooking(await repairService.book(req.valid.body)));
});
router.get('/repairs/:bookingNumber', checkoutLimiter, validate(repairSchemas.lookup), async (req, res) => {
  const booking = await repairService.findBooking(req.valid.params.bookingNumber, req.valid.query.email);
  res.json(repairService.toPublicBooking(booking));
});

module.exports = router;
