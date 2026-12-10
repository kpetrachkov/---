const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');

mongoose.set('autoIndex', false);

const { app } = require('../server-mongo');

let server;
let baseUrl;

test.before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) {
    server.close();
    await once(server, 'close');
  }
});

test('profile and puzzle mutations reject requests without MongoDB JWT', async () => {
  const profile = await fetch(`${baseUrl}/profile`);
  assert.equal(profile.status, 401);
  assert.match((await profile.json()).error, /токен/i);

  const generated = await fetch(`${baseUrl}/puzzles/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(generated.status, 401);
  assert.match((await generated.json()).error, /токен/i);

  const suggested = await fetch(`${baseUrl}/puzzles/generator/entries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topicId: 'animals', type: 'crossword', count: 8 }),
  });
  assert.equal(suggested.status, 401);

  const created = await fetch(`${baseUrl}/puzzles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(created.status, 401);

  const admin = await fetch(`${baseUrl}/admin/users`);
  assert.equal(admin.status, 401);
});

test('generator topic list is available without a database connection', async () => {
  const response = await fetch(`${baseUrl}/puzzles/generator/topics`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(body.topics.some((topic) => topic.id === 'animals'));
});

test('health endpoint reports unavailable until MongoDB is connected', async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    status: 'unavailable',
    database: 'disconnected',
  });
});
