const fs = require('fs');
const path = require('path');
const db = require('../db');
const afip = require('./afip');
const mailer = require('./mailer');
const { buildPdf } = require('./receipt');

function getComprobantesDir() {
  return process.env.CLUBDERQUI_COMPROBANTES_DIR || path.join(__dirname, '..', '..', 'data', 'comprobantes');
}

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

  const comprobantesDir = getComprobantesDir();
  if (!fs.existsSync(comprobantesDir)) fs.mkdirSync(comprobantesDir, { recursive: true });
  const pdfPath = path.join(comprobantesDir, `pago-${payment.id}.pdf`);
  fs.writeFileSync(pdfPath, pdfBuffer);
  db.prepare('UPDATE payments SET factura_pdf_path = ? WHERE id = ?').run(pdfPath, payment.id);

  const asunto = factura
    ? `Factura de tu cuota — Club Social y Deportivo Presidente Derqui`
    : `Recibo de tu pago — Club Social y Deportivo Presidente Derqui`;
  const html = `
    <p>Hola ${user.nombre},</p>
    <p>Adjuntamos el ${factura ? 'comprobante fiscal (factura)' : 'recibo'} de tu pago de cuota (plan ${payment.plan}).</p>
    <p>Gracias por ser parte del Club Social y Deportivo Presidente Derqui.</p>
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
