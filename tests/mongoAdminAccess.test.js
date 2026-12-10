const test = require('node:test');
const assert = require('node:assert/strict');
const requireMongoAdmin = require('../middleware/requireMongoAdmin');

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

test('Mongo admin middleware rejects regular users', () => {
  const res = responseRecorder();
  let continued = false;
  requireMongoAdmin({ user: { role: 'user' } }, res, () => { continued = true; });
  assert.equal(continued, false);
  assert.equal(res.statusCode, 403);
});

test('Mongo admin middleware permits the current admin role', () => {
  const res = responseRecorder();
  let continued = false;
  requireMongoAdmin({ user: { role: 'admin' } }, res, () => { continued = true; });
  assert.equal(continued, true);
});
