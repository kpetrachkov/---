const mongoose = require('mongoose');
const MongoPuzzle = require('../models/mongoPuzzle.model');
const MongoUser = require('../models/mongoUser.model');
const { hasPlayableEntries, serializePuzzle } = require('./mongoPuzzles.controller');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parseId(value) {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw httpError(400, 'Идентификатор должен быть корректным MongoDB ObjectId');
  }
  return value;
}

async function getUsers(req, res) {
  const [users, count] = await Promise.all([
    MongoUser.find()
      .select('email displayName role isActive createdAt')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
    MongoUser.countDocuments(),
  ]);

  res.status(200).json({
    count,
    data: users.map((user) => ({
      id: String(user._id),
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      role: user.role || 'user',
      isActive: user.isActive !== false,
      createdAt: user.createdAt,
    })),
  });
}

async function getPuzzles(req, res) {
  const availableStatuses = ['pending', 'published', 'rejected'];
  const status = req.query.status;
  if (status !== undefined && status !== 'all' && !availableStatuses.includes(status)) {
    throw httpError(400, 'Некорректный фильтр статуса модерации');
  }

  const query = status && status !== 'all'
    ? { status }
    : { status: { $in: availableStatuses } };
  const [puzzles, count] = await Promise.all([
    MongoPuzzle.find(query)
      .populate('owner', 'displayName email')
      .sort({ updatedAt: -1 })
      .limit(200),
    MongoPuzzle.countDocuments(query),
  ]);

  res.status(200).json({
    count,
    data: puzzles.map((puzzle) =>
      serializePuzzle(puzzle, true, false, true),
    ),
  });
}

async function reviewPuzzle(req, res) {
  const id = parseId(req.params.id);
  const decision = req.body?.decision;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!['approve', 'reject'].includes(decision)) {
    throw httpError(400, 'Решение должно быть approve или reject');
  }

  const puzzle = await MongoPuzzle.findById(id);
  if (!puzzle) throw httpError(404, 'Головоломка не найдена');

  if (decision === 'approve') {
    if (puzzle.status !== 'pending') {
      throw httpError(409, 'Одобрить можно только головоломку, ожидающую проверки');
    }
    if (!hasPlayableEntries(puzzle)) {
      throw httpError(409, 'Нельзя опубликовать головоломку без корректной игровой сетки');
    }
    puzzle.status = 'published';
    puzzle.moderationNote = null;
  } else {
    if (!['pending', 'published'].includes(puzzle.status)) {
      throw httpError(409, 'Отклонить можно только ожидающую проверки или опубликованную головоломку');
    }
    if (!note || note.length > 500) {
      throw httpError(400, 'Укажи причину отклонения длиной от 1 до 500 символов');
    }
    puzzle.status = 'rejected';
    puzzle.moderationNote = note;
  }

  await puzzle.save();
  await puzzle.populate('owner', 'displayName');
  res.status(200).json({
    message: decision === 'approve' ? 'Головоломка опубликована' : 'Головоломка отклонена',
    puzzle: serializePuzzle(puzzle, false, false, true),
  });
}

async function setUserActive(req, res) {
  const id = parseId(req.params.id);
  if (typeof req.body?.isActive !== 'boolean') {
    throw httpError(400, 'Поле isActive должно быть true или false');
  }

  const user = await MongoUser.findById(id);
  if (!user) throw httpError(404, 'Пользователь не найден');
  if (String(user._id) === req.user.id && req.body.isActive === false) {
    throw httpError(409, 'Нельзя отключить собственный аккаунт администратора');
  }

  if (!req.body.isActive && user.role === 'admin') {
    throw httpError(409, 'Администратора нельзя отключить из панели управления');
  }

  user.isActive = req.body.isActive;
  await user.save();
  res.status(200).json({
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0],
      role: user.role || 'user',
      isActive: user.isActive,
    },
  });
}

module.exports = { getUsers, getPuzzles, reviewPuzzle, setUserActive };
