const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { isValidEmail } = require('../utils/validate');

function countSuperadmins(excludingId) {
  const row = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'superadmin' AND id != ?").get(excludingId ?? -1);
  return row.c;
}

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
  if (!isValidEmail(email)) return res.status(400).json({ error: 'El email no parece válido.' });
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

// Para cargar de una sola vez a los socios que ya existen en una planilla (CSV: nombre,apellido,email,telefono).
router.post('/bulk-import', requireRole('superadmin'), (req, res) => {
  const { members } = req.body || {};
  if (!Array.isArray(members) || members.length === 0) {
    return res.status(400).json({ error: 'No se recibió ninguna fila para importar.' });
  }
  if (members.length > 1000) {
    return res.status(400).json({ error: 'Demasiadas filas en un solo import (máximo 1000).' });
  }

  const created = [];
  const skipped = [];

  const insert = db.prepare(`
    INSERT INTO users (nombre, apellido, email, password_hash, role, telefono, cuota_status)
    VALUES (?, ?, ?, ?, 'socio', ?, 'pendiente')
  `);
  const findByEmail = db.prepare('SELECT id FROM users WHERE email = ?');

  const run = db.transaction((rows) => {
    for (const row of rows) {
      const nombre = (row.nombre || '').trim();
      const apellido = (row.apellido || '').trim();
      const email = (row.email || '').trim().toLowerCase();
      const telefono = (row.telefono || '').trim();

      if (!nombre || !apellido || !email) {
        skipped.push({ email: email || '(sin email)', motivo: 'Faltan datos obligatorios.' });
        continue;
      }
      if (!isValidEmail(email)) {
        skipped.push({ email, motivo: 'El email no parece válido.' });
        continue;
      }
      if (findByEmail.get(email)) {
        skipped.push({ email, motivo: 'Ya existe una cuenta con ese email.' });
        continue;
      }
      const tempPassword = crypto.randomBytes(4).toString('hex');
      const hash = bcrypt.hashSync(tempPassword, 10);
      insert.run(nombre, apellido, email, hash, telefono);
      created.push({ email, nombre, apellido, temp_password: tempPassword });
    }
  });
  run(members);

  res.status(201).json({ created, skipped });
});

router.patch('/:id', requireRole('superadmin'), (req, res) => {
  const { cuota_status, role } = req.body || {};
  const member = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!member) return res.status(404).json({ error: 'Socio no encontrado.' });

  if (cuota_status && ['activo', 'pendiente'].includes(cuota_status)) {
    db.prepare('UPDATE users SET cuota_status = ? WHERE id = ?').run(cuota_status, member.id);
  }
  if (role && ['socio', 'prensa', 'superadmin'].includes(role)) {
    if (member.role === 'superadmin' && role !== 'superadmin' && countSuperadmins(member.id) === 0) {
      return res.status(400).json({ error: 'No podés sacarle el rol de superadmin: es el único que queda.' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, member.id);
  }
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(member.id);
  res.json({ member: publicUser(updated) });
});

router.delete('/:id', requireRole('superadmin'), (req, res) => {
  const member = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!member) return res.status(404).json({ error: 'Socio no encontrado.' });
  if (member.id === req.user.id) {
    return res.status(400).json({ error: 'No podés borrar tu propia cuenta desde acá.' });
  }
  if (member.role === 'superadmin' && countSuperadmins(member.id) === 0) {
    return res.status(400).json({ error: 'No podés borrar al único superadmin que queda.' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(member.id);
  res.json({ ok: true });
});

module.exports = router;
