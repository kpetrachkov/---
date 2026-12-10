const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return res.status(401).json({
      error: 'Нужен токен: Authorization: Bearer <token>',
    });
  }

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    return next(new Error('На сервере не настроен корректный JWT_SECRET'));
  }

  try {
    const payload = jwt.verify(match[1], process.env.JWT_SECRET);

    if (!payload || typeof payload !== 'object' || !Number.isInteger(payload.id)) {
      return res.status(401).json({ error: 'Некорректный токен' });
    }

    req.user = { id: payload.id, email: payload.email };
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({ error: 'Токен недействителен или истёк' });
    }
    return next(error);
  }
}

module.exports = requireAuth;
