function requireMongoAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Действие доступно только администратору.' });
  }
  return next();
}

module.exports = requireMongoAdmin;
