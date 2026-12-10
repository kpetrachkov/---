const TYPES = ['crossword', 'scanword'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];
const STATUSES = ['draft', 'published'];

function validatePuzzle(req, res, next) {
  const {
    title, type, difficulty, gridSize, wordsCount, status, author, tags, priority,
  } = req.body ?? {};
  const errors = [];

  if (typeof title !== 'string' || title.trim().length === 0 || title.trim().length > 200) {
    errors.push('"title" должен быть непустой строкой длиной до 200 символов');
  }
  if (!TYPES.includes(type)) errors.push(`"type" должен быть одним из: ${TYPES.join(', ')}`);
  if (!DIFFICULTIES.includes(difficulty)) {
    errors.push(`"difficulty" должен быть одним из: ${DIFFICULTIES.join(', ')}`);
  }
  if (
    typeof gridSize !== 'object' || gridSize === null ||
    !Number.isInteger(gridSize.rows) || !Number.isInteger(gridSize.cols) ||
    gridSize.rows < 5 || gridSize.rows > 40 || gridSize.cols < 5 || gridSize.cols > 40
  ) {
    errors.push('"gridSize" должен содержать rows и cols от 5 до 40');
  }
  if (!Number.isSafeInteger(wordsCount) || wordsCount < 1) {
    errors.push('"wordsCount" должен быть положительным целым числом');
  }
  if (status !== undefined && !STATUSES.includes(status)) {
    errors.push(`"status" должен быть одним из: ${STATUSES.join(', ')}`);
  }
  if (author !== undefined && author !== null && typeof author !== 'string') {
    errors.push('"author" должен быть строкой или null');
  } else if (typeof author === 'string' && author.length > 120) {
    errors.push('"author" должен содержать не более 120 символов');
  }
  if (tags !== undefined && (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string'))) {
    errors.push('"tags" должен быть массивом строк');
  }
  if (
    priority !== undefined &&
    (!Number.isSafeInteger(priority) || priority < 0)
  ) {
    errors.push('"priority" должен быть неотрицательным целым числом');
  }

  if (errors.length > 0) {
    return res.status(400).json({ error: 'Некорректные данные запроса', details: errors });
  }

  next();
}

module.exports = validatePuzzle;
