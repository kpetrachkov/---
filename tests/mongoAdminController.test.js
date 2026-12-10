const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

mongoose.set('autoIndex', false);

const MongoPuzzle = require('../models/mongoPuzzle.model');
const MongoUser = require('../models/mongoUser.model');
const controller = require('../controllers/mongoAdmin.controller');

function responseRecorder() {
  return {
    statusCode: null,
    body: null,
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

function makePuzzle(id, status = 'pending') {
  return {
    _id: id,
    title: 'Пробный кроссворд',
    type: 'crossword',
    gridSize: { rows: 5, cols: 5 },
    owner: new mongoose.Types.ObjectId(),
    status,
    moderationNote: null,
    entries: [{
      _id: new mongoose.Types.ObjectId(),
      entryNumber: 1,
      clue: 'Подсказка',
      answer: 'КОТ',
      direction: 'across',
      startRow: 0,
      startCol: 0,
    }],
    async save() {},
    async populate() { return this; },
    toObject() {
      return {
        _id: this._id,
        title: this.title,
        type: this.type,
        gridSize: this.gridSize,
        owner: this.owner,
        status: this.status,
        moderationNote: this.moderationNote,
        entries: this.entries,
      };
    },
  };
}

test('admin approval publishes only a pending playable puzzle', async (context) => {
  const id = new mongoose.Types.ObjectId().toString();
  const puzzle = makePuzzle(id);
  const originalFindById = MongoPuzzle.findById;
  MongoPuzzle.findById = async () => puzzle;
  context.after(() => { MongoPuzzle.findById = originalFindById; });

  const res = responseRecorder();
  await controller.reviewPuzzle({ params: { id }, body: { decision: 'approve' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.puzzle.status, 'published');
});

test('admin puzzle list includes answers for moderation review', async (context) => {
  const puzzle = makePuzzle(new mongoose.Types.ObjectId().toString());
  const originalFind = MongoPuzzle.find;
  const originalCountDocuments = MongoPuzzle.countDocuments;
  MongoPuzzle.find = () => ({
    populate: () => ({
      sort: () => ({
        limit: async () => [puzzle],
      }),
    }),
  });
  MongoPuzzle.countDocuments = async () => 1;
  context.after(() => {
    MongoPuzzle.find = originalFind;
    MongoPuzzle.countDocuments = originalCountDocuments;
  });

  const res = responseRecorder();
  await controller.getPuzzles({ query: { status: 'all' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data[0].entries[0].clue, 'Подсказка');
  assert.equal(res.body.data[0].entries[0].answer, 'КОТ');
});

test('admin rejection requires and stores a reason', async (context) => {
  const id = new mongoose.Types.ObjectId().toString();
  const puzzle = makePuzzle(id);
  const originalFindById = MongoPuzzle.findById;
  MongoPuzzle.findById = async () => puzzle;
  context.after(() => { MongoPuzzle.findById = originalFindById; });

  await assert.rejects(
    controller.reviewPuzzle(
      { params: { id }, body: { decision: 'reject', note: '' } },
      responseRecorder(),
    ),
    (error) => error.status === 400,
  );

  const res = responseRecorder();
  await controller.reviewPuzzle(
    { params: { id }, body: { decision: 'reject', note: 'Исправьте подсказку' } },
    res,
  );
  assert.equal(res.body.puzzle.status, 'rejected');
  assert.equal(res.body.puzzle.moderationNote, 'Исправьте подсказку');
});

test('admin panel cannot deactivate administrator accounts', async (context) => {
  const id = new mongoose.Types.ObjectId().toString();
  const user = {
    _id: id,
    id,
    email: 'admin@example.com',
    displayName: 'Администратор',
    role: 'admin',
    isActive: true,
  };
  const originalFindById = MongoUser.findById;
  MongoUser.findById = async () => user;
  context.after(() => {
    MongoUser.findById = originalFindById;
  });

  await assert.rejects(
    controller.setUserActive({
      params: { id },
      body: { isActive: false },
      user: { id: 'another-admin-id' },
    }, responseRecorder()),
    (error) => error.status === 409,
  );
  assert.equal(user.isActive, true);
});
