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

router.delete('/:id', requireRole('prensa', 'superadmin'), (req, res) => {
  db.prepare('DELETE FROM news WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
