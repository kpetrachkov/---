require('dotenv').config();

const http = require('http');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const MongoPuzzle = require('./models/mongoPuzzle.model');
const MongoUser = require('./models/mongoUser.model');
const PuzzleRoomMessage = require('./models/puzzleRoomMessage.model');

const DEFAULT_PORT = 3002;
const MAX_MESSAGE_LENGTH = 500;
const MAX_USER_NAME_LENGTH = 40;
const MAX_MESSAGES_PER_WINDOW = 10;
const MESSAGE_RATE_WINDOW_MS = 10_000;
const HISTORY_LIMIT = 100;

function acknowledge(callback, response) {
  if (typeof callback === 'function') callback(response);
}

async function authenticateUser(token, UserModel) {
  if (typeof token !== 'string' || !process.env.JWT_SECRET) return null;

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (
      !payload ||
      typeof payload !== 'object' ||
      !mongoose.isObjectIdOrHexString(payload.id) ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }

    const user = await UserModel.findById(payload.id).select('email displayName isActive');
    if (!user || user.isActive === false) return null;
    return {
      id: user.id,
      email: user.email,
      displayName: (
        typeof user.displayName === 'string' && user.displayName.trim()
          ? user.displayName.trim()
          : user.email.split('@')[0]
      ).slice(0, MAX_USER_NAME_LENGTH),
      expiresAt: payload.exp,
    };
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) return null;
    throw error;
  }
}

