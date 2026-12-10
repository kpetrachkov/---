const mongoose = require('mongoose');
const MongoPuzzle = require('../models/mongoPuzzle.model');
const MongoPuzzleProgress = require('../models/mongoPuzzleProgress.model');
const { countClueWords, generatePuzzle } = require('../services/puzzleGenerator');
const {
  listPuzzleTopics,
  suggestPuzzleEntries,
} = require('../services/puzzleWordBank');

function httpError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
}

function assertScanwordClue(clue, entryNumber) {
  const count = countClueWords(clue);
  if (count < 3 || count > 4) {
    throw httpError(
      400,
      `Подсказка №${entryNumber} для сканворда должна содержать 3–4 слова`,
    );
  }
}

function parseId(value) {
  if (!mongoose.isObjectIdOrHexString(value)) {
    throw httpError(400, 'Идентификатор должен быть корректным MongoDB ObjectId');
  }
  return value;
}

function serializePuzzle(puzzle, includeAnswers = false, mine = false, includeAdminDetails = false) {
  const result = puzzle.toObject ? puzzle.toObject() : { ...puzzle };
  result.id = String(result._id);
  delete result._id;
  delete result.__v;
  const owner = result.owner;
  const ownerId = owner?._id ? String(owner._id) : owner ? String(owner) : null;
  const ownerDisplayName = owner && typeof owner === 'object'
    ? owner.displayName || owner.email?.split('@')[0]
    : null;
  const publicAuthor = ownerDisplayName || result.author;
  result.author = typeof publicAuthor === 'string' && !publicAuthor.includes('@')
    ? publicAuthor
    : 'Пользователь';
  if (includeAdminDetails) result.ownerId = ownerId;
  delete result.owner;
  result.isMine = mine;
  result.entries = (result.entries || []).map((entry) => {
    const serialized = { ...entry, id: String(entry._id) };
    delete serialized._id;
    delete serialized.__v;
    if (!includeAnswers) {
      if (typeof serialized.answer === 'string') serialized.length = serialized.answer.length;
      delete serialized.answer;
    }
    return serialized;
  });
  return result;
}

function isOwner(puzzle, user) {
  const ownerId = puzzle.owner?._id ?? puzzle.owner;
  return Boolean(user && ownerId && String(ownerId) === user.id);
}

function puzzleData(body) {
  const { title, type, difficulty, gridSize, wordsCount, author, status, tags, priority } = body;

  return {
    title: title.trim(),
    type,
    difficulty,
    gridSize: { rows: gridSize.rows, cols: gridSize.cols },
    wordsCount,
    author: author ?? null,
    status: status ?? 'draft',
    tags: tags ?? [],
    priority: priority ?? 0,
  };
}

