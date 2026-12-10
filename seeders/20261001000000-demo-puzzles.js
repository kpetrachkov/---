'use strict';

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    await queryInterface.bulkInsert('puzzles', [
      {
        title: 'Классический кроссворд «Города Беларуси»',
        type: 'crossword',
        difficulty: 'easy',
        grid_size: JSON.stringify({ rows: 13, cols: 13 }),
        words_count: 24,
        author: 'Иванов И. И.',
        status: 'published',
        tags: JSON.stringify(['география', 'Беларусь']),
        priority: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        title: 'Сканворд «Мир кино»',
        type: 'scanword',
        difficulty: 'medium',
        grid_size: JSON.stringify({ rows: 15, cols: 20 }),
        words_count: 42,
        author: 'Петрова А. С.',
        status: 'draft',
        tags: JSON.stringify(['кино']),
        priority: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        title: 'Кроссворд «Информационные технологии»',
        type: 'crossword',
        difficulty: 'hard',
        grid_size: JSON.stringify({ rows: 17, cols: 17 }),
        words_count: 38,
        author: 'Сидоров С. С.',
        status: 'published',
        tags: JSON.stringify(['ИТ', 'программирование']),
        priority: 3,
        createdAt: now,
        updatedAt: now,
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('puzzles', {
      title: [
        'Классический кроссворд «Города Беларуси»',
        'Сканворд «Мир кино»',
        'Кроссворд «Информационные технологии»',
      ],
    });
  },
};
