const MAX_WORDS = 20;
const MAX_WORD_LENGTH = 30;
const MAX_GRID_SIZE = 40;
const MIN_SCANWORD_CLUE_WORDS = 3;
const MAX_SCANWORD_CLUE_WORDS = 4;
const DIRECTIONS = {
  across: { row: 0, col: 1 },
  down: { row: 1, col: 0 },
};

function inputError(message, details = []) {
  const error = new Error(message);
  error.status = 400;
  error.details = details;
  return error;
}

function countClueWords(clue) {
  return clue.trim().split(/\s+/).filter(Boolean).length;
}

function normalizeEntries(value, minimum, scanword = false) {
  if (!Array.isArray(value) || value.length < minimum || value.length > MAX_WORDS) {
    throw inputError(`Передай от ${minimum} до ${MAX_WORDS} пар «слово + подсказка»`);
  }

  const seenAnswers = new Set();
  return value.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw inputError(`Запись ${index + 1} должна быть объектом`);
    }

    const clue = typeof entry.clue === 'string' ? entry.clue.trim() : '';
    const answer = typeof entry.answer === 'string'
      ? entry.answer.trim().toLocaleUpperCase('ru').replace(/Ё/g, 'Е')
      : '';
    if (!clue || clue.length > 500) {
      throw inputError(`Подсказка №${index + 1} должна содержать от 1 до 500 символов`);
    }
    const clueWords = countClueWords(clue);
    if (
      scanword &&
      (clueWords < MIN_SCANWORD_CLUE_WORDS || clueWords > MAX_SCANWORD_CLUE_WORDS)
    ) {
      throw inputError(
        `Подсказка №${index + 1} для сканворда должна содержать 3–4 слова`,
        [`Сейчас в подсказке ${clueWords} слов`],
      );
    }
    if (!/^[A-ZА-Я]+$/.test(answer) || answer.length < 2 || answer.length > MAX_WORD_LENGTH) {
      throw inputError(
        `Ответ №${index + 1} должен содержать от 2 до ${MAX_WORD_LENGTH} букв без пробелов`,
      );
    }
    if (seenAnswers.has(answer)) {
      throw inputError(`Ответ «${answer}» указан несколько раз`);
    }
    seenAnswers.add(answer);

    return { entryNumber: index + 1, clue, answer };
  });
}

function occupiedCells(placements) {
  const cells = new Map();
  for (const placement of placements) {
    const step = DIRECTIONS[placement.direction];
    for (let index = 0; index < placement.answer.length; index += 1) {
      const row = placement.startRow + step.row * index;
      const col = placement.startCol + step.col * index;
      const key = `${row},${col}`;
      const existing = cells.get(key) || { letter: placement.answer[index], placements: [] };
      existing.placements.push(placement);
      cells.set(key, existing);
    }
  }
  return cells;
}

function fitsBounds(placements) {
  const cells = occupiedCells(placements);
  const coordinates = [...cells.keys()].map((key) => key.split(',').map(Number));
  const rows = coordinates.map(([row]) => row);
  const cols = coordinates.map(([, col]) => col);
  return Math.max(...rows) - Math.min(...rows) < MAX_GRID_SIZE &&
    Math.max(...cols) - Math.min(...cols) < MAX_GRID_SIZE;
}

function candidateIsValid(candidate, placements) {
  const cells = occupiedCells(placements);
  const step = DIRECTIONS[candidate.direction];
  const perpendicular = candidate.direction === 'across'
    ? [{ row: -1, col: 0 }, { row: 1, col: 0 }]
    : [{ row: 0, col: -1 }, { row: 0, col: 1 }];
  let crossings = 0;

  for (let index = 0; index < candidate.answer.length; index += 1) {
    const row = candidate.startRow + step.row * index;
    const col = candidate.startCol + step.col * index;
    const key = `${row},${col}`;
    const existing = cells.get(key);
    const hasCrossing = Boolean(existing?.placements.some(
      (placement) => placement.direction !== candidate.direction,
    ));

    if (existing) {
      const hasParallelPlacement = existing.placements.some(
        (placement) => placement.direction === candidate.direction,
      );
      if (existing.letter !== candidate.answer[index] || !hasCrossing || hasParallelPlacement) {
        return null;
      }
      crossings += 1;
    }

    for (const side of perpendicular) {
      const adjacent = cells.get(`${row + side.row},${col + side.col}`);
      if (adjacent && !hasCrossing) return null;
    }
  }

  const before = `${candidate.startRow - step.row},${candidate.startCol - step.col}`;
  const after = `${candidate.startRow + step.row * candidate.answer.length},${candidate.startCol + step.col * candidate.answer.length}`;
  if (cells.has(before) || cells.has(after)) return null;

  return crossings;
}

