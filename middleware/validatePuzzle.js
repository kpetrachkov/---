const { TYPES, DIFFICULTIES, STATUSES } = require('../models/puzzles.model');

const MAX_POSTGRES_INTEGER = 2_147_483_647;

function validatePuzzle(req, res, next) {
  const {
    title, type, difficulty, gridSize, wordsCount, status, author, tags, priority,
  } = req.body ?? {};
  const errors = [];

  if (typeof title !== 'string' || title.trim().length === 0) {
    errors.push('Поле "title" обязательно и должно быть непустой строкой');
  } else if (title.trim().length > 200) {
    errors.push('Длина поля "title" не должна превышать 200 символов');
  }
  if (!TYPES.includes(type)) {
    errors.push(`Поле "type" должно быть одним из: ${TYPES.join(', ')}`);
  }
  if (!DIFFICULTIES.includes(difficulty)) {
    errors.push(`Поле "difficulty" должно быть одним из: ${DIFFICULTIES.join(', ')}`);
  }
  if (
    typeof gridSize !== 'object' || gridSize === null ||
    !Number.isInteger(gridSize.rows) || !Number.isInteger(gridSize.cols) ||
    gridSize.rows < 5 || gridSize.cols < 5 ||
    gridSize.rows > 40 || gridSize.cols > 40
  ) {
    errors.push('Поле "gridSize" должно содержать целые rows и cols в диапазоне 5–40');
  }
  if (!Number.isInteger(wordsCount) || wordsCount < 1 || wordsCount > MAX_POSTGRES_INTEGER) {
    errors.push('Поле "wordsCount" должно быть целым положительным числом в диапазоне PostgreSQL INTEGER');
  }
  if (status !== undefined && !STATUSES.includes(status)) {
    errors.push(`Поле "status" должно быть одним из: ${STATUSES.join(', ')}`);
  }
  if (author !== undefined && author !== null && typeof author !== 'string') {
    errors.push('Поле "author" должно быть строкой или null');
  } else if (typeof author === 'string' && author.length > 120) {
    errors.push('Длина поля "author" не должна превышать 120 символов');
  }
  if (tags !== undefined && (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string'))) {
    errors.push('Поле "tags" должно быть массивом строк');
  }
  if (
    priority !== undefined &&
    (!Number.isInteger(priority) || priority < 0 || priority > MAX_POSTGRES_INTEGER)
  ) {
    errors.push('Поле "priority" должно быть целым неотрицательным числом в диапазоне PostgreSQL INTEGER');
  }

  if (errors.length > 0) {
    return res.status(400).json({ error: 'Некорректные данные запроса', details: errors });
  }

  next();
}

module.exports = validatePuzzle;
