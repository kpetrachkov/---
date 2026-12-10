const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { authenticateUser } = require('../server-socket');

const secret = 'socket-identity-test-secret-long-enough';
process.env.JWT_SECRET = secret;

test('Socket.IO identity comes from MongoDB, not a client-supplied display name', async () => {
  const id = new mongoose.Types.ObjectId().toString();
  const token = jwt.sign(
    { id, email: 'account@example.com', userName: 'Чужое имя' },
    secret,
    { expiresIn: '1m' },
  );
  const userModel = {
    findById(userId) {
      assert.equal(userId, id);
      return {
        select: async () => ({
          id,
          email: 'account@example.com',
          displayName: 'Имя из профиля',
          isActive: true,
        }),
      };
    },
  };

  const user = await authenticateUser(token, userModel);
  assert.equal(user.displayName, 'Имя из профиля');
});

test('Socket.IO uses the account email prefix as a legacy profile-name fallback', async () => {
  const id = new mongoose.Types.ObjectId().toString();
  const token = jwt.sign({ id, email: 'legacy-user@example.com' }, secret, { expiresIn: '1m' });
  const userModel = {
    findById: () => ({
      select: async () => ({
        id,
        email: 'legacy-user@example.com',
        isActive: true,
      }),
    }),
  };

  const user = await authenticateUser(token, userModel);
  assert.equal(user.displayName, 'legacy-user');
});