function createRealtimeServer({
  PuzzleModel = MongoPuzzle,
  MessageModel = PuzzleRoomMessage,
  UserModel = MongoUser,
} = {}) {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin(origin, callback) {
        const isLocalClient = !origin || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
        callback(isLocalClient ? null : new Error('Origin is not allowed'), isLocalClient);
      },
      methods: ['GET', 'POST'],
    },
  });

  app.get('/', (req, res) => {
    res.json({
      service: 'Crossword real-time rooms',
      transport: 'Socket.IO',
      events: ['puzzle:join', 'puzzle:leave', 'puzzle:message'],
    });
  });

  app.get('/health', (req, res) => {
    const isConnected = mongoose.connection.readyState === 1;
    res.status(isConnected ? 200 : 503).json({
      status: isConnected ? 'ok' : 'unavailable',
      database: isConnected ? 'connected' : 'disconnected',
    });
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    socket.on('puzzle:join', async (payload, callback) => {
      const puzzleId = typeof payload?.puzzleId === 'string' ? payload.puzzleId.trim() : '';

      if (!mongoose.isObjectIdOrHexString(puzzleId)) {
        return acknowledge(callback, { ok: false, error: 'Укажите корректный ObjectId головоломки.' });
      }

      try {
        const user = await authenticateUser(payload?.token, UserModel);
        if (!user) {
          return acknowledge(callback, { ok: false, error: 'Войдите в аккаунт, чтобы открыть чат.' });
        }

        const puzzle = await PuzzleModel.findById(puzzleId);
        if (!puzzle || (puzzle.status !== 'published' && String(puzzle.owner) !== user.id)) {
          return acknowledge(callback, { ok: false, error: 'Головоломка не найдена в MongoDB.' });
        }

        leaveCurrentRoom(socket, io);

        const roomName = `puzzle:${puzzleId}`;
        await socket.join(roomName);
        socket.data.roomName = roomName;
        socket.data.puzzleId = puzzleId;
        socket.data.userName = user.displayName;
        socket.data.userId = user.id;
        socket.data.authToken = payload.token;
        socket.data.authenticatedExpiresAt = user.expiresAt;
        socket.data.messageTimestamps = [];

        const newestMessages = await MessageModel.find({ puzzleId })
          .sort({ createdAt: -1 })
          .limit(HISTORY_LIMIT)
          .lean();
        const room = io.sockets.adapter.rooms.get(roomName);
        const messages = newestMessages.reverse();

        socket.to(roomName).emit('puzzle:user-joined', { userName: user.displayName, puzzleId });
        io.to(roomName).emit('puzzle:presence', { online: room ? room.size : 0 });
        return acknowledge(callback, {
          ok: true,
          puzzle: { id: puzzleId, title: puzzle.title },
          messages,
          online: room ? room.size : 0,
        });
      } catch (error) {
        console.error('Failed to join puzzle room:', error.message);
        return acknowledge(callback, { ok: false, error: 'Не удалось войти в комнату.' });
      }
    });

    socket.on('puzzle:leave', (callback) => {
      const puzzleId = socket.data.puzzleId;
      const userName = socket.data.userName;
      leaveCurrentRoom(socket, io);
      acknowledge(callback, { ok: true, puzzleId, userName });
    });

    socket.on('puzzle:message', async (payload, callback) => {
      const roomName = socket.data.roomName;
      const puzzleId = socket.data.puzzleId;
      const text = typeof payload?.text === 'string' ? payload.text.trim() : '';

      if (!roomName || !puzzleId) {
        return acknowledge(callback, { ok: false, error: 'Сначала войдите в комнату головоломки.' });
      }
      if (Date.now() / 1000 >= socket.data.authenticatedExpiresAt) {
        leaveCurrentRoom(socket, io);
        return acknowledge(callback, { ok: false, error: 'Срок входа истёк. Войдите в аккаунт и снова откройте комнату.' });
      }
      if (!text || text.length > MAX_MESSAGE_LENGTH) {
        return acknowledge(callback, {
          ok: false,
          error: `Сообщение должно содержать от 1 до ${MAX_MESSAGE_LENGTH} символов.`,
        });
      }

      const now = Date.now();
      socket.data.messageTimestamps = (socket.data.messageTimestamps || [])
        .filter((timestamp) => now - timestamp < MESSAGE_RATE_WINDOW_MS);
      if (socket.data.messageTimestamps.length >= MAX_MESSAGES_PER_WINDOW) {
        return acknowledge(callback, {
          ok: false,
          error: 'Слишком много сообщений. Подождите несколько секунд.',
        });
      }
      socket.data.messageTimestamps.push(now);

      try {
        const user = await authenticateUser(socket.data.authToken, UserModel);
        if (!user || user.id !== socket.data.userId) {
          leaveCurrentRoom(socket, io);
          return acknowledge(callback, { ok: false, error: 'Аккаунт отключён или срок входа истёк.' });
        }
        socket.data.userName = user.displayName;

        const message = await MessageModel.create({
          puzzleId,
          userId: socket.data.userId,
          userName: socket.data.userName,
          text,
        });
        io.to(roomName).emit('puzzle:message', message);
        return acknowledge(callback, { ok: true, messageId: message._id });
      } catch (error) {
        console.error('Failed to save puzzle room message:', error.message);
        return acknowledge(callback, { ok: false, error: 'Не удалось сохранить сообщение.' });
      }
    });

    socket.on('disconnecting', (reason) => {
      const roomName = socket.data.roomName;
      const puzzleId = socket.data.puzzleId;
      const userName = socket.data.userName;
      if (!roomName) return;

      const room = io.sockets.adapter.rooms.get(roomName);
      const online = Math.max(0, (room ? room.size : 1) - 1);
      socket.to(roomName).emit('puzzle:user-left', { userName, puzzleId, reason });
      socket.to(roomName).emit('puzzle:presence', { online });
      console.log(`Socket disconnected from ${roomName}: ${socket.id}`);
    });
  });

  return { app, server, io };
}

function leaveCurrentRoom(socket, io) {
  const { roomName, puzzleId, userName } = socket.data;
  if (!roomName) return;

  socket.leave(roomName);
  socket.to(roomName).emit('puzzle:user-left', { userName, puzzleId });
  const remainingRoom = io.sockets.adapter.rooms.get(roomName);
  io.to(roomName).emit('puzzle:presence', { online: remainingRoom ? remainingRoom.size : 0 });
  delete socket.data.roomName;
  delete socket.data.puzzleId;
  delete socket.data.userName;
  delete socket.data.userId;
  delete socket.data.authToken;
  delete socket.data.authenticatedExpiresAt;
  delete socket.data.messageTimestamps;
}

async function start() {
  if (!process.env.MONGO_URI) {
    throw new Error('Укажите строку подключения в переменной MONGO_URI файла .env');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET должен быть задан в .env и содержать не менее 32 символов');
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Подключение к MongoDB установлено');

  const { server } = createRealtimeServer();
  const port = Number(process.env.SOCKET_PORT || DEFAULT_PORT);
  return server.listen(port, () => {
    console.log(`Socket.IO сервер запущен: http://localhost:${port}`);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Не удалось запустить Socket.IO сервер:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { authenticateUser, createRealtimeServer, start };
