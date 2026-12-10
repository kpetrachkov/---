const express = require('express');
const controller = require('../controllers/mongoPuzzles.controller');
const validatePuzzle = require('../middleware/validateMongoPuzzle');
const requireMongoAuth = require('../middleware/mongoAuth');
const { optionalMongoAuth } = require('../middleware/mongoAuth');

const router = express.Router();

router.get('/generator/topics', controller.getGeneratorTopics);
router.post('/generator/entries', requireMongoAuth, controller.generateTopicEntries);
router.get('/', optionalMongoAuth, controller.getAll);
router.get('/:id', optionalMongoAuth, controller.getById);
router.post('/generate', requireMongoAuth, controller.generate);
router.post('/', requireMongoAuth, validatePuzzle, controller.create);
router.put('/:id/regenerate', requireMongoAuth, controller.regenerate);
router.put('/:id', requireMongoAuth, validatePuzzle, controller.update);
router.delete('/:id', requireMongoAuth, controller.remove);
router.post('/:id/entries', requireMongoAuth, controller.addEntry);
router.put('/:id/entries/:entryId', requireMongoAuth, controller.updateEntry);
router.get('/:id/progress', requireMongoAuth, controller.getProgress);
router.put('/:id/progress', requireMongoAuth, controller.saveProgressDraft);
router.post('/:id/answers', requireMongoAuth, controller.submitAnswer);

module.exports = router;
