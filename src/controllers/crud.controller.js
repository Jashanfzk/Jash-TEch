// Controllers only translate HTTP <-> service calls. No database code lives here,
// and no try/catch is needed because Express 5 forwards async errors to the error handler.
function createCrudController(service) {
  return {
    async list(req, res) {
      res.json(await service.list(req.valid.query));
    },
    async get(req, res) {
      res.json(await service.get(req.valid.params.id));
    },
    async create(req, res) {
      res.status(201).json(await service.create(req.valid.body, req.user));
    },
    async update(req, res) {
      res.json(await service.update(req.valid.params.id, req.valid.body, req.user));
    },
    async remove(req, res) {
      await service.remove(req.valid.params.id, req.user);
      res.status(204).end();
    },
  };
}

module.exports = { createCrudController };
