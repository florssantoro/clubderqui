const express = require('express');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM activities ORDER BY nombre ASC').all();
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

router.post('/:id/enroll', requireLogin, (req, res) => {
  const activity = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!activity) return res.status(404).json({ error: 'Actividad no encontrada.' });
  db.prepare('INSERT OR IGNORE INTO enrollments (user_id, activity_id) VALUES (?, ?)').run(req.user.id, activity.id);
  res.json({ ok: true });
});

module.exports = router;
