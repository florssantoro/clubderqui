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

router.get('/:id/staff', (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Actividad no encontrada.' });
  const staff = db.prepare('SELECT * FROM activity_staff WHERE activity_id = ? ORDER BY id ASC').all(activity.id);
  res.json({ staff });
});

router.post('/:id/staff', requireRole('superadmin'), (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Actividad no encontrada.' });
  const { nombre, cargo, foto_url, telefono } = req.body || {};
  if (!nombre) return res.status(400).json({ error: 'Falta el nombre.' });
  const info = db.prepare('INSERT INTO activity_staff (activity_id, nombre, cargo, foto_url, telefono) VALUES (?, ?, ?, ?, ?)')
    .run(activity.id, nombre.trim(), cargo || '', foto_url || '', telefono || '');
  const created = db.prepare('SELECT * FROM activity_staff WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ staff: created });
});

router.put('/staff/:staffId', requireRole('superadmin'), (req, res) => {
  const staff = db.prepare('SELECT * FROM activity_staff WHERE id = ?').get(req.params.staffId);
  if (!staff) return res.status(404).json({ error: 'No encontrado.' });
  const { nombre, cargo, foto_url, telefono } = req.body || {};
  db.prepare(`UPDATE activity_staff SET
    nombre = COALESCE(?, nombre), cargo = COALESCE(?, cargo),
    foto_url = COALESCE(?, foto_url), telefono = COALESCE(?, telefono)
    WHERE id = ?`).run(nombre ?? null, cargo ?? null, foto_url ?? null, telefono ?? null, staff.id);
  const updated = db.prepare('SELECT * FROM activity_staff WHERE id = ?').get(staff.id);
  res.json({ staff: updated });
});

router.delete('/staff/:staffId', requireRole('superadmin'), (req, res) => {
  db.prepare('DELETE FROM activity_staff WHERE id = ?').run(req.params.staffId);
  res.json({ ok: true });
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
  const { nombre, descripcion, horario, telefono_contacto, imagen_url } = req.body || {};
  if (!nombre) return res.status(400).json({ error: 'Falta el nombre de la actividad.' });
  let slug = slugify(nombre);
  if (!slug) return res.status(400).json({ error: 'Nombre inválido.' });
  const existing = db.prepare('SELECT id FROM activities WHERE slug = ?').get(slug);
  if (existing) slug = slug + '-' + Date.now().toString(36);
  const info = db.prepare('INSERT INTO activities (slug, nombre, descripcion, horario, telefono_contacto, imagen_url) VALUES (?, ?, ?, ?, ?, ?)')
    .run(slug, nombre.trim(), descripcion || '', horario || '', telefono_contacto || '', imagen_url || '');
  const created = db.prepare('SELECT * FROM activities WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ activity: created });
});

router.put('/:id', requireRole('superadmin'), (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Actividad no encontrada.' });
  const { nombre, descripcion, horario, telefono_contacto, imagen_url } = req.body || {};
  db.prepare(`UPDATE activities SET
    nombre = COALESCE(?, nombre), descripcion = COALESCE(?, descripcion),
    horario = COALESCE(?, horario), telefono_contacto = COALESCE(?, telefono_contacto),
    imagen_url = COALESCE(?, imagen_url)
    WHERE id = ?`)
    .run(nombre ?? null, descripcion ?? null, horario ?? null, telefono_contacto ?? null, imagen_url ?? null, activity.id);
  const updated = db.prepare('SELECT * FROM activities WHERE id = ?').get(activity.id);
  res.json({ activity: updated });
});

router.delete('/:id', requireRole('superadmin'), (req, res) => {
  db.prepare('DELETE FROM activities WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
