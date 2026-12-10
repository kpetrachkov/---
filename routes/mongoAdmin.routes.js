const express = require('express');
const controller = require('../controllers/mongoAdmin.controller');
const requireMongoAuth = require('../middleware/mongoAuth');
const requireMongoAdmin = require('../middleware/requireMongoAdmin');

const router = express.Router();

router.use(requireMongoAuth, requireMongoAdmin);
router.get('/users', controller.getUsers);
router.patch('/users/:id/status', controller.setUserActive);
router.get('/puzzles', controller.getPuzzles);
router.patch('/puzzles/:id/review', controller.reviewPuzzle);

module.exports = router;
