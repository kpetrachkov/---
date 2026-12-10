const express = require('express');
const controller = require('../controllers/auth.controller');
const requireAuth = require('../middleware/auth');

const router = express.Router();

router.post('/auth/register', controller.register);
router.post('/auth/login', controller.login);
router.get('/profile', requireAuth, controller.profile);

module.exports = router;
