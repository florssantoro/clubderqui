const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const { isValidEmail } = require('../utils/validate');

const router = express.Router();

function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

// Freno simple a fuerza bruta: máximo 8 intentos fallidos cada 10 minutos por email.
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;
const loginAttempts = new Map();

function tooManyAttempts(key) {
  const entry = loginAttempts.get(key);
  if (!entry) return false;
  if (Date.now() - entry.first > WINDOW_MS) { loginAttempts.delete(key); return false; }
  return entry.count >= MAX_ATTEMPTS;
}
function registerFailedAttempt(key) {
  const entry = loginAttempts.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) {
    loginAttempts.set(key, { count: 1, first: Date.now() });
  } else {
    entry.count += 1;
  }
}
function clearAttempts(key) {
  loginAttempts.delete(key);
}

router.post('/register', (req, res) => {
  const { nombre, apellido, email, telefono, password } = req.body || {};
  if (!nombre || !apellido || !email || !password) {
    return res.status(400).json({ error: 'Faltan datos obligatorios.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'El email no parece válido.' });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'La contraseña es muy corta.' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (existing) {
    return res.status(409).json({ error: 'Ya existe una cuenta con ese email.' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`
    INSERT INTO users (nombre, apellido, email, password_hash, role, telefono, cuota_status)
    VALUES (?, ?, ?, ?, 'socio', ?, 'pendiente')
  `).run(nombre.trim(), apellido.trim(), email.trim().toLowerCase(), hash, telefono || '');

  req.session.userId = info.lastInsertRowid;
  const user = db.prepare('SELECT id, nombre, apellido, email, role, telefono, cuota_status, created_at FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ user });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Faltan datos.' });
  const key = email.trim().toLowerCase();

  if (tooManyAttempts(key)) {
    return res.status(429).json({ error: 'Demasiados intentos fallidos. Probá de nuevo en unos minutos.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(key);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    registerFailedAttempt(key);
    return res.status(401).json({ error: 'Email o contraseña incorrectos.' });
  }
  clearAttempts(key);
  req.session.userId = user.id;
  res.json({ user: publicUser(user) });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', requireLogin, (req, res) => {
  res.json({ user: req.user });
});

router.post('/change-password', requireLogin, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password) return res.status(400).json({ error: 'Faltan datos.' });
  if (new_password.length < 4) return res.status(400).json({ error: 'La nueva contraseña es muy corta.' });

  const fullUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(current_password, fullUser.password_hash)) {
    return res.status(401).json({ error: 'La contraseña actual no es correcta.' });
  }
  const newHash = bcrypt.hashSync(new_password, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user.id);
  res.json({ ok: true });
});

module.exports = router;
