const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

mongoose.set('autoIndex', false);

const { generatePuzzle } = require('../services/puzzleGenerator');
const {
  generatedPuzzleData,
  hasPlayableEntries,
} = require('../controllers/mongoPuzzles.controller');

const crossingWords = [
  { clue: 'Домашний пушистый любимец', answer: 'КОТ' },
  { clue: 'Перемещение по воде', answer: 'ТОК' },
  { clue: 'Часть человеческого лица', answer: 'ОКО' },
];

test('crossword words share matching cells and remain inside the generated grid', () => {
  const puzzle = generatePuzzle('crossword', crossingWords);
  const cells = new Map();
  let intersections = 0;

  for (const entry of puzzle.entries) {
    const rowStep = entry.direction === 'down' ? 1 : 0;
    const colStep = entry.direction === 'across' ? 1 : 0;
    for (let index = 0; index < entry.answer.length; index += 1) {
      const row = entry.startRow + rowStep * index;
      const col = entry.startCol + colStep * index;
      assert.ok(row >= 0 && row < puzzle.gridSize.rows);
      assert.ok(col >= 0 && col < puzzle.gridSize.cols);
      const key = `${row},${col}`;
      const existing = cells.get(key);
      if (existing) {
        assert.equal(existing.letter, entry.answer[index]);
        assert.notEqual(existing.direction, entry.direction);
        intersections += 1;
      } else {
        cells.set(key, { letter: entry.answer[index], direction: entry.direction });
      }
    }
  }

  assert.ok(intersections > 0);
  assert.equal(puzzle.entries.length, crossingWords.length);
  assert.deepEqual(puzzle.entries.map((entry) => entry.entryNumber), [1, 2, 3]);
});

test('scanword places unrelated words on separate rows with valid clue cells', () => {
  const puzzle = generatePuzzle('scanword', [
    { clue: 'Небольшая певчая птица', answer: 'ЁЖ' },
    { clue: 'Высокое лесное дерево', answer: 'ДУБ' },
  ]);

  const normalizedBird = puzzle.entries.find((entry) => entry.answer === 'ЕЖ');
  assert.ok(normalizedBird);
  assert.equal(normalizedBird.direction, 'across');
  assert.deepEqual(normalizedBird.clueCell, {
    row: normalizedBird.startRow,
    col: normalizedBird.startCol - 1,
  });
  for (const entry of puzzle.entries) {
    assert.equal(entry.direction, 'across');
    assert.equal(entry.startCol, entry.clueCell.col + 1);
    assert.equal(entry.startRow, entry.clueCell.row);
    assert.ok(entry.startRow < puzzle.gridSize.rows);
    assert.ok(entry.startCol + entry.answer.length <= puzzle.gridSize.cols);
  }
});

test('scanword connects matching words horizontally and vertically without clue collisions', () => {
  const puzzle = generatePuzzle('scanword', crossingWords);
  const clueCellKeys = new Set(puzzle.entries.map((entry) =>
    `${entry.clueCell.row},${entry.clueCell.col}`,
  ));
  const cells = new Map();

  assert.ok(puzzle.entries.some((entry) => entry.direction === 'down'));
  assert.deepEqual(puzzle.entries.map((entry) => entry.entryNumber), [1, 2, 3]);
  assert.equal(clueCellKeys.size, puzzle.entries.length);
  for (const entry of puzzle.entries) {
    assert.ok(entry.clueCell.row >= 0 && entry.clueCell.row < puzzle.gridSize.rows);
    assert.ok(entry.clueCell.col >= 0 && entry.clueCell.col < puzzle.gridSize.cols);
    const rowStep = entry.direction === 'down' ? 1 : 0;
    const colStep = entry.direction === 'across' ? 1 : 0;

    for (let index = 0; index < entry.answer.length; index += 1) {
      const row = entry.startRow + rowStep * index;
      const col = entry.startCol + colStep * index;
      const key = `${row},${col}`;
      assert.ok(row >= 0 && row < puzzle.gridSize.rows);
      assert.ok(col >= 0 && col < puzzle.gridSize.cols);
      assert.ok(!clueCellKeys.has(key));

      const existing = cells.get(key);
      if (existing) {
        assert.equal(existing.letter, entry.answer[index]);
        assert.ok(!existing.directions.has(entry.direction));
        existing.directions.add(entry.direction);
      } else {
        cells.set(key, {
          letter: entry.answer[index],
          directions: new Set([entry.direction]),
        });
      }
    }
  }

  assert.equal(hasPlayableEntries({
    type: 'scanword',
    gridSize: puzzle.gridSize,
    entries: puzzle.entries,
  }), true);
});

