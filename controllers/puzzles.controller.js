const { Op } = require('sequelize');
const { Puzzle } = require('../models');
const { TYPES, DIFFICULTIES, STATUSES } = require('../models/puzzles.model');

const MAX_POSTGRES_INTEGER = 2_147_483_647;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > MAX_POSTGRES_INTEGER) {
    throw httpError(400, 'Идентификатор должен быть положительным целым числом в диапазоне PostgreSQL INTEGER');
  }
  return id;
}

async function getAll(req, res) {
  const { type, difficulty, status, author } = req.query;
  if (
    (type && !TYPES.includes(type)) ||
    (difficulty && !DIFFICULTIES.includes(difficulty)) ||
    (status && !STATUSES.includes(status))
  ) {
    return res.status(200).json({ count: 0, data: [] });
  }

  const where = {};

  if (type) where.type = type;
  if (difficulty) where.difficulty = difficulty;
  if (status) where.status = status;
  if (author) {
    where.author = { [Op.iLike]: `%${author}%` };
  }

  const { count, rows } = await Puzzle.findAndCountAll({
    where,
    order: [['id', 'ASC']],
  });

  res.status(200).json({ count, data: rows });
}

async function getById(req, res) {
  const id = parseId(req.params.id);
  const puzzle = await Puzzle.findByPk(id);

  if (!puzzle) throw httpError(404, `Кроссворд с id=${id} не найден`);
  res.status(200).json(puzzle);
}

async function create(req, res) {
  const {
    title, type, difficulty, gridSize, wordsCount, author, status, tags, priority,
  } = req.body;
  const puzzle = await Puzzle.create({
    title: title.trim(),
    type,
    difficulty,
    gridSize,
    wordsCount,
    author: author ?? null,
    status: status ?? 'draft',
    tags: tags ?? [],
    priority: priority ?? 0,
  });

  res.status(201).json(puzzle);
}

async function update(req, res) {
  const id = parseId(req.params.id);
  const puzzle = await Puzzle.findByPk(id);
  if (!puzzle) throw httpError(404, `Кроссворд с id=${id} не найден`);

  const {
    title, type, difficulty, gridSize, wordsCount, author, status, tags, priority,
  } = req.body;
  await puzzle.update({
    title: title.trim(),
    type,
    difficulty,
    gridSize,
    wordsCount,
    author: author ?? null,
    status: status ?? 'draft',
    tags: tags ?? [],
    priority: priority ?? 0,
  });

  res.status(200).json(puzzle);
}

async function remove(req, res) {
  const id = parseId(req.params.id);
  const deletedCount = await Puzzle.destroy({ where: { id } });

  if (deletedCount === 0) throw httpError(404, `Кроссворд с id=${id} не найден`);
  res.status(204).end();
}

module.exports = { getAll, getById, create, update, remove };