function hasPlayableEntries(puzzle) {
  const entries = puzzle.entries;
  if (!Array.isArray(entries) || entries.length === 0) return false;
  const occupiedCells = new Map();
  const clueCellKeys = new Set();

  for (const entry of entries) {
    if (
      !Number.isInteger(entry.startRow) ||
      !Number.isInteger(entry.startCol) ||
      !['across', 'down'].includes(entry.direction) ||
      typeof entry.answer !== 'string' ||
      entry.answer.length === 0
    ) {
      return false;
    }

    const rowStep = entry.direction === 'down' ? 1 : 0;
    const colStep = entry.direction === 'across' ? 1 : 0;
    const endRow = entry.startRow + rowStep * (entry.answer.length - 1);
    const endCol = entry.startCol + colStep * (entry.answer.length - 1);
    if (
      entry.startRow < 0 ||
      entry.startCol < 0 ||
      endRow >= puzzle.gridSize.rows ||
      endCol >= puzzle.gridSize.cols
    ) {
      return false;
    }

    for (let index = 0; index < entry.answer.length; index += 1) {
      const row = entry.startRow + rowStep * index;
      const col = entry.startCol + colStep * index;
      const key = `${row},${col}`;
      const existing = occupiedCells.get(key);
      if (existing) {
        if (
          existing.letter !== entry.answer[index] ||
          existing.directions.has(entry.direction)
        ) {
          return false;
        }
        existing.directions.add(entry.direction);
      } else {
        occupiedCells.set(key, {
          letter: entry.answer[index],
          directions: new Set([entry.direction]),
        });
      }
    }

    if (puzzle.type === 'scanword') {
      const clueCell = entry.clueCell;
      if (!clueCell || !Number.isInteger(clueCell.row) || !Number.isInteger(clueCell.col)) {
        return false;
      }
      const clueRow = clueCell.row;
      const clueCol = clueCell.col;
      const clueKey = `${clueRow},${clueCol}`;
      if (
        clueRow < 0 ||
        clueCol < 0 ||
        clueRow >= puzzle.gridSize.rows ||
        clueCol >= puzzle.gridSize.cols ||
        clueCellKeys.has(clueKey) ||
        (entry.direction === 'across' &&
          (clueRow !== entry.startRow || clueCol + 1 !== entry.startCol)) ||
        (entry.direction === 'down' &&
          (clueCol !== entry.startCol || clueRow + 1 !== entry.startRow))
      ) {
        return false;
      }
      clueCellKeys.add(clueKey);
    }
  }

  return [...clueCellKeys].every((key) => !occupiedCells.has(key));
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getAll(req, res) {
  const { type, difficulty, status, author } = req.query;
  const filters = {};

  if (type !== undefined) {
    if (!['crossword', 'scanword'].includes(type)) throw httpError(400, 'Некорректный фильтр type');
    filters.type = type;
  }
  if (difficulty !== undefined) {
    if (!['easy', 'medium', 'hard'].includes(difficulty)) {
      throw httpError(400, 'Некорректный фильтр difficulty');
    }
    filters.difficulty = difficulty;
  }
  if (status !== undefined) {
    if (!['draft', 'pending', 'published', 'rejected'].includes(status)) {
      throw httpError(400, 'Некорректный фильтр status');
    }
    filters.status = status;
  }
  if (author !== undefined) {
    if (typeof author !== 'string') throw httpError(400, 'Фильтр author должен быть строкой');
    filters.author = { $regex: escapeRegex(author), $options: 'i' };
  }

  const accessFilter = req.user
    ? { $or: [{ status: 'published' }, { owner: req.user.id }] }
    : { status: 'published' };
  const query = { $and: [filters, accessFilter] };
  const [data, count] = await Promise.all([
    MongoPuzzle.find(query).populate('owner', 'displayName email').sort({ _id: -1 }),
    MongoPuzzle.countDocuments(query),
  ]);
  const progressByPuzzleId = new Map();
  if (req.user && data.length > 0) {
    const progressRecords = await MongoPuzzleProgress.find({
      userId: req.user.id,
      puzzleId: { $in: data.map((puzzle) => puzzle._id) },
    })
      .select('puzzleId solvedEntries.entryId')
      .lean();
    for (const progress of progressRecords) {
      progressByPuzzleId.set(String(progress.puzzleId), progress.solvedEntries?.length ?? 0);
    }
  }

  res.status(200).json({
    count,
    data: data.map((puzzle) => {
      const serialized = serializePuzzle(puzzle, false, isOwner(puzzle, req.user));
      if (req.user) {
        const totalCount = serialized.entries.length;
        const solvedCount = Math.min(progressByPuzzleId.get(serialized.id) ?? 0, totalCount);
        serialized.progress = {
          solvedCount,
          totalCount,
          completed: totalCount > 0 && solvedCount === totalCount,
        };
      }
      return serialized;
    }),
  });
}

async function getById(req, res) {
  const id = parseId(req.params.id);
  const puzzle = await MongoPuzzle.findById(id).populate('owner', 'displayName email');
  const mine = puzzle && isOwner(puzzle, req.user);
  const editing = req.query.mode === 'edit';
  if (!puzzle || (puzzle.status !== 'published' && !mine) || (editing && !mine)) {
    throw httpError(404, 'Головоломка не найдена');
  }
  res.status(200).json(serializePuzzle(puzzle, editing, mine));
}

async function create(req, res) {
  const data = puzzleData(req.body);
  if (data.status !== 'draft') {
    throw httpError(400, 'Создать через этот маршрут можно только черновик');
  }
  const puzzle = await MongoPuzzle.create({
    ...data,
    author: req.user.displayName,
    owner: req.user.id,
  });
  res.status(201).json(serializePuzzle(puzzle, true, true));
}

function generatedPuzzleData(reqBody, user) {
  const body = reqBody && typeof reqBody === 'object' && !Array.isArray(reqBody)
    ? reqBody
    : {};
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 200) {
    throw httpError(400, 'Название должно содержать от 1 до 200 символов');
  }
  if (!['crossword', 'scanword'].includes(body.type)) {
    throw httpError(400, 'Тип должен быть crossword или scanword');
  }
  if (!['easy', 'medium', 'hard'].includes(body.difficulty)) {
    throw httpError(400, 'Сложность должна быть easy, medium или hard');
  }
  if (body.status !== undefined && !['draft', 'published'].includes(body.status)) {
    throw httpError(400, 'Для отправки на модерацию укажи статус published');
  }
  if (
    body.tags !== undefined &&
    (!Array.isArray(body.tags) || body.tags.length > 20 ||
      body.tags.some((tag) => typeof tag !== 'string' || tag.trim().length > 40))
  ) {
    throw httpError(400, 'Теги должны быть массивом из не более 20 строк длиной до 40 символов');
  }

  const generated = generatePuzzle(body.type, body.entries);

  return {
    title,
    type: body.type,
    difficulty: body.difficulty,
    gridSize: generated.gridSize,
    wordsCount: generated.entries.length,
    author: user.displayName,
    status: body.status === 'published' ? 'pending' : 'draft',
    moderationNote: null,
    tags: (body.tags ?? []).map((tag) => tag.trim()).filter(Boolean),
    entries: generated.entries,
  };
}