test('choosing publication submits a generated puzzle for admin review', () => {
  const puzzle = generatedPuzzleData({
    title: 'Пробный кроссворд',
    type: 'crossword',
    difficulty: 'easy',
    status: 'published',
    entries: crossingWords,
  }, { displayName: 'Кроссвордист' });

  assert.equal(puzzle.status, 'pending');
  assert.equal(puzzle.author, 'Кроссвордист');
  assert.equal(puzzle.moderationNote, null);
});

test('generator reports word lists that cannot form a connected crossword', () => {
  assert.throws(
    () => generatePuzzle('crossword', [
      { clue: 'Первое', answer: 'АБВ' },
      { clue: 'Второе', answer: 'ГДЕ' },
    ]),
    (error) => error.status === 400 && error.details[0].includes('ГДЕ'),
  );
});

test('generator retries skipped words after a later word connects their crossings', () => {
  const puzzle = generatePuzzle('crossword', [
    { clue: 'Первое', answer: 'АБВГДЕ' },
    { clue: 'Второе', answer: 'ЖЗИЙКЛ' },
    { clue: 'Связующее', answer: 'АДЖ' },
  ]);
  assert.equal(puzzle.entries.length, 3);
});

test('generator rejects duplicate answers and unsupported characters', () => {
  assert.throws(
    () => generatePuzzle('scanword', [
      { clue: 'Первая полезная подсказка', answer: 'КОТ' },
      { clue: 'Вторая полезная подсказка', answer: 'КОТ' },
    ]),
    /указан несколько раз/,
  );
  assert.throws(
    () => generatePuzzle('scanword', [{ clue: 'Короткая подсказка здесь', answer: 'ДВА СЛОВА' }]),
    /без пробелов/,
  );
});

test('scanword clues must be complete hints of three or four words', () => {
  assert.equal(
    generatePuzzle('scanword', [
      { clue: 'Небольшая певчая лесная птица', answer: 'СИНИЦА' },
      { clue: 'Пушистый лесной зверёк', answer: 'БЕЛКА' },
    ]).entries.length,
    2,
  );
  assert.throws(
    () => generatePuzzle('scanword', [{ clue: 'Певчая птица', answer: 'СИНИЦА' }]),
    /должна содержать 3–4 слова/,
  );
  assert.throws(
    () => generatePuzzle('scanword', [{
      clue: 'Небольшая яркая певчая городская птица',
      answer: 'СИНИЦА',
    }]),
    /должна содержать 3–4 слова/,
  );
});

test('only in-bounds layouts with valid scanword clue cells can be published', () => {
  const generated = generatePuzzle('scanword', [
    { clue: 'Любимое домашнее животное', answer: 'КОТ' },
  ]);
  assert.equal(hasPlayableEntries({
    type: 'scanword',
    gridSize: generated.gridSize,
    entries: generated.entries,
  }), true);
  assert.equal(hasPlayableEntries({
    type: 'scanword',
    gridSize: generated.gridSize,
    entries: [{ ...generated.entries[0], clueCell: { row: 1, col: 0 } }],
  }), false);
  assert.equal(hasPlayableEntries({
    type: 'crossword',
    gridSize: { rows: 5, cols: 5 },
    entries: [{
      answer: 'КОТ',
      direction: 'across',
      startRow: 4,
      startCol: 4,
    }],
  }), false);
  assert.equal(hasPlayableEntries({
    type: 'crossword',
    gridSize: { rows: 5, cols: 5 },
    entries: [
      { answer: 'CAT', direction: 'across', startRow: 1, startCol: 0 },
      { answer: 'BC', direction: 'down', startRow: 0, startCol: 0 },
      { answer: 'CAR', direction: 'across', startRow: 1, startCol: 0 },
    ],
  }), false);
});
