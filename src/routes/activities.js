const express = require('express');
const db = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');

const router = express.Router();

function slugify(text) {
  return text
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT activities.*, COUNT(enrollments.user_id) AS inscriptos_count
    FROM activities LEFT JOIN enrollments ON enrollments.activity_id = activities.id
    GROUP BY activities.id ORDER BY activities.nombre ASC
  `).all();
  if (req.user) {
    const enrolled = new Set(
      db.prepare('SELECT activity_id FROM enrollments WHERE user_id = ?').all(req.user.id).map(r => r.activity_id)
    );
    rows.forEach(r => { r.enrolled = enrolled.has(r.id); });
  } else {
    rows.forEach(r => { r.enrolled = false; });
  }
  res.json({ activities: rows });
});

router.get('/:id/members', requireRole('superadmin'), (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Actividad no encontrada.' });
  const rows = db.prepare(`
    SELECT users.id, users.nombre, users.apellido, users.email
    FROM enrollments JOIN users ON users.id = enrollments.user_id
    WHERE enrollments.activity_id = ? ORDER BY users.apellido ASC
  `).all(activity.id);
  res.json({ activity, members: rows });
});

router.post('/:id/enroll', requireLogin, (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Actividad no encontrada.' });
  db.prepare('INSERT OR IGNORE INTO enrollments (user_id, activity_id) VALUES (?, ?)').run(req.user.id, activity.id);
  res.json({ ok: true });
});

router.delete('/:id/enroll', requireLogin, (req, res) => {
  db.prepare('DELETE FROM enrollments WHERE user_id = ? AND activity_id = ?').run(req.user.id, req.params.id);
  res.json({ ok: true });
});

router.post('/', requireRole('superadmin'), (req, res) => {
  const { nombre, descripcion } = req.body || {};
  if (!nombre) return res.status(400).json({ error: 'Falta el nombre de la actividad.' });
  let slug = slugify(nombre);
  if (!slug) return res.status(400).json({ error: 'Nombre inválido.' });
  const existing = db.prepare('SELECT id FROM activities WHERE slug = ?').get(slug);
  if (existing) slug = slug + '-' + Date.now().toString(36);
  const info = db.prepare('INSERT INTO activities (slug, nombre, descripcion) VALUES (?, ?, ?)')
    .run(slug, nombre.trim(), descripcion || '');
  const created = db.prepare('SELECT * FROM activities WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ activity: created });
});

router.put('/:id', requireRole('superadmin'), (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Actividad no encontrada.' });
  const { nombre, descripcion } = req.body || {};
  db.prepare('UPDATE activities SET nombre = COALESCE(?, nombre), descripcion = COALESCE(?, descripcion) WHERE id = ?')
    .run(nombre ?? null, descripcion ?? null, activity.id);
  const updated = db.prepare('SELECT * FROM activities WHERE id = ?').get(activity.id);
  res.json({ activity: updated });
});

router.delete('/:id', requireRole('superadmin'), (req, res) => {
  db.prepare('DELETE FROM activities WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
