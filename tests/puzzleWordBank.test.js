const test = require('node:test');
const assert = require('node:assert/strict');
const { generatePuzzle } = require('../services/puzzleGenerator');
const {
  listPuzzleTopics,
  suggestPuzzleEntries,
} = require('../services/puzzleWordBank');

test('word bank exposes named Russian topics with enough entries for generation', () => {
  const topics = listPuzzleTopics();
  assert.deepEqual(topics.map((topic) => topic.id), [
    'animals',
    'nature',
    'space',
    'geography',
    'food',
    'science',
    'sports',
    'music',
  ]);
  assert.ok(topics.slice(0, 6).every((topic) => topic.wordCount === 40));
  assert.ok(topics.slice(6).every((topic) => topic.wordCount === 30));
  assert.ok(topics.every((topic) => topic.scanwordWordCount === 10));
});

test('word bank suggests unique scanword answers and crossword-compatible sets', () => {
  for (const topic of listPuzzleTopics()) {
    const scanwordCount = topic.scanwordWordCount;
    const scanword = suggestPuzzleEntries({
      topicId: topic.id,
      type: 'scanword',
      count: scanwordCount,
    });
    assert.equal(scanword.entries.length, scanwordCount);
    assert.equal(new Set(scanword.entries.map((entry) => entry.answer)).size, scanwordCount);
    assert.ok(scanword.entries.every((entry) => {
      const count = entry.clue.trim().split(/\s+/).length;
      return count >= 3 && count <= 4;
    }));
    assert.equal(generatePuzzle('scanword', scanword.entries).entries.length, scanwordCount);
    if (topic.id === 'animals') {
      assert.equal(
        scanword.entries.find((entry) => entry.answer === 'КОТ').clue,
        'Домашний пушистый любимец',
      );
    }

    const crossword = suggestPuzzleEntries({
      topicId: topic.id,
      type: 'crossword',
      count: 20,
    });
    assert.equal(crossword.entries.length, 20);
    assert.equal(new Set(crossword.entries.map((entry) => entry.answer)).size, 20);
    assert.equal(generatePuzzle('crossword', crossword.entries).entries.length, 20);
  }
});

test('word bank rejects unknown topics, invalid types, and out-of-range counts', () => {
  assert.throws(
    () => suggestPuzzleEntries({ topicId: 'unknown', type: 'scanword', count: 5 }),
    /Выбери тему/,
  );
  assert.throws(
    () => suggestPuzzleEntries({ topicId: 'animals', type: 'other', count: 5 }),
    /Тип должен быть/,
  );
  assert.throws(
    () => suggestPuzzleEntries({ topicId: 'animals', type: 'crossword', count: 1 }),
    /Количество слов/,
  );
  assert.throws(
    () => suggestPuzzleEntries({ topicId: 'animals', type: 'scanword', count: 21 }),
    /Количество слов/,
  );
  assert.throws(
    () => suggestPuzzleEntries({ topicId: 'music', type: 'scanword', count: 11 }),
    /подсказками из 3–4 слов/,
  );
});
