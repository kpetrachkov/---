const express = require('express');
const controller = require('../controllers/mongoAuth.controller');
const requireMongoAuth = require('../middleware/mongoAuth');

const router = express.Router();

router.post('/auth/register', controller.register);
router.post('/auth/login', controller.login);
router.get('/profile', requireMongoAuth, controller.profile);
router.patch('/profile', requireMongoAuth, controller.updateProfile);

module.exports = router;