async function generate(req, res) {
  const puzzle = await MongoPuzzle.create({
    ...generatedPuzzleData(req.body, req.user),
    owner: req.user.id,
  });
  res.status(201).json(serializePuzzle(puzzle, true, true));
}

function getGeneratorTopics(_req, res) {
  res.status(200).json({ topics: listPuzzleTopics() });
}

function generateTopicEntries(req, res) {
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {};
  res.status(200).json(suggestPuzzleEntries(body));
}

async function regenerate(req, res) {
  const id = parseId(req.params.id);
  const existing = await MongoPuzzle.findOne({ _id: id, owner: req.user.id });
  if (!existing) throw httpError(404, 'Головоломка не найдена');

  const changes = generatedPuzzleData(req.body, req.user);
  const puzzle = await MongoPuzzle.findOneAndUpdate(
    { _id: id, owner: req.user.id },
    { $set: changes },
    { returnDocument: 'after', runValidators: true },
  );
  if (!puzzle) throw httpError(404, 'Головоломка не найдена');
  await MongoPuzzleProgress.deleteMany({ puzzleId: id });
  res.status(200).json(serializePuzzle(puzzle, true, true));
}

async function update(req, res) {
  const id = parseId(req.params.id);
  const existing = await MongoPuzzle.findById(id);
  if (!existing || !isOwner(existing, req.user)) throw httpError(404, 'Головоломка не найдена');

  const changes = puzzleData(req.body);
  if (changes.type === 'scanword' && existing.type !== 'scanword') {
    existing.entries.forEach((entry, index) => assertScanwordClue(entry.clue, index + 1));
  }
  if (req.body.status === undefined) {
    changes.status = existing.status;
  } else if (req.body.status === 'published') {
    changes.status = 'pending';
  } else if (req.body.status === 'draft') {
    changes.status = 'draft';
  } else {
    throw httpError(400, 'Статус должен быть draft или published');
  }
  if (changes.status === 'pending' && !hasPlayableEntries(existing)) {
    throw httpError(400, 'На модерацию можно отправить только готовую игровую сетку');
  }
  if (changes.status !== existing.status) changes.moderationNote = null;
  changes.author = req.user.displayName;
  const puzzle = await MongoPuzzle.findByIdAndUpdate(id, changes, {
    returnDocument: 'after',
    runValidators: true,
  });
  res.status(200).json(serializePuzzle(puzzle, true, true));
}

async function remove(req, res) {
  const id = parseId(req.params.id);
  const puzzle = await MongoPuzzle.findOneAndDelete({ _id: id, owner: req.user.id });
  if (!puzzle) throw httpError(404, 'Головоломка не найдена');
  await MongoPuzzleProgress.deleteMany({ puzzleId: id });
  res.status(204).end();
}

