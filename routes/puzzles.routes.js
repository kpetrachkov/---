const express = require('express');
const controller = require('../controllers/puzzles.controller');
const validatePuzzle = require('../middleware/validatePuzzle');

const router = express.Router();

router.get('/', controller.getAll);
router.get('/:id', controller.getById);
router.post('/', validatePuzzle, controller.create);
router.put('/:id', validatePuzzle, controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
