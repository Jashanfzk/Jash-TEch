const storeService = require('../services/store.service');

async function listProducts(req, res) {
  res.json(await storeService.listProducts(req.valid.query));
}

async function getProduct(req, res) {
  res.json(await storeService.getProduct(req.valid.params.id));
}

async function listCategories(req, res) {
  res.json(await storeService.listCategories());
}

async function listServices(req, res) {
  res.json(await storeService.listServices());
}

async function quote(req, res) {
  const { items, fulfillmentMethod } = req.valid.body;
  const { lines, ...rest } = await storeService.quote(items, fulfillmentMethod);
  res.json({ ...rest, lines: lines.map(({ product, ...line }) => ({ ...line, productId: product })) });
}

async function checkout(req, res) {
  const order = await storeService.checkout(req.valid.body);
  res.status(201).json(storeService.toPublicOrder(order));
}

async function getOrder(req, res) {
  const order = await storeService.findOrder(req.valid.params.orderNumber, req.valid.query.email);
  res.json(storeService.toPublicOrder(order));
}

module.exports = { listProducts, getProduct, listCategories, listServices, quote, checkout, getOrder };
