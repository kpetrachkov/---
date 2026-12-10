const mongoose = require('mongoose');

const solvedEntrySchema = new mongoose.Schema(
  {
    entryId: { type: mongoose.Schema.Types.ObjectId, required: true },
    answer: { type: String, required: true },
  },
  { _id: false },
);

const draftCellSchema = new mongoose.Schema(
  {
    row: { type: Number, required: true, min: 0, max: 39 },
    col: { type: Number, required: true, min: 0, max: 39 },
    value: { type: String, required: true, match: /^[A-ZА-Я]$/ },
  },
  { _id: false },
);

const mongoPuzzleProgressSchema = new mongoose.Schema(
  {
    puzzleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MongoPuzzle',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MongoUser',
      required: true,
    },
    solvedEntries: { type: [solvedEntrySchema], default: [] },
    draftCells: { type: [draftCellSchema], default: [] },
  },
  { timestamps: true },
);

mongoPuzzleProgressSchema.index({ puzzleId: 1, userId: 1 }, { unique: true });
mongoPuzzleProgressSchema.index({ userId: 1, puzzleId: 1 });

module.exports = mongoose.model(
  'MongoPuzzleProgress',
  mongoPuzzleProgressSchema,
  'puzzle_progress',
);
