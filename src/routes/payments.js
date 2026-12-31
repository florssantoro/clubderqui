const fs = require('fs');
const express = require('express');
const db = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const mp = require('../services/mercadopago');
const { emitirFacturaYEnviar } = require('../services/invoicing');

const router = express.Router();

// Simulación explícita: todavía no hay una cuenta de Mercado Pago del club conectada.
// Esto registra la "intención de pago" en la base y marca la cuota como activa,
// para mostrar el flujo completo. Conectar un cobro real queda para cuando
// tesorería defina el monto y dé de alta Mercado Pago Checkout Pro (o el medio que elijan).
const PLANES_VALIDOS = ['individual', 'familiar'];
const METODOS_VALIDOS = ['mercadopago', 'transferencia'];

router.post('/simulate', requireLogin, async (req, res) => {
  const { plan, metodo } = req.body || {};
  if (!plan || !metodo) return res.status(400).json({ error: 'Faltan datos del pago.' });
  if (!PLANES_VALIDOS.includes(plan) || !METODOS_VALIDOS.includes(metodo)) {
    return res.status(400).json({ error: 'Plan o medio de pago inválido.' });
  }

  const info = db.prepare(`
    INSERT INTO payments (user_id, plan, metodo, status, monto) VALUES (?, ?, ?, 'simulado_ok', ?)
  `).run(req.user.id, plan, metodo, mp.PRECIOS[plan] || null);

  db.prepare(`UPDATE users SET cuota_status = 'activo' WHERE id = ?`).run(req.user.id);

  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(info.lastInsertRowid);
  await emitirFacturaYEnviar(payment).catch(() => { /* no debe romper la confirmación del pago */ });

  res.json({ ok: true });
});

router.get('/mp/config', (req, res) => {
  res.json({
    configured: mp.isConfigured(),
    precios: mp.PRECIOS,
    precios_confirmados: mp.PRECIOS_CONFIRMADOS,
  });
});

router.post('/mp/create-preference', requireLogin, async (req, res) => {
  if (!mp.isConfigured()) {
    return res.status(503).json({ error: 'Mercado Pago no está configurado en este servidor todavía.' });
  }
  const { plan } = req.body || {};
  if (!PLANES_VALIDOS.includes(plan)) {
    return res.status(400).json({ error: 'Plan inválido.' });
  }
  const unitPrice = mp.PRECIOS[plan];
  const info = db.prepare(`
    INSERT INTO payments (user_id, plan, metodo, status, monto) VALUES (?, ?, 'mercadopago', 'mp_pendiente', ?)
  `).run(req.user.id, plan, unitPrice);
  const paymentRowId = info.lastInsertRowid;

  try {
    const pref = await mp.createPreference({
      title: `Cuota de socio (${plan}) — Club Social y Deportivo Presidente Derqui`,
      unitPrice,
      externalReference: paymentRowId,
      payerEmail: req.user.email,
    });
    db.prepare('UPDATE payments SET mp_preference_id = ? WHERE id = ?').run(pref.id, paymentRowId);
    res.json({ init_point: pref.init_point, sandbox_init_point: pref.sandbox_init_point });
  } catch (e) {
    db.prepare("UPDATE payments SET status = 'mp_error' WHERE id = ?").run(paymentRowId);
    res.status(502).json({ error: e.message });
  }
});

async function confirmMpPaymentById(mpPaymentId) {
  const mpPayment = await mp.getPayment(mpPaymentId);
  const paymentRowId = Number(mpPayment.external_reference);
  const row = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentRowId);
  if (!row) return null;

  if (mpPayment.status === 'approved') {
    db.prepare("UPDATE payments SET status = 'mp_aprobado', mp_payment_id = ? WHERE id = ?").run(String(mpPayment.id), row.id);
    db.prepare("UPDATE users SET cuota_status = 'activo' WHERE id = ?").run(row.user_id);
    const updated = db.prepare('SELECT * FROM payments WHERE id = ?').get(row.id);
    await emitirFacturaYEnviar(updated).catch(() => { /* la emisión de factura no debe romper la confirmación del pago */ });
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(row.id);
  }
  const estado = `mp_${mpPayment.status}`;
  db.prepare('UPDATE payments SET status = ?, mp_payment_id = ? WHERE id = ?').run(estado, String(mpPayment.id), row.id);
  return db.prepare('SELECT * FROM payments WHERE id = ?').get(row.id);
}

// El socio vuelve del checkout de Mercado Pago con ?payment_id=...&status=... en la URL.
// Confirmamos acá mismo (verificando contra la API de Mercado Pago, nunca confiando en
// el query string) en vez de depender solo del webhook, que necesita una URL pública
// y no llega si el club todavía corre esto en localhost.
router.post('/mp/confirm', requireLogin, async (req, res) => {
  const { payment_id } = req.body || {};
  if (!payment_id) return res.status(400).json({ error: 'Falta payment_id.' });
  try {
    const updated = await confirmMpPaymentById(payment_id);
    if (!updated || updated.user_id !== req.user.id) {
      return res.status(404).json({ error: 'Pago no encontrado.' });
    }
    res.json({ payment: updated });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

router.post('/mp/webhook', async (req, res) => {
  try {
    const paymentId = req.query['data.id'] || (req.body && req.body.data && req.body.data.id);
    const topic = req.query.type || req.body.type;
    if (topic === 'payment' && paymentId) {
      await confirmMpPaymentById(paymentId);
    }
  } catch (e) {
    // Mercado Pago reintenta webhooks fallidos; no hace falta loggear más acá.
  }
  res.sendStatus(200);
});

router.get('/', requireRole('superadmin'), (req, res) => {
  const rows = db.prepare(`
    SELECT payments.*, users.nombre, users.apellido, users.email
    FROM payments JOIN users ON users.id = payments.user_id
    ORDER BY payments.created_at DESC
  `).all();
  res.json({ payments: rows });
});

router.get('/mine', requireLogin, (req, res) => {
  const rows = db.prepare(`
    SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC
  `).all(req.user.id);
  res.json({ payments: rows });
});

// El PDF solo lo puede bajar el socio dueño del pago o un superadmin —
// nunca otro socio ni prensa, que no tiene por qué ver datos de pagos.
router.get('/:id/comprobante', requireLogin, (req, res) => {
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
  if (!payment || !payment.factura_pdf_path) {
    return res.status(404).json({ error: 'No hay comprobante disponible para este pago.' });
  }
  if (payment.user_id !== req.user.id && req.user.role !== 'superadmin') {
    return res.status(403).json({ error: 'No tenés permiso para ver este comprobante.' });
  }
  if (!fs.existsSync(payment.factura_pdf_path)) {
    return res.status(404).json({ error: 'El archivo del comprobante ya no está disponible.' });
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="comprobante-pago-${payment.id}.pdf"`);
  res.sendFile(payment.factura_pdf_path);
});

module.exports = router;
