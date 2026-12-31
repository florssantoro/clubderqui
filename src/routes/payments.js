const express = require('express');
const db = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');

const router = express.Router();

// Simulación explícita: todavía no hay una cuenta de Mercado Pago del club conectada.
// Esto registra la "intención de pago" en la base y marca la cuota como activa,
// para mostrar el flujo completo. Conectar un cobro real queda para cuando
// tesorería defina el monto y dé de alta Mercado Pago Checkout Pro (o el medio que elijan).
const PLANES_VALIDOS = ['individual', 'familiar'];
const METODOS_VALIDOS = ['mercadopago', 'transferencia'];

router.post('/simulate', requireLogin, (req, res) => {
  const { plan, metodo } = req.body || {};
  if (!plan || !metodo) return res.status(400).json({ error: 'Faltan datos del pago.' });
  if (!PLANES_VALIDOS.includes(plan) || !METODOS_VALIDOS.includes(metodo)) {
    return res.status(400).json({ error: 'Plan o medio de pago inválido.' });
  }

  db.prepare(`
    INSERT INTO payments (user_id, plan, metodo, status) VALUES (?, ?, ?, 'simulado_ok')
  `).run(req.user.id, plan, metodo);

  db.prepare(`UPDATE users SET cuota_status = 'activo' WHERE id = ?`).run(req.user.id);

  res.json({ ok: true });
});

router.get('/', requireRole('superadmin'), (req, res) => {
  const rows = db.prepare(`
    SELECT payments.*, users.nombre, users.apellido, users.email
    FROM payments JOIN users ON users.id = payments.user_id
    ORDER BY payments.created_at DESC
  `).all();
  res.json({ payments: rows });
});

module.exports = router;
