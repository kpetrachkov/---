const mongoose = require('mongoose');

const clueCellSchema = new mongoose.Schema(
  {
    row: { type: Number, required: true, min: 0, max: 39 },
    col: { type: Number, required: true, min: 0, max: 39 },
  },
  { _id: false },
);

const puzzleEntrySchema = new mongoose.Schema(
  {
    entryNumber: { type: Number, required: true, min: 1 },
    clue: { type: String, required: true, trim: true, maxlength: 500 },
    answer: { type: String, required: true, trim: true, maxlength: 100 },
    direction: { type: String, required: true, enum: ['across', 'down'] },
    startRow: { type: Number, min: 0, max: 39 },
    startCol: { type: Number, min: 0, max: 39 },
    clueCell: { type: clueCellSchema, default: undefined },
  },
  { timestamps: true },
);

const puzzleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    type: { type: String, required: true, enum: ['crossword', 'scanword'] },
    difficulty: { type: String, required: true, enum: ['easy', 'medium', 'hard'] },
    gridSize: {
      rows: { type: Number, required: true, min: 5, max: 40 },
      cols: { type: Number, required: true, min: 5, max: 40 },
    },
    wordsCount: { type: Number, required: true, min: 1 },
    author: { type: String, default: null, maxlength: 120 },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'MongoUser', default: null, index: true },
    status: {
      type: String,
      enum: ['draft', 'pending', 'published', 'rejected'],
      default: 'draft',
    },
    moderationNote: { type: String, trim: true, maxlength: 500, default: null },
    tags: { type: [String], default: [] },
    priority: { type: Number, min: 0, default: 0 },
    entries: { type: [puzzleEntrySchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform(document, result) {
        result.id = result._id.toString();
        delete result._id;
        delete result.__v;
        return result;
      },
    },
  },
);

module.exports = mongoose.model('MongoPuzzle', puzzleSchema, 'puzzles');