function validateEntry(body, partial = false) {
  const data = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = [];
  const allowedFields = [
    'entryNumber', 'clue', 'answer', 'direction', 'startRow', 'startCol', 'clueCell',
  ];
  const fields = Object.keys(data).filter((field) => allowedFields.includes(field));

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    errors.push('Тело запроса должно быть JSON-объектом');
  }
  if (Object.keys(data).some((field) => !allowedFields.includes(field))) {
    errors.push(`Разрешены только поля: ${allowedFields.join(', ')}`);
  }
  if (partial && fields.length === 0) errors.push('Нужно передать хотя бы одно поле записи');

  if (!partial || data.entryNumber !== undefined) {
    if (!Number.isSafeInteger(data.entryNumber) || data.entryNumber < 1) {
      errors.push('"entryNumber" должен быть положительным целым числом');
    }
  }
  for (const field of ['clue', 'answer']) {
    if (!partial || data[field] !== undefined) {
      const maxLength = field === 'clue' ? 500 : 100;
      if (typeof data[field] !== 'string' || !data[field].trim() || data[field].length > maxLength) {
        errors.push(`"${field}" должен быть непустой строкой длиной до ${maxLength} символов`);
      }
    }
  }
  if ((!partial || data.direction !== undefined) &&
      !['across', 'down'].includes(data.direction)) {
    errors.push('"direction" должен быть across или down');
  }
  for (const field of ['startRow', 'startCol']) {
    if (data[field] !== undefined &&
      (!Number.isSafeInteger(data[field]) || data[field] < 0 || data[field] > 39)) {
      errors.push(`"${field}" должен быть целым числом от 0 до 39`);
    }
  }

  return errors;
}

async function getOwnedPuzzle(id, userId) {
  const puzzle = await MongoPuzzle.findOne({ _id: id, owner: userId });
  if (!puzzle) throw httpError(404, 'Головоломка не найдена');
  return puzzle;
}

async function addEntry(req, res) {
  const id = parseId(req.params.id);
  const errors = validateEntry(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ error: 'Некорректная запись головоломки', details: errors });
  }

  const puzzle = await getOwnedPuzzle(id, req.user.id);
  if (puzzle.status === 'published') {
    throw httpError(409, 'Сначала переведи головоломку в черновик, чтобы менять её слова');
  }
  if (puzzle.type === 'scanword') {
    assertScanwordClue(req.body.clue, puzzle.entries.length + 1);
  }
  puzzle.entries.push(req.body);
  puzzle.wordsCount = puzzle.entries.length;
  await puzzle.save();
  res.status(201).json(serializePuzzle(puzzle, true, true));
}

async function updateEntry(req, res) {
  const puzzleId = parseId(req.params.id);
  const entryId = parseId(req.params.entryId);
  const errors = validateEntry(req.body, true);
  if (errors.length > 0) {
    return res.status(400).json({ error: 'Некорректное обновление записи', details: errors });
  }

  const puzzle = await getOwnedPuzzle(puzzleId, req.user.id);
  if (puzzle.status === 'published') {
    throw httpError(409, 'Сначала переведи головоломку в черновик, чтобы менять её слова');
  }
  const entry = puzzle.entries.id(entryId);
  if (!entry) throw httpError(404, 'Запись головоломки не найдена');
  if (puzzle.type === 'scanword' && req.body.clue !== undefined) {
    assertScanwordClue(req.body.clue, puzzle.entries.indexOf(entry) + 1);
  }

  for (const [field, value] of Object.entries(req.body)) {
    if (field === 'clue' || field === 'answer') entry[field] = value.trim();
    else entry[field] = value;
  }
  await puzzle.save();
  res.status(200).json(serializePuzzle(puzzle, true, true));
}

function canPlay(puzzle, user) {
  return puzzle.status === 'published' || isOwner(puzzle, user);
}

async function getProgress(req, res) {
  const id = parseId(req.params.id);
  const puzzle = await MongoPuzzle.findById(id);
  if (!puzzle || !canPlay(puzzle, req.user)) throw httpError(404, 'Головоломка не найдена');

  const progress = await MongoPuzzleProgress.findOne({ puzzleId: id, userId: req.user.id });
  const solvedAnswers = progress
    ? progress.solvedEntries.map((entry) => ({
      entryId: String(entry.entryId),
      answer: entry.answer,
    }))
    : [];
  const solvedEntryIds = solvedAnswers.map((entry) => entry.entryId);
  res.status(200).json({
    solvedEntryIds,
    solvedAnswers,
    draftCells: progress?.draftCells ?? [],
    solvedCount: solvedEntryIds.length,
    totalCount: puzzle.entries.length,
    completed: puzzle.entries.length > 0 && solvedEntryIds.length === puzzle.entries.length,
  });
}

function getPlayableCellKeys(puzzle) {
  const cells = new Set();
  for (const entry of puzzle.entries) {
    const rowStep = entry.direction === 'down' ? 1 : 0;
    const colStep = entry.direction === 'across' ? 1 : 0;
    for (let index = 0; index < entry.answer.length; index += 1) {
      cells.add(`${entry.startRow + rowStep * index},${entry.startCol + colStep * index}`);
    }
  }
  return cells;
}

