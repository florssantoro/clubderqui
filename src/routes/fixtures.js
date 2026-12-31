const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM fixtures ORDER BY fecha ASC, hora ASC').all();
  res.json({ fixtures: rows });
});

router.post('/', requireRole('superadmin'), (req, res) => {
  const { deporte, rival, fecha, hora, lugar } = req.body || {};
  if (!deporte || !rival || !fecha || !hora) return res.status(400).json({ error: 'Faltan datos del partido.' });
  const info = db.prepare(`
    INSERT INTO fixtures (deporte, rival, fecha, hora, lugar) VALUES (?, ?, ?, ?, ?)
  `).run(deporte.trim(), rival.trim(), fecha, hora, lugar || null);
  const created = db.prepare('SELECT * FROM fixtures WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ fixture: created });
});

router.put('/:id', requireRole('superadmin'), (req, res) => {
  const { resultado } = req.body || {};
  db.prepare('UPDATE fixtures SET resultado = ? WHERE id = ?').run(resultado ?? null, req.params.id);
  const updated = db.prepare('SELECT * FROM fixtures WHERE id = ?').get(req.params.id);
  res.json({ fixture: updated });
});

router.delete('/:id', requireRole('superadmin'), (req, res) => {
  db.prepare('DELETE FROM fixtures WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
