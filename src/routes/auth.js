const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const { isValidEmail } = require('../utils/validate');
const mailer = require('../services/mailer');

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

// Mismo freno simple, pero para no mandar el mail de "olvidé mi contraseña"
// sin límite: alguien podría usarlo para bombardear de mails a un socio.
const MAX_FORGOT_ATTEMPTS = 3;
const FORGOT_WINDOW_MS = 60 * 60 * 1000;
const forgotAttempts = new Map();

function tooManyForgotAttempts(key) {
  const entry = forgotAttempts.get(key);
  if (!entry) return false;
  if (Date.now() - entry.first > FORGOT_WINDOW_MS) { forgotAttempts.delete(key); return false; }
  return entry.count >= MAX_FORGOT_ATTEMPTS;
}
function registerForgotAttempt(key) {
  const entry = forgotAttempts.get(key);
  if (!entry || Date.now() - entry.first > FORGOT_WINDOW_MS) {
    forgotAttempts.set(key, { count: 1, first: Date.now() });
  } else {
    entry.count += 1;
  }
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

// Siempre responde lo mismo, exista o no esa cuenta: así nadie puede usar este
// endpoint para averiguar qué emails están registrados como socios.
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  if (!email || !isValidEmail(email)) {
    return res.status(400).json({ error: 'Ingresá un email válido.' });
  }
  const key = email.trim().toLowerCase();
  const generic = { ok: true, message: 'Si ese email está registrado, te mandamos un enlace para elegir una contraseña nueva.' };

  if (tooManyForgotAttempts(key)) return res.json(generic);
  registerForgotAttempt(key);

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(key);
  if (!user) return res.json(generic);

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expires = Date.now() + 60 * 60 * 1000; // 1 hora
  db.prepare('UPDATE users SET reset_token_hash = ?, reset_token_expires = ? WHERE id = ?').run(tokenHash, expires, user.id);

  const base = process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
  const link = `${base}/#reset-password?token=${token}`;
  await mailer.sendMail({
    to: user.email,
    subject: 'Recuperar tu contraseña — Club Social y Deportivo Presidente Derqui',
    html: `
      <p>Hola ${user.nombre},</p>
      <p>Pediste cambiar tu contraseña. Entrá a este enlace (vale por 1 hora):</p>
      <p><a href="${link}">${link}</a></p>
      <p>Si no fuiste vos, ignorá este email: tu contraseña sigue siendo la misma.</p>
    `,
  }).catch(() => { /* no debe romper la respuesta genérica */ });

  res.json(generic);
});

router.post('/reset-password', (req, res) => {
  const { token, password } = req.body || {};
  if (!token || !password) return res.status(400).json({ error: 'Faltan datos.' });
  if (password.length < 4) return res.status(400).json({ error: 'La contraseña es muy corta.' });

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const user = db.prepare('SELECT * FROM users WHERE reset_token_hash = ?').get(tokenHash);
  if (!user || !user.reset_token_expires || user.reset_token_expires < Date.now()) {
    return res.status(400).json({ error: 'El enlace no es válido o ya expiró. Pedí uno nuevo.' });
  }

  const newHash = bcrypt.hashSync(password, 10);
  db.prepare('UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL WHERE id = ?').run(newHash, user.id);
  res.json({ ok: true });
});

module.exports = router;
