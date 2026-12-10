const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validatePassword(password) {
  return (
    typeof password === 'string' &&
    password.length >= 10 &&
    Buffer.byteLength(password, 'utf8') <= 72 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

async function register(req, res) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = typeof body.email === 'string'
    ? body.email.trim().toLowerCase()
    : '';
  const { password } = body;

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'Укажи корректный email длиной не более 254 символов');
  }

  if (!validatePassword(password)) {
    throw httpError(
      400,
      'Пароль: 10–72 байта, строчная и заглавная буквы, цифра и ASCII спецсимвол',
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const user = await User.create({ email, passwordHash });
    res.status(201).json({
      message: 'Пользователь зарегистрирован',
      user: { id: user.id, email: user.email },
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      throw httpError(409, 'Пользователь с таким email уже зарегистрирован');
    }
    throw error;
  }
}

async function login(req, res) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = typeof body.email === 'string'
    ? body.email.trim().toLowerCase()
    : '';
  const { password } = body;

  if (!email || typeof password !== 'string') {
    throw httpError(400, 'Укажи email и пароль');
  }

  const user = await User.findOne({ where: { email } });
  const passwordMatches = user
    ? await bcrypt.compare(password, user.passwordHash)
    : false;

  if (!passwordMatches) {
    throw httpError(401, 'Неверный email или пароль');
  }

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw httpError(500, 'На сервере не настроен корректный JWT_SECRET');
  }

  const token = jwt.sign(
    { id: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );

  res.status(200).json({
    message: 'Вход выполнен',
    token,
    tokenType: 'Bearer',
    expiresIn: '1h',
  });
}

async function profile(req, res) {
  const user = await User.findByPk(req.user.id, {
    attributes: ['id', 'email', 'createdAt'],
  });

  if (!user) {
    throw httpError(404, 'Пользователь не найден');
  }

  res.status(200).json({ user });
}

module.exports = { register, login, profile };
