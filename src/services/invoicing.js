// Facturación electrónica AFIP + envío por email: implementado en services/afip.js
// y services/mailer.js. Placeholder mínimo por ahora para no romper el flujo de pagos
// mientras se termina de cablear esa integración (ver tarea de facturación AFIP).
async function emitirFacturaYEnviar(payment) {
  return { emitted: false, reason: 'not_implemented_yet' };
}

module.exports = { emitirFacturaYEnviar };
