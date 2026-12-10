const mongoose = require('mongoose');

const puzzleRoomMessageSchema = new mongoose.Schema(
  {
    puzzleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MongoPuzzle',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MongoUser',
      default: null,
    },
    userName: { type: String, required: true, trim: true, maxlength: 40 },
    text: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

puzzleRoomMessageSchema.index({ puzzleId: 1, createdAt: -1 });

module.exports = mongoose.model('PuzzleRoomMessage', puzzleRoomMessageSchema);
