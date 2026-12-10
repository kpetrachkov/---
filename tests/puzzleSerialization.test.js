const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

mongoose.set('autoIndex', false);

const MongoPuzzle = require('../models/mongoPuzzle.model');
const MongoPuzzleProgress = require('../models/mongoPuzzleProgress.model');
const { getAll, getById, serializePuzzle } = require('../controllers/mongoPuzzles.controller');

function makePuzzle() {
  const data = {
    _id: 'puzzle-id',
    title: 'Пробный кроссворд',
    owner: 'owner-id',
    entries: [{
      _id: 'entry-id',
      entryNumber: 1,
      clue: 'Домашнее животное',
      answer: 'КОТ',
      direction: 'across',
      startRow: 0,
      startCol: 0,
    }],
  };
  return { toObject: () => structuredClone(data) };
}

test('public puzzle response exposes clue and word length but not the answer', () => {
  const result = serializePuzzle(makePuzzle());
  assert.equal(result.entries[0].clue, 'Домашнее животное');
  assert.equal(result.entries[0].length, 3);
  assert.equal(Object.hasOwn(result.entries[0], 'answer'), false);
  assert.equal(Object.hasOwn(result, 'owner'), false);
});

test('authenticated puzzle list includes own progress summary without exposing answers', async (context) => {
  const userId = new mongoose.Types.ObjectId().toString();
  const puzzleId = new mongoose.Types.ObjectId().toString();
  const firstEntryId = new mongoose.Types.ObjectId().toString();
  const puzzleData = {
    _id: puzzleId,
    title: 'Пробный кроссворд',
    owner: userId,
    entries: [
      {
        _id: firstEntryId,
        entryNumber: 1,
        clue: 'Домашнее животное',
        answer: 'КОТ',
        direction: 'across',
        startRow: 0,
        startCol: 0,
      },
      {
        _id: new mongoose.Types.ObjectId().toString(),
        entryNumber: 2,
        clue: 'Обитатель леса',
        answer: 'ЛИСА',
        direction: 'down',
        startRow: 0,
        startCol: 2,
      },
    ],
  };
  const puzzle = {
    _id: puzzleId,
    owner: userId,
    toObject: () => structuredClone(puzzleData),
  };
  const originalPuzzleFind = MongoPuzzle.find;
  const originalCountDocuments = MongoPuzzle.countDocuments;
  const originalProgressFind = MongoPuzzleProgress.find;
  let solvedEntries = [{ entryId: firstEntryId }];
  MongoPuzzle.find = () => ({
    populate: () => ({ sort: async () => [puzzle] }),
  });
  MongoPuzzle.countDocuments = async () => 1;
  MongoPuzzleProgress.find = (filter) => {
    assert.equal(filter.userId, userId);
    assert.deepEqual(filter.puzzleId.$in, [puzzleId]);
    return {
      select: (fields) => {
        assert.equal(fields, 'puzzleId solvedEntries.entryId');
        return {
          lean: async () => [{
            puzzleId,
            solvedEntries,
          }],
        };
      },
    };
  };
  context.after(() => {
    MongoPuzzle.find = originalPuzzleFind;
    MongoPuzzle.countDocuments = originalCountDocuments;
    MongoPuzzleProgress.find = originalProgressFind;
  });

  const res = {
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
  await getAll({ query: {}, user: { id: userId } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.data[0].progress, {
    solvedCount: 1,
    totalCount: 2,
    completed: false,
  });
  assert.equal(Object.hasOwn(res.body.data[0].entries[0], 'answer'), false);

  solvedEntries = puzzleData.entries.map((entry) => ({ entryId: entry._id }));
  const completedResponse = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  await getAll({ query: {}, user: { id: userId } }, completedResponse);
  assert.deepEqual(completedResponse.body.data[0].progress, {
    solvedCount: 2,
    totalCount: 2,
    completed: true,
  });
});

test('creator response includes the solution and ownership flag', () => {
  const result = serializePuzzle(makePuzzle(), true, true);
  assert.equal(result.entries[0].answer, 'КОТ');
  assert.equal(result.isMine, true);
});

test('public puzzle author never exposes a legacy email and uses populated display name', () => {
  const legacy = makePuzzle();
  const legacyData = legacy.toObject();
  legacyData.author = 'old-owner@example.com';
  assert.equal(serializePuzzle({ toObject: () => legacyData }).author, 'Пользователь');

  const named = makePuzzle();
  const namedData = named.toObject();
  namedData.owner = { _id: 'owner-id', displayName: 'Сканвордист' };
  namedData.author = 'old-owner@example.com';
  assert.equal(serializePuzzle({ toObject: () => namedData }).author, 'Сканвордист');
});

test('puzzle detail only reveals answers in explicit owner edit mode', async (context) => {
  const ownerId = new mongoose.Types.ObjectId().toString();
  const puzzleId = new mongoose.Types.ObjectId().toString();
  const originalFindById = MongoPuzzle.findById;
  const puzzle = {
    _id: puzzleId,
    owner: ownerId,
    status: 'draft',
    entries: [{
      _id: 'entry-id',
      entryNumber: 1,
      clue: 'Домашнее животное',
      answer: 'КОТ',
      direction: 'across',
      startRow: 0,
      startCol: 0,
    }],
    toObject() {
      return {
        _id: this._id,
        owner: this.owner,
        status: this.status,
        entries: this.entries,
      };
    },
  };
  MongoPuzzle.findById = () => ({
    populate: async () => puzzle,
  });
  context.after(() => { MongoPuzzle.findById = originalFindById; });

  const response = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await getById({
    params: { id: puzzleId },
    query: {},
    user: { id: ownerId, email: 'owner@example.com' },
  }, response);
  assert.equal(Object.hasOwn(response.body.entries[0], 'answer'), false);

  const editResponse = {
    status: response.status,
    json: response.json,
  };
  await getById({
    params: { id: puzzleId },
    query: { mode: 'edit' },
    user: { id: ownerId, email: 'owner@example.com' },
  }, editResponse);
  assert.equal(editResponse.body.entries[0].answer, 'КОТ');

  await assert.rejects(
    getById({
      params: { id: puzzleId },
      query: { mode: 'edit' },
      user: { id: new mongoose.Types.ObjectId().toString(), email: 'other@example.com' },
    }, response),
    (error) => error.status === 404,
  );
});
