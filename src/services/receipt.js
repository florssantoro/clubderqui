const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const afip = require('./afip');

// Arma el PDF que se le manda al socio: una FACTURA real (con CAE y QR de AFIP)
// si la facturación electrónica está configurada y se pudo emitir, o un RECIBO
// simple (sin validez fiscal, aclarado como tal) si no. Nunca se etiqueta un
// recibo como "factura": eso sería mentirle al socio sobre su validez legal.
async function buildPdf({ user, payment, factura }) {
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const fecha = new Date(payment.created_at || Date.now()).toLocaleDateString('es-AR');
  const monto = payment.monto != null ? payment.monto : '';

  doc.fontSize(16).text('Club Social y Deportivo Presidente Derqui', { align: 'left' });
  doc.fontSize(10).fillColor('#555').text('Dorrego Manuel 866, Presidente Derqui.');
  doc.moveDown(1.5);

  if (factura) {
    const tipoNombre = { 1: 'A', 6: 'B', 11: 'C' }[factura.tipoComprobante] || factura.tipoComprobante;
    doc.fillColor('#000').fontSize(16).text(`FACTURA ${tipoNombre}`, { align: 'right' });
    doc.fontSize(11).text(`Punto de venta ${String(factura.puntoVenta).padStart(4, '0')} — Nº ${String(factura.numero).padStart(8, '0')}`, { align: 'right' });
  } else {
    doc.fillColor('#000').fontSize(16).text('RECIBO DE PAGO', { align: 'right' });
    doc.fontSize(9).fillColor('#a00').text('Este comprobante no reemplaza una factura fiscal AFIP.', { align: 'right' });
  }
  doc.moveDown(1.5).fillColor('#000').fontSize(11);

  doc.text(`Fecha: ${fecha}`);
  doc.text(`Socio: ${user.nombre} ${user.apellido}`);
  doc.text(`Email: ${user.email}`);
  doc.moveDown(0.5);
  doc.text(`Concepto: Cuota de socio — plan ${payment.plan}`);
  doc.text(`Medio de pago: ${payment.metodo}`);
  if (monto !== '') doc.text(`Monto: $${Number(monto).toLocaleString('es-AR')}`);

  if (factura) {
    doc.moveDown(0.8);
    doc.text(`CAE: ${factura.cae}`);
    doc.text(`Vencimiento CAE: ${factura.caeVencimiento}`);

    const qrUrl = afip.buildQrUrl({
      cae: factura.cae,
      puntoVenta: factura.puntoVenta,
      tipoComprobante: factura.tipoComprobante,
      numero: factura.numero,
      montoTotal: monto || 0,
      cuitEmisor: factura.cuitEmisor,
    });
    const qrDataUrl = await QRCode.toDataURL(qrUrl, { margin: 1, width: 140 });
    const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');
    doc.moveDown(1);
    doc.image(qrBuffer, { width: 110 });
    doc.fontSize(8).fillColor('#777').text('Código QR exigido por AFIP (RG 4892) para validar este comprobante.');
  }

  doc.end();
  return done;
}

module.exports = { buildPdf };
