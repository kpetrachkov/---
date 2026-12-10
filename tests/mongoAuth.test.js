const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { createRequireMongoAuth } = require('../middleware/mongoAuth');
const MongoUser = require('../models/mongoUser.model');
const MongoPuzzle = require('../models/mongoPuzzle.model');
const MongoPuzzleProgress = require('../models/mongoPuzzleProgress.model');
const authController = require('../controllers/mongoAuth.controller');

const secret = 'test-secret-that-is-long-enough-for-jwt-validation';
process.env.JWT_SECRET = secret;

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

test('Mongo authentication rejects requests without a bearer token', async () => {
  const req = { get: () => undefined };
  const res = responseRecorder();
  let continued = false;
  await createRequireMongoAuth({})(req, res, () => { continued = true; });
  assert.equal(continued, false);
  assert.equal(res.statusCode, 401);
});

test('Mongo login issues a token accepted by Mongo authentication', async (context) => {
  const id = new mongoose.Types.ObjectId().toString();
  const user = {
    id,
    email: 'student@example.com',
    passwordHash: 'stored-hash',
    displayName: 'Кроссвордист',
    role: 'user',
    isActive: true,
  };
  const originalFindOne = MongoUser.findOne;
  const originalCompare = bcrypt.compare;
  MongoUser.findOne = (filter) => {
    assert.deepEqual(filter, { email: user.email });
    return {
      select: async (fields) => {
        assert.match(fields, /\bemail\b/);
        return user;
      },
    };
  };
  bcrypt.compare = async () => true;
  context.after(() => {
    MongoUser.findOne = originalFindOne;
    bcrypt.compare = originalCompare;
  });

  const loginResponse = responseRecorder();
  await authController.login({
    body: { email: user.email, password: 'valid-password' },
  }, loginResponse);
  assert.equal(loginResponse.statusCode, 200);

  const authResponse = responseRecorder();
  let continued = false;
  const requireMongoAuth = createRequireMongoAuth({
    findById: (userId) => ({
      select: async () => {
        assert.equal(userId, id);
        return user;
      },
    }),
  });
  await requireMongoAuth({
    get: () => `Bearer ${loginResponse.body.token}`,
  }, authResponse, () => { continued = true; });

  assert.equal(continued, true);
  assert.equal(authResponse.statusCode, null);
});

test('Mongo authentication loads current profile and role from the user record', async () => {
  const id = new mongoose.Types.ObjectId().toString();
  const token = jwt.sign({ id, email: 'student@example.com' }, secret, { expiresIn: '1m' });
  const req = { get: () => `Bearer ${token}` };
  const res = responseRecorder();
  let continued = false;
  const requireMongoAuth = createRequireMongoAuth({
    findById(userId) {
      assert.equal(userId, id);
      return {
        select: async () => ({
          id,
          email: 'student@example.com',
          displayName: 'Кроссвордист',
          role: 'admin',
          isActive: true,
        }),
      };
    },
  });
  await requireMongoAuth(req, res, () => { continued = true; });
  assert.equal(continued, true);
  assert.deepEqual(req.user, {
    id,
    email: 'student@example.com',
    displayName: 'Кроссвордист',
    role: 'admin',
  });
});

test('Mongo authentication rejects disabled accounts', async () => {
  const id = new mongoose.Types.ObjectId().toString();
  const token = jwt.sign({ id, email: 'student@example.com' }, secret, { expiresIn: '1m' });
  const req = { get: () => `Bearer ${token}` };
  const res = responseRecorder();
  const requireMongoAuth = createRequireMongoAuth({
    findById: () => ({ select: async () => ({ id, email: 'student@example.com', isActive: false }) }),
  });

  await requireMongoAuth(req, res, () => assert.fail('Disabled user must not pass authentication'));
  assert.equal(res.statusCode, 401);
});

test('display names are trimmed, bounded, and cannot be email addresses', () => {
  assert.equal(authController.validateDisplayName('  Сканвордист  '), 'Сканвордист');
  assert.equal(authController.validateDisplayName(''), null);
  assert.equal(authController.validateDisplayName('user@example.com'), null);
  assert.equal(authController.validateDisplayName('x'.repeat(41)), null);
});

test('profile update persists the validated display name', async (context) => {
  const id = new mongoose.Types.ObjectId().toString();
  const originalFindByIdAndUpdate = MongoUser.findByIdAndUpdate;
  const originalPuzzleAggregate = MongoPuzzle.aggregate;
  const originalProgressAggregate = MongoPuzzleProgress.aggregate;
  MongoUser.findByIdAndUpdate = (userId, changes) => ({
    select: async () => ({
      id: userId,
      email: 'student@example.com',
      displayName: changes.$set.displayName,
      role: 'user',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    }),
  });
  MongoPuzzle.aggregate = async () => [];
  MongoPuzzleProgress.aggregate = async () => [];
  context.after(() => {
    MongoUser.findByIdAndUpdate = originalFindByIdAndUpdate;
    MongoPuzzle.aggregate = originalPuzzleAggregate;
    MongoPuzzleProgress.aggregate = originalProgressAggregate;
  });

  const res = responseRecorder();
  await authController.updateProfile({
    user: { id },
    body: { displayName: '  Новый псевдоним ' },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.user.displayName, 'Новый псевдоним');
  assert.equal(res.body.user.role, 'user');
  assert.deepEqual(res.body.user.statistics, {
    created: 0,
    published: 0,
    pending: 0,
    completed: 0,
    wordsSolved: 0,
  });
});

test('profile endpoint returns puzzle and solving statistics for the signed-in user', async (context) => {
  const id = new mongoose.Types.ObjectId().toString();
  const originalFindById = MongoUser.findById;
  const originalPuzzleAggregate = MongoPuzzle.aggregate;
  const originalProgressAggregate = MongoPuzzleProgress.aggregate;
  MongoUser.findById = () => ({
    select: async () => ({
      id,
      email: 'student@example.com',
      displayName: 'Кроссвордист',
      role: 'user',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    }),
  });
  MongoPuzzle.aggregate = async () => [{ created: 4, published: 2, pending: 1 }];
  MongoPuzzleProgress.aggregate = async () => [{ completed: 3, wordsSolved: 17 }];
  context.after(() => {
    MongoUser.findById = originalFindById;
    MongoPuzzle.aggregate = originalPuzzleAggregate;
    MongoPuzzleProgress.aggregate = originalProgressAggregate;
  });

  const res = responseRecorder();
  await authController.profile({ user: { id } }, res);

  assert.deepEqual(res.body.user.statistics, {
    created: 4,
    published: 2,
    pending: 1,
    completed: 3,
    wordsSolved: 17,
  });
});
