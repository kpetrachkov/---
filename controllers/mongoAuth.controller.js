const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const MongoUser = require('../models/mongoUser.model');
const MongoPuzzle = require('../models/mongoPuzzle.model');
const MongoPuzzleProgress = require('../models/mongoPuzzleProgress.model');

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

function validateDisplayName(value) {
  if (typeof value !== 'string') return null;
  const displayName = value.trim();
  if (
    !displayName ||
    displayName.length > 40 ||
    /[\u0000-\u001f\u007f@]/.test(displayName)
  ) {
    return null;
  }
  return displayName;
}

async function register(req, res) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'Укажи корректный email длиной не более 254 символов');
  }
  if (!validatePassword(body.password)) {
    throw httpError(
      400,
      'Пароль: 10–72 байта, строчная и заглавная буквы, цифра и ASCII спецсимвол',
    );
  }

  const requestedName = body.displayName === undefined
    ? email.split('@')[0].slice(0, 40)
    : body.displayName;
  const displayName = validateDisplayName(requestedName);
  if (!displayName) {
    throw httpError(400, 'Имя должно содержать от 1 до 40 символов и не быть email-адресом');
  }

  const passwordHash = await bcrypt.hash(body.password, 10);
  try {
    const user = await MongoUser.create({ email, passwordHash, displayName });
    res.status(201).json({
      message: 'Пользователь зарегистрирован',
      user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role },
    });
  } catch (error) {
    if (error.code === 11000) throw httpError(409, 'Пользователь с таким email уже зарегистрирован');
    throw error;
  }
}

async function login(req, res) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (!email || typeof body.password !== 'string') {
    throw httpError(400, 'Укажи email и пароль');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw httpError(500, 'На сервере не настроен корректный JWT_SECRET');
  }

  const user = await MongoUser.findOne({ email })
    .select('email +passwordHash displayName role isActive');
  const passwordMatches = user ? await bcrypt.compare(body.password, user.passwordHash) : false;
  if (!passwordMatches || user.isActive === false) throw httpError(401, 'Неверный email или пароль');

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

async function getProfileStatistics(userId) {
  const objectId = new mongoose.Types.ObjectId(userId);
  const [puzzleStatsResult, progressStatsResult] = await Promise.all([
    MongoPuzzle.aggregate([
      { $match: { owner: objectId } },
      {
        $group: {
          _id: null,
          created: { $sum: 1 },
          published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
        },
      },
    ]),
    MongoPuzzleProgress.aggregate([
      { $match: { userId: objectId } },
      {
        $lookup: {
          from: 'puzzles',
          localField: 'puzzleId',
          foreignField: '_id',
          as: 'puzzle',
        },
      },
      { $unwind: '$puzzle' },
      {
        $project: {
          solvedCount: { $size: { $ifNull: ['$solvedEntries', []] } },
          totalCount: { $size: { $ifNull: ['$puzzle.entries', []] } },
        },
      },
      {
        $group: {
          _id: null,
          wordsSolved: { $sum: '$solvedCount' },
          completed: {
            $sum: {
              $cond: [
                { $and: [{ $gt: ['$totalCount', 0] }, { $eq: ['$solvedCount', '$totalCount'] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);
  const puzzleStats = puzzleStatsResult[0] || {};
  const progressStats = progressStatsResult[0] || {};

  return {
    created: puzzleStats.created || 0,
    published: puzzleStats.published || 0,
    pending: puzzleStats.pending || 0,
    completed: progressStats.completed || 0,
    wordsSolved: progressStats.wordsSolved || 0,
  };
}

async function profile(req, res) {
  const user = await MongoUser.findById(req.user.id)
    .select('email displayName role createdAt');
  if (!user) throw httpError(404, 'Пользователь не найден');
  const statistics = await getProfileStatistics(req.user.id);

  res.status(200).json({
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      role: user.role || 'user',
      createdAt: user.createdAt,
      statistics,
    },
  });
}

async function updateProfile(req, res) {
  const displayName = validateDisplayName(req.body?.displayName);
  if (!displayName) {
    throw httpError(400, 'Имя должно содержать от 1 до 40 символов и не быть email-адресом');
  }

  const user = await MongoUser.findByIdAndUpdate(
    req.user.id,
    { $set: { displayName } },
    { returnDocument: 'after', runValidators: true },
  ).select('email displayName role createdAt');
  if (!user) throw httpError(404, 'Пользователь не найден');
  const statistics = await getProfileStatistics(req.user.id);

  res.status(200).json({
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role || 'user',
      createdAt: user.createdAt,
      statistics,
    },
  });
}

module.exports = {
  register,
  login,
  profile,
  updateProfile,
  validateDisplayName,
};
