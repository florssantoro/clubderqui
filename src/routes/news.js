const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT news.*, users.nombre AS author_nombre, users.apellido AS author_apellido
    FROM news LEFT JOIN users ON users.id = news.author_id
    ORDER BY published_at DESC, news.id DESC
  `).all();
  res.json({ news: rows });
});

router.post('/', requireRole('prensa', 'superadmin'), (req, res) => {
  const { title, body, image_url } = req.body || {};
  if (!title || !body) return res.status(400).json({ error: 'Falta título o contenido.' });
  const info = db.prepare(`
    INSERT INTO news (title, body, image_url, author_id, published_at)
    VALUES (?, ?, ?, ?, datetime('now'))
  `).run(title.trim(), body.trim(), image_url || null, req.user.id);
  const created = db.prepare('SELECT * FROM news WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ news: created });
});

router.put('/:id', requireRole('prensa', 'superadmin'), (req, res) => {
  const existing = db.prepare('SELECT * FROM news WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Noticia no encontrada.' });
  const { title, body, image_url } = req.body || {};
  if (!title || !body) return res.status(400).json({ error: 'Falta título o contenido.' });
  db.prepare('UPDATE news SET title = ?, body = ?, image_url = ? WHERE id = ?')
    .run(title.trim(), body.trim(), image_url || null, existing.id);
  const updated = db.prepare(`
    SELECT news.*, users.nombre AS author_nombre, users.apellido AS author_apellido
    FROM news LEFT JOIN users ON users.id = news.author_id WHERE news.id = ?
  `).get(existing.id);
  res.json({ news: updated });
});

router.delete('/:id', requireRole('prensa', 'superadmin'), (req, res) => {
  db.prepare('DELETE FROM news WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
