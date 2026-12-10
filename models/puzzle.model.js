module.exports = (sequelize, DataTypes) => sequelize.define(
  'Puzzle',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
      validate: { notEmpty: true },
    },
    type: {
      type: DataTypes.ENUM('crossword', 'scanword'),
      allowNull: false,
    },
    difficulty: {
      type: DataTypes.ENUM('easy', 'medium', 'hard'),
      allowNull: false,
    },
    gridSize: {
      type: DataTypes.JSONB,
      allowNull: false,
      field: 'grid_size',
    },
    wordsCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'words_count',
      validate: { min: 1, max: 2_147_483_647 },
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
    priority: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: { min: 0, max: 2_147_483_647 },
    },
  },
  {
    tableName: 'puzzles',
    timestamps: true,
  },
);
