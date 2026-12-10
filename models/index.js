const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const definePuzzle = require('./puzzle.model');
const defineUser = require('./user.model');

const Puzzle = definePuzzle(sequelize, DataTypes);
const User = defineUser(sequelize, DataTypes);

module.exports = { sequelize, Puzzle, User };
