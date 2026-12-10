const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const MongoUser = require('../models/mongoUser.model');

function createRequireMongoAuth(UserModel = MongoUser) {
  return async function requireMongoAuth(req, res, next) {
    const authorization = req.get('authorization') || '';
    const match = authorization.match(/^Bearer\s+(.+)$/i);

    if (!match) {
      return res.status(401).json({ error: 'Нужен токен: Authorization: Bearer <token>' });
    }
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      return next(new Error('На сервере не настроен корректный JWT_SECRET'));
    }

    let payload;
    try {
      payload = jwt.verify(match[1], process.env.JWT_SECRET);
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        return res.status(401).json({ error: 'Токен недействителен или истёк' });
      }
      return next(error);
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      !mongoose.isObjectIdOrHexString(payload.id) ||
      typeof payload.email !== 'string'
    ) {
      return res.status(401).json({ error: 'Некорректный токен' });
    }

    const user = await UserModel.findById(payload.id)
      .select('email displayName role isActive');
    if (!user || user.isActive === false) {
      return res.status(401).json({ error: 'Аккаунт не найден или отключён' });
    }

    req.user = {
      id: user.id,
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      role: user.role || 'user',
    };
    return next();
  };
}

const requireMongoAuth = createRequireMongoAuth();

function optionalMongoAuth(req, res, next) {
  if (!req.get('authorization')) return next();
  return requireMongoAuth(req, res, next);
}

module.exports = requireMongoAuth;
module.exports.optionalMongoAuth = optionalMongoAuth;
module.exports.createRequireMongoAuth = createRequireMongoAuth;