function findCandidates(entry, placements) {
  const result = [];
  for (const existing of placements) {
    const existingStep = DIRECTIONS[existing.direction];
    const candidateDirection = existing.direction === 'across' ? 'down' : 'across';
    const candidateStep = DIRECTIONS[candidateDirection];

    for (let existingIndex = 0; existingIndex < existing.answer.length; existingIndex += 1) {
      for (let candidateIndex = 0; candidateIndex < entry.answer.length; candidateIndex += 1) {
        if (existing.answer[existingIndex] !== entry.answer[candidateIndex]) continue;

        const crossingRow = existing.startRow + existingStep.row * existingIndex;
        const crossingCol = existing.startCol + existingStep.col * existingIndex;
        const candidate = {
          ...entry,
          direction: candidateDirection,
          startRow: crossingRow - candidateStep.row * candidateIndex,
          startCol: crossingCol - candidateStep.col * candidateIndex,
        };
        const crossings = candidateIsValid(candidate, placements);
        if (crossings === null) continue;

        const trial = [...placements, candidate];
        if (!fitsBounds(trial)) continue;
        result.push({ candidate, crossings, cells: occupiedCells(trial).size });
      }
    }
  }

  return result.sort((first, second) =>
    second.crossings - first.crossings || first.cells - second.cells,
  );
}

function getScanwordBounds(placements) {
  const coordinates = [];
  for (const placement of placements) {
    const step = DIRECTIONS[placement.direction];
    for (let index = 0; index < placement.answer.length; index += 1) {
      coordinates.push([
        placement.startRow + step.row * index,
        placement.startCol + step.col * index,
      ]);
    }
    coordinates.push([placement.clueCell.row, placement.clueCell.col]);
  }

  const rows = coordinates.map(([row]) => row);
  const cols = coordinates.map(([, col]) => col);
  return {
    minRow: Math.min(...rows),
    maxRow: Math.max(...rows),
    minCol: Math.min(...cols),
    maxCol: Math.max(...cols),
  };
}

function fitsScanwordBounds(placements) {
  const bounds = getScanwordBounds(placements);
  return bounds.maxRow - bounds.minRow < MAX_GRID_SIZE &&
    bounds.maxCol - bounds.minCol < MAX_GRID_SIZE;
}

function candidateIsValidScanword(candidate, placements) {
  const cells = occupiedCells(placements);
  const clueCells = new Set(placements.map((placement) =>
    `${placement.clueCell.row},${placement.clueCell.col}`,
  ));
  const clueKey = `${candidate.clueCell.row},${candidate.clueCell.col}`;
  if (cells.has(clueKey) || clueCells.has(clueKey)) return null;

  const step = DIRECTIONS[candidate.direction];
  const perpendicular = candidate.direction === 'across'
    ? [{ row: -1, col: 0 }, { row: 1, col: 0 }]
    : [{ row: 0, col: -1 }, { row: 0, col: 1 }];
  let crossings = 0;

  for (let index = 0; index < candidate.answer.length; index += 1) {
    const row = candidate.startRow + step.row * index;
    const col = candidate.startCol + step.col * index;
    const key = `${row},${col}`;
    if (clueCells.has(key)) return null;

    const existing = cells.get(key);
    if (existing) {
      const hasCrossing = existing.placements.some(
        (placement) => placement.direction !== candidate.direction,
      );
      const hasParallelPlacement = existing.placements.some(
        (placement) => placement.direction === candidate.direction,
      );
      if (
        existing.letter !== candidate.answer[index] ||
        !hasCrossing ||
        hasParallelPlacement
      ) {
        return null;
      }
      crossings += 1;
    }

    for (const side of perpendicular) {
      const adjacent = cells.get(`${row + side.row},${col + side.col}`);
      if (adjacent && !existing) return null;
    }
  }

  const before = `${candidate.startRow - step.row},${candidate.startCol - step.col}`;
  const after = `${candidate.startRow + step.row * candidate.answer.length},${candidate.startCol + step.col * candidate.answer.length}`;
  if (
    cells.has(before) ||
    clueCells.has(before) ||
    cells.has(after) ||
    clueCells.has(after)
  ) {
    return null;
  }

  return crossings;
}

function findScanwordCandidates(entry, placements) {
  const result = [];
  for (const existing of placements) {
    const existingStep = DIRECTIONS[existing.direction];
    const direction = existing.direction === 'across' ? 'down' : 'across';
    const candidateStep = DIRECTIONS[direction];

    for (let existingIndex = 0; existingIndex < existing.answer.length; existingIndex += 1) {
      for (let candidateIndex = 0; candidateIndex < entry.answer.length; candidateIndex += 1) {
        if (existing.answer[existingIndex] !== entry.answer[candidateIndex]) continue;

        const crossingRow = existing.startRow + existingStep.row * existingIndex;
        const crossingCol = existing.startCol + existingStep.col * existingIndex;
        const candidate = {
          ...entry,
          direction,
          startRow: crossingRow - candidateStep.row * candidateIndex,
          startCol: crossingCol - candidateStep.col * candidateIndex,
          clueCell: {
            row: crossingRow - candidateStep.row * (candidateIndex + 1),
            col: crossingCol - candidateStep.col * (candidateIndex + 1),
          },
        };
        const crossings = candidateIsValidScanword(candidate, placements);
        if (crossings === null) continue;

        const trial = [...placements, candidate];
        if (!fitsScanwordBounds(trial)) continue;
        const bounds = getScanwordBounds(trial);
        const area = (bounds.maxRow - bounds.minRow + 1) *
          (bounds.maxCol - bounds.minCol + 1);
        result.push({ candidate, crossings, area });
      }
    }
  }

  return result.sort((first, second) =>
    second.crossings - first.crossings || first.area - second.area,
  );
}

