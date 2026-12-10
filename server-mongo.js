require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const mongoPuzzlesRouter = require('./routes/mongoPuzzles.routes');
const mongoAuthRouter = require('./routes/mongoAuth.routes');
const mongoAdminRouter = require('./routes/mongoAdmin.routes');
const { notFound } = require('./middleware/errorHandler');

const app = express();
const port = process.env.PORT || 3001;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  const origin = req.get('origin');
  const isLocalClient = origin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

  if (isLocalClient) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Vary', 'Origin');
  }

  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});

app.use((req, res, next) => {
  console.log(`${req.method} ${req.originalUrl}`);
  next();
});

app.use(mongoAuthRouter);
app.use('/admin', mongoAdminRouter);

app.get('/', (req, res) => {
  res.json({
    service: 'Puzzles API (MongoDB)',
    description: 'Альтернативный REST API головоломок на MongoDB и Mongoose',
    endpoints: [
      'POST   /auth/register',
      'POST   /auth/login',
      'GET    /profile (JWT required)',
      'PATCH  /profile (JWT required)',
      'GET    /admin/users (admin JWT required)',
      'PATCH  /admin/users/:id/status (admin JWT required)',
      'GET    /admin/puzzles (admin JWT required)',
      'PATCH  /admin/puzzles/:id/review (admin JWT required)',
      'GET    /puzzles',
      'GET    /puzzles/:id',
      'POST   /puzzles/generate (JWT required)',
      'POST   /puzzles',
      'PUT    /puzzles/:id/regenerate (owner JWT required)',
      'PUT    /puzzles/:id',
      'DELETE /puzzles/:id',
      'POST   /puzzles/:id/entries',
      'PUT    /puzzles/:id/entries/:entryId',
      'GET    /puzzles/:id/progress (JWT required)',
      'POST   /puzzles/:id/answers (JWT required)',
    ],
  });
});

app.get('/health', (req, res) => {
  const isConnected = mongoose.connection.readyState === 1;
  res.status(isConnected ? 200 : 503).json({
    status: isConnected ? 'ok' : 'unavailable',
    database: isConnected ? 'connected' : 'disconnected',
  });
});

app.use('/puzzles', mongoPuzzlesRouter);
app.use(notFound);

app.use((error, req, res, next) => {
  console.error('Ошибка MongoDB API:', error.message);

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Тело запроса не является корректным JSON' });
  }
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ error: 'Некорректные данные', details: [error.message] });
  }

  return res.status(error.status || 500).json({
    error: error.status ? error.message : 'Внутренняя ошибка сервера',
    ...(error.details ? { details: error.details } : {}),
  });
});

async function start() {
  if (!process.env.MONGO_URI) {
    throw new Error('Укажите строку подключения в переменной MONGO_URI файла .env');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET должен быть задан в .env и содержать не менее 32 символов');
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Подключение к MongoDB установлено');

  return app.listen(port, () => console.log(`MongoDB API запущен: http://localhost:${port}`));
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Не удалось запустить MongoDB API:', error.message);
    const serverErrors = error.reason && error.reason.servers;
    if (serverErrors instanceof Map) {
      for (const [address, server] of serverErrors) {
        if (server.error) {
          console.error(`Ошибка узла MongoDB ${address}: ${server.error.name}: ${server.error.message}`);
        }
      }
    }
    process.exitCode = 1;
  });
}

module.exports = { app, start };