async function updateProgress(puzzleId, userId, update) {
  try {
    return await MongoPuzzleProgress.findOneAndUpdate(
      { puzzleId, userId },
      update,
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    return MongoPuzzleProgress.findOneAndUpdate(
      { puzzleId, userId },
      update,
      { returnDocument: 'after' },
    );
  }
}

async function saveProgressDraft(req, res) {
  const id = parseId(req.params.id);
  const { draftCells } = req.body ?? {};
  if (!Array.isArray(draftCells)) {
    throw httpError(400, 'Поле draftCells должно быть массивом клеток');
  }

  const puzzle = await MongoPuzzle.findById(id);
  if (!puzzle || !canPlay(puzzle, req.user)) throw httpError(404, 'Головоломка не найдена');
  if (draftCells.length > puzzle.gridSize.rows * puzzle.gridSize.cols) {
    throw httpError(400, 'Слишком много клеток в черновике ответа');
  }

  const playableCells = getPlayableCellKeys(puzzle);
  const seenCells = new Set();
  const normalizedCells = draftCells.map((cell) => {
    if (
      !cell ||
      typeof cell !== 'object' ||
      Array.isArray(cell) ||
      Object.keys(cell).some((field) => !['row', 'col', 'value'].includes(field)) ||
      !Number.isSafeInteger(cell.row) ||
      !Number.isSafeInteger(cell.col) ||
      typeof cell.value !== 'string'
    ) {
      throw httpError(400, 'Каждая клетка должна содержать row, col и value');
    }

    const value = cell.value.toLocaleUpperCase('ru').replace(/Ё/g, 'Е');
    const key = `${cell.row},${cell.col}`;
    if (
      cell.row < 0 ||
      cell.row >= puzzle.gridSize.rows ||
      cell.col < 0 ||
      cell.col >= puzzle.gridSize.cols ||
      !/^[A-ZА-Я]$/.test(value) ||
      !playableCells.has(key) ||
      seenCells.has(key)
    ) {
      throw httpError(400, 'Черновик содержит некорректную или повторяющуюся клетку');
    }
    seenCells.add(key);
    return { row: cell.row, col: cell.col, value };
  });

  const progress = await updateProgress(
    id,
    req.user.id,
    { $set: { draftCells: normalizedCells } },
  );
  res.status(200).json({ draftCells: progress.draftCells });
}

function normalizeAnswer(value) {
  return value.trim().toLocaleUpperCase('ru').replace(/Ё/g, 'Е').replace(/\s/g, '');
}

async function submitAnswer(req, res) {
  const puzzleId = parseId(req.params.id);
  const entryId = parseId(req.body && req.body.entryId);
  if (typeof req.body?.answer !== 'string' || req.body.answer.length > 100) {
    throw httpError(400, 'Ответ должен быть строкой длиной до 100 символов');
  }

  const puzzle = await MongoPuzzle.findById(puzzleId);
  if (!puzzle || !canPlay(puzzle, req.user)) throw httpError(404, 'Головоломка не найдена');
  const entry = puzzle.entries.id(entryId);
  if (!entry) throw httpError(404, 'Запись головоломки не найдена');

  const correct = normalizeAnswer(req.body.answer) === normalizeAnswer(entry.answer);
  let progress = await MongoPuzzleProgress.findOne({ puzzleId, userId: req.user.id });
  if (correct) {
    progress = await updateProgress(
      puzzleId,
      req.user.id,
      { $addToSet: { solvedEntries: { entryId, answer: entry.answer } } },
    );
  }

  const solvedAnswers = progress
    ? progress.solvedEntries.map((item) => ({
      entryId: String(item.entryId),
      answer: item.answer,
    }))
    : [];
  const solvedEntryIds = solvedAnswers.map((item) => item.entryId);
  res.status(200).json({
    correct,
    solvedEntryIds,
    solvedAnswers,
    solvedCount: solvedEntryIds.length,
    totalCount: puzzle.entries.length,
    completed: puzzle.entries.length > 0 && solvedEntryIds.length === puzzle.entries.length,
  });
}

module.exports = {
  getAll,
  getById,
  create,
  generate,
  getGeneratorTopics,
  generateTopicEntries,
  regenerate,
  update,
  remove,
  addEntry,
  updateEntry,
  getProgress,
  saveProgressDraft,
  submitAnswer,
  generatedPuzzleData,
  serializePuzzle,
  hasPlayableEntries,
};
