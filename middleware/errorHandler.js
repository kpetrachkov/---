function notFound(req, res) {
  res.status(404).json({ error: `Маршрут ${req.method} ${req.originalUrl} не найден` });
}

function errorHandler(err, req, res, next) {
  console.error('Ошибка:', err.message);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Тело запроса не является корректным JSON' });
  }

  res.status(err.status || 500).json({ error: err.message || 'Внутренняя ошибка сервера' });
}

module.exports = { notFound, errorHandler };
