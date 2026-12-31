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
  const existing = db.prepare('SELECT * FROM fixtures WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Partido no encontrado.' });
  const { deporte, rival, fecha, hora, lugar, resultado } = req.body || {};
  db.prepare(`
    UPDATE fixtures SET
      deporte = COALESCE(?, deporte),
      rival = COALESCE(?, rival),
      fecha = COALESCE(?, fecha),
      hora = COALESCE(?, hora),
      lugar = ?,
      resultado = ?
    WHERE id = ?
  `).run(
    deporte ? deporte.trim() : null,
    rival ? rival.trim() : null,
    fecha || null,
    hora || null,
    lugar !== undefined ? (lugar || null) : existing.lugar,
    resultado !== undefined ? (resultado || null) : existing.resultado,
    existing.id
  );
  const updated = db.prepare('SELECT * FROM fixtures WHERE id = ?').get(existing.id);
  res.json({ fixture: updated });
});

router.delete('/:id', requireRole('superadmin'), (req, res) => {
  db.prepare('DELETE FROM fixtures WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
