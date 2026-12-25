const express = require('express');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const { createCrudController } = require('../controllers/crud.controller');

// Builds the 5 standard REST routes for one resource
function createCrudRouter(service, schemas) {
  const controller = createCrudController(service);
  const router = express.Router();

  router.get('/', validate({ query: schemas.list }), controller.list);
  router.post('/', validate({ body: schemas.create }), controller.create);
  router.get('/:id', validate({ params: idParams }), controller.get);
  router.put('/:id', validate({ params: idParams, body: schemas.update }), controller.update);
  router.delete('/:id', validate({ params: idParams }), controller.remove);

  return router;
}

module.exports = { createCrudRouter };
