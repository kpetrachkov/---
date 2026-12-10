const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

mongoose.set('autoIndex', false);

const MongoPuzzle = require('../models/mongoPuzzle.model');
const MongoPuzzleProgress = require('../models/mongoPuzzleProgress.model');
const { getProgress, saveProgressDraft } = require('../controllers/mongoPuzzles.controller');

function makePuzzle(id, status = 'published') {
  return {
    _id: id,
    status,
    owner: new mongoose.Types.ObjectId(),
    gridSize: { rows: 3, cols: 3 },
    entries: [{
      _id: new mongoose.Types.ObjectId(),
      answer: 'КОТ',
      direction: 'across',
      startRow: 1,
      startCol: 0,
    }],
  };
}

function createResponse() {
  return {
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('progress draft stores only normalized letters in playable cells for the signed-in user', async (context) => {
  const puzzleId = new mongoose.Types.ObjectId().toString();
  const userId = new mongoose.Types.ObjectId().toString();
  const puzzle = makePuzzle(puzzleId);
  const originalPuzzleFindById = MongoPuzzle.findById;
  const originalProgressUpdate = MongoPuzzleProgress.findOneAndUpdate;
  MongoPuzzle.findById = async (id) => {
    assert.equal(id, puzzleId);
    return puzzle;
  };
  MongoPuzzleProgress.findOneAndUpdate = async (filter, update, options) => {
    assert.deepEqual(filter, { puzzleId, userId });
    assert.equal(options.upsert, true);
    return { draftCells: update.$set.draftCells };
  };
  context.after(() => {
    MongoPuzzle.findById = originalPuzzleFindById;
    MongoPuzzleProgress.findOneAndUpdate = originalProgressUpdate;
  });

  const response = createResponse();
  await saveProgressDraft({
    params: { id: puzzleId },
    user: { id: userId },
    body: { draftCells: [{ row: 1, col: 0, value: 'ё' }] },
  }, response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.draftCells, [{ row: 1, col: 0, value: 'Е' }]);
});

test('progress draft rejects cells outside the puzzle words', async (context) => {
  const puzzleId = new mongoose.Types.ObjectId().toString();
  const userId = new mongoose.Types.ObjectId().toString();
  const originalPuzzleFindById = MongoPuzzle.findById;
  const originalProgressUpdate = MongoPuzzleProgress.findOneAndUpdate;
  MongoPuzzle.findById = async () => makePuzzle(puzzleId);
  MongoPuzzleProgress.findOneAndUpdate = async () => {
    assert.fail('Invalid drafts must not be written');
  };
  context.after(() => {
    MongoPuzzle.findById = originalPuzzleFindById;
    MongoPuzzleProgress.findOneAndUpdate = originalProgressUpdate;
  });

  await assert.rejects(
    saveProgressDraft({
      params: { id: puzzleId },
      user: { id: userId },
      body: { draftCells: [{ row: 0, col: 0, value: 'A' }] },
    }, createResponse()),
    (error) => error.status === 400,
  );
});

test('progress response includes the user draft alongside solved answers', async (context) => {
  const puzzleId = new mongoose.Types.ObjectId().toString();
  const userId = new mongoose.Types.ObjectId().toString();
  const draftCells = [{ row: 1, col: 0, value: 'К' }];
  const puzzle = makePuzzle(puzzleId);
  const originalPuzzleFindById = MongoPuzzle.findById;
  const originalProgressFindOne = MongoPuzzleProgress.findOne;
  MongoPuzzle.findById = async () => puzzle;
  MongoPuzzleProgress.findOne = async () => ({
    solvedEntries: [],
    draftCells,
  });
  context.after(() => {
    MongoPuzzle.findById = originalPuzzleFindById;
    MongoPuzzleProgress.findOne = originalProgressFindOne;
  });

  const response = createResponse();
  await getProgress({
    params: { id: puzzleId },
    user: { id: userId },
  }, response);

  assert.deepEqual(response.body.draftCells, draftCells);
  assert.deepEqual(response.body.solvedEntryIds, []);
});
