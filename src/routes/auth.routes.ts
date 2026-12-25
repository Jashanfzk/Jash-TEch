const express = require('express');
const controller = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { requireAdmin } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const schemas = require('../validators/auth.schemas');

const router = express.Router();

router.post('/signin', authLimiter, validate({ body: schemas.signin }), controller.signin);
router.post('/refresh', controller.refresh);
router.post('/signout', controller.signout);
router.get('/me', requireAdmin, controller.me);

module.exports = router;
