const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

router.post('/register', (req, res) => {
  const { nombre, apellido, email, telefono, password } = req.body || {};
  if (!nombre || !apellido || !email || !password) {
    return res.status(400).json({ error: 'Faltan datos obligatorios.' });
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
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Email o contraseña incorrectos.' });
  }
  req.session.userId = user.id;
  res.json({ user: publicUser(user) });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', requireLogin, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
