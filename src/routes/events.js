const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM events ORDER BY fecha ASC').all();
  res.json({ events: rows });
});

router.post('/', requireRole('superadmin'), (req, res) => {
  const { title, fecha, hora, lugar } = req.body || {};
  if (!title || !fecha) return res.status(400).json({ error: 'Faltan datos del evento.' });
  const info = db.prepare('INSERT INTO events (title, fecha, hora, lugar) VALUES (?, ?, ?, ?)')
    .run(title.trim(), fecha, hora || null, lugar || null);
  const created = db.prepare('SELECT * FROM events WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ event: created });
});

router.delete('/:id', requireRole('superadmin'), (req, res) => {
  db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
