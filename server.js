require('dotenv').config();

const express = require('express');
const puzzlesRouter = require('./routes/puzzles.routes');
const authRouter = require('./routes/auth.routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { sequelize } = require('./models');

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  const origin = req.get('origin');
  const isLocalClient =
    origin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

  if (isLocalClient) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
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

app.use(authRouter);

app.get('/', (req, res) => {
  res.json({
    service: 'Puzzles API',
    description: 'Приложение для генерации и разгадывания кроссвордов и сканвордов',
    endpoints: [
      'POST   /auth/register',
      'POST   /auth/login',
      'GET    /profile (JWT required)',
      'GET    /puzzles',
      'GET    /puzzles/:id',
      'POST   /puzzles',
      'PUT    /puzzles/:id',
      'DELETE /puzzles/:id',
    ],
  });
});

app.use('/puzzles', puzzlesRouter);

app.use(notFound);
app.use(errorHandler);

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET должен быть задан в .env и содержать не менее 32 символов');
  }

  await sequelize.authenticate();
  console.log('Подключение к PostgreSQL установлено');

  app.listen(port, () => console.log(`Server running on http://localhost:${port}`));
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Не удалось запустить сервер:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { app, start };