function buildCrossword(rawEntries) {
  const entries = normalizeEntries(rawEntries, 2);
  const ordered = [...entries].sort((first, second) => second.answer.length - first.answer.length);
  const first = ordered[0];
  let placements = [{
    ...first,
    direction: 'across',
    startRow: 0,
    startCol: 0,
  }];
  let remaining = ordered.slice(1);

  while (remaining.length > 0) {
    const nextRemaining = [];
    for (const entry of remaining) {
      const candidates = findCandidates(entry, placements);
      if (candidates.length === 0) {
        nextRemaining.push(entry);
      } else {
        placements = [...placements, candidates[0].candidate];
      }
    }
    if (nextRemaining.length === remaining.length) break;
    remaining = nextRemaining;
  }

  if (remaining.length > 0) {
    throw inputError(
      'Не удалось построить пересекающийся кроссворд из всех слов. Попробуй заменить несвязанные слова.',
      [`Не удалось разместить: ${remaining.map((entry) => entry.answer).join(', ')}`],
    );
  }

  const rows = placements.map((entry) => entry.startRow);
  const cols = placements.map((entry) => entry.startCol);
  const maxRows = placements.map((entry) => entry.startRow + entry.answer.length - 1);
  const maxCols = placements.map((entry) => entry.startCol + entry.answer.length - 1);
  const minRow = Math.min(...rows);
  const minCol = Math.min(...cols);
  const shiftRow = -minRow;
  const shiftCol = -minCol;
  const height = Math.max(...maxRows) - minRow + 1;
  const width = Math.max(...maxCols) - minCol + 1;

  return {
    gridSize: { rows: Math.max(5, height), cols: Math.max(5, width) },
    entries: [...placements]
      .sort((first, second) => first.entryNumber - second.entryNumber)
      .map((entry) => ({
        entryNumber: entry.entryNumber,
        clue: entry.clue,
        answer: entry.answer,
        direction: entry.direction,
        startRow: entry.startRow + shiftRow,
        startCol: entry.startCol + shiftCol,
      })),
  };
}

function buildScanword(rawEntries) {
  const entries = normalizeEntries(rawEntries, 1, true);
  const ordered = [...entries].sort((first, second) => second.answer.length - first.answer.length);
  const first = ordered[0];
  let placements = [{
    ...first,
    direction: 'across',
    startRow: 0,
    startCol: 1,
    clueCell: { row: 0, col: 0 },
  }];
  let remaining = ordered.slice(1);

  while (remaining.length > 0) {
    const nextRemaining = [];
    for (const entry of remaining) {
      const candidates = findScanwordCandidates(entry, placements);
      if (candidates.length > 0) {
        placements = [...placements, candidates[0].candidate];
      } else {
        nextRemaining.push(entry);
      }
    }
    if (nextRemaining.length === 0) break;
    if (nextRemaining.length === remaining.length) {
      const unresolved = [];
      for (const entry of nextRemaining) {
        const bounds = getScanwordBounds(placements);
        const row = bounds.maxRow + 1;
        const candidate = {
          ...entry,
          direction: 'across',
          startRow: row,
          startCol: 1,
          clueCell: { row, col: 0 },
        };
        if (fitsScanwordBounds([...placements, candidate])) {
          placements.push(candidate);
        } else {
          unresolved.push(entry.answer);
        }
      }
      if (unresolved.length > 0) {
        throw inputError(
          `Размер сканворда не должен превышать ${MAX_GRID_SIZE}×${MAX_GRID_SIZE}`,
          [`Не удалось разместить: ${unresolved.join(', ')}`],
        );
      }
      break;
    }
    remaining = nextRemaining;
  }

  const bounds = getScanwordBounds(placements);
  return {
    gridSize: {
      rows: Math.max(5, bounds.maxRow - bounds.minRow + 1),
      cols: Math.max(5, bounds.maxCol - bounds.minCol + 1),
    },
    entries: [...placements]
      .sort((first, second) => first.entryNumber - second.entryNumber)
      .map((entry) => ({
        ...entry,
        startRow: entry.startRow - bounds.minRow,
        startCol: entry.startCol - bounds.minCol,
        clueCell: {
          row: entry.clueCell.row - bounds.minRow,
          col: entry.clueCell.col - bounds.minCol,
        },
      })),
  };
}

function generatePuzzle(type, entries) {
  if (type === 'crossword') return buildCrossword(entries);
  if (type === 'scanword') return buildScanword(entries);
  throw inputError('Тип должен быть crossword или scanword');
}

module.exports = {
  buildCrossword,
  buildScanword,
  countClueWords,
  generatePuzzle,
};
