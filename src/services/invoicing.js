const db = require('../db');
const afip = require('./afip');
const mailer = require('./mailer');
const { buildPdf } = require('./receipt');

// Se dispara cuando un pago queda aprobado (Mercado Pago real o el modo
// simulado). Intenta emitir una factura AFIP real si está configurada; si no,
// arma un recibo sin validez fiscal, claramente aclarado como tal. El email
// nunca se pierde aunque no haya SMTP configurado: ver services/mailer.js.
async function emitirFacturaYEnviar(payment) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payment.user_id);
  if (!user) return { emitted: false, reason: 'user_not_found' };

  let factura = null;
  if (afip.isConfigured()) {
    try {
      factura = await afip.emitirFactura({ montoTotal: payment.monto || 0 });
      db.prepare('UPDATE payments SET factura_cae = ?, factura_numero = ? WHERE id = ?')
        .run(factura.cae, String(factura.numero), payment.id);
    } catch (e) {
      // Si AFIP rechaza o no responde, seguimos y mandamos un recibo simple:
      // el socio no se tiene que quedar sin ningún comprobante por esto.
      factura = null;
    }
  }

  const pdfBuffer = await buildPdf({ user, payment, factura });
  const asunto = factura
    ? `Factura de tu cuota — Club Presidente Derqui`
    : `Recibo de tu pago — Club Presidente Derqui`;
  const html = `
    <p>Hola ${user.nombre},</p>
    <p>Adjuntamos el ${factura ? 'comprobante fiscal (factura)' : 'recibo'} de tu pago de cuota (plan ${payment.plan}).</p>
    <p>Gracias por ser parte del Club Presidente Derqui.</p>
  `;
  const result = await mailer.sendMail({
    to: user.email,
    subject: asunto,
    html,
    attachments: [{ filename: factura ? 'factura.pdf' : 'recibo.pdf', content: pdfBuffer }],
  });

  db.prepare('UPDATE payments SET invoice_email_sent = ? WHERE id = ?').run(result.sent ? 1 : 0, payment.id);
  return { emitted: true, factura: !!factura, email: result };
}

module.exports = { emitirFacturaYEnviar };
