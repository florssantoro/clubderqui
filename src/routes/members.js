const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

function publicUser(u) {
  const { password_hash, ...rest } = u;
  return rest;
}

router.get('/', requireRole('superadmin'), (req, res) => {
  const rows = db.prepare(`
    SELECT id, nombre, apellido, email, role, telefono, cuota_status, created_at
    FROM users ORDER BY created_at DESC
  `).all();
  res.json({ members: rows });
});

// Para cargar socios que ya existen en papel/planilla, sin pedirles que se registren ellos mismos.
router.post('/', requireRole('superadmin'), (req, res) => {
  const { nombre, apellido, email, telefono, role, cuota_status } = req.body || {};
  if (!nombre || !apellido || !email) return res.status(400).json({ error: 'Faltan datos obligatorios.' });
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (existing) return res.status(409).json({ error: 'Ya existe una cuenta con ese email.' });

  const tempPassword = crypto.randomBytes(4).toString('hex');
  const hash = bcrypt.hashSync(tempPassword, 10);
  const safeRole = ['socio', 'prensa', 'superadmin'].includes(role) ? role : 'socio';
  const safeCuota = cuota_status === 'activo' ? 'activo' : 'pendiente';

  const info = db.prepare(`
    INSERT INTO users (nombre, apellido, email, password_hash, role, telefono, cuota_status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(nombre.trim(), apellido.trim(), email.trim().toLowerCase(), hash, safeRole, telefono || '', safeCuota);

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  // La contraseña temporal se devuelve una sola vez acá para que quien administra se la pase al socio.
  res.status(201).json({ member: publicUser(created), temp_password: tempPassword });
});

router.patch('/:id', requireRole('superadmin'), (req, res) => {
  const { cuota_status, role } = req.body || {};
  const member = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!member) return res.status(404).json({ error: 'Socio no encontrado.' });

  if (cuota_status && ['activo', 'pendiente'].includes(cuota_status)) {
    db.prepare('UPDATE users SET cuota_status = ? WHERE id = ?').run(cuota_status, member.id);
  }
  if (role && ['socio', 'prensa', 'superadmin'].includes(role)) {
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, member.id);
  }
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(member.id);
  res.json({ member: publicUser(updated) });
});

module.exports = router;
