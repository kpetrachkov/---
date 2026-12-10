'use strict';

const { DataTypes } = require('sequelize');

module.exports = {
  async up(queryInterface) {
    await queryInterface.createTable('puzzles', {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      title: {
        type: DataTypes.STRING(200),
        allowNull: false,
      },
      type: {
        type: DataTypes.ENUM('crossword', 'scanword'),
        allowNull: false,
      },
      difficulty: {
        type: DataTypes.ENUM('easy', 'medium', 'hard'),
        allowNull: false,
      },
      grid_size: {
        type: DataTypes.JSONB,
        allowNull: false,
      },
      words_count: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      author: {
        type: DataTypes.STRING(120),
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM('draft', 'published'),
        allowNull: false,
        defaultValue: 'draft',
      },
      tags: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('puzzles');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_puzzles_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_puzzles_difficulty";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_puzzles_status";');
  },
};
