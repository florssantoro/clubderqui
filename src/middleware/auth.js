const db = require('../db');

function attachUser(req, res, next) {
  if (req.session && req.session.userId) {
    const user = db.prepare('SELECT id, nombre, apellido, email, role, telefono, cuota_status, created_at FROM users WHERE id = ?').get(req.session.userId);
    req.user = user || null;
  } else {
    req.user = null;
  }
  next();
}

function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Tenés que iniciar sesión.' });
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Tenés que iniciar sesión.' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'No tenés permiso para hacer esto.' });
    next();
  };
}

module.exports = { attachUser, requireLogin, requireRole };
