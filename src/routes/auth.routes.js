const express = require('express');
const controller = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const schemas = require('../validators/auth.schemas');

const router = express.Router();

router.post('/signup', authLimiter, validate({ body: schemas.signup }), controller.signup);
router.post('/signin', authLimiter, validate({ body: schemas.signin }), controller.signin);
router.post('/refresh', controller.refresh);
router.post('/signout', controller.signout);
router.get('/me', requireAuth, controller.me);
router.get('/setup', controller.setup);

module.exports = router;
