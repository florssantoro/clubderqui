const fs = require('fs');
const Afip = require('@afipsdk/afip.js');

// Facturación electrónica AFIP (wsfev1). Requiere que el club esté inscripto
// para Facturación Electrónica y tenga un certificado digital dado de alta
// en AFIP para ese servicio — eso lo gestiona el club/contador, no algo que
// se resuelva con código. Ver README.md, sección "Facturación electrónica (AFIP)".
function isConfigured() {
  return !!(process.env.AFIP_CUIT && process.env.AFIP_CERT_PATH && process.env.AFIP_KEY_PATH);
}

function getClient() {
  return new Afip({
    CUIT: Number(process.env.AFIP_CUIT),
    cert: fs.readFileSync(process.env.AFIP_CERT_PATH, 'utf8'),
    key: fs.readFileSync(process.env.AFIP_KEY_PATH, 'utf8'),
    production: process.env.AFIP_PRODUCTION === 'true',
  });
}

function yyyymmdd(date) {
  return Number(date.toISOString().slice(0, 10).replace(/-/g, ''));
}

// Emite un comprobante en AFIP y devuelve el CAE real. Por defecto Factura C
// (código 11 de AFIP), la que suele corresponder a una entidad sin fines de
// lucro/exenta como un club social y deportivo; es configurable por si el
// club factura bajo otra condición (AFIP_TIPO_COMPROBANTE).
async function emitirFactura({ montoTotal }) {
  if (!isConfigured()) {
    throw new Error('AFIP no está configurado (falta AFIP_CUIT, AFIP_CERT_PATH o AFIP_KEY_PATH).');
  }
  const afip = getClient();
  const ptoVta = Number(process.env.AFIP_PUNTO_VENTA) || 1;
  const cbteTipo = Number(process.env.AFIP_TIPO_COMPROBANTE) || 11;
  const hoy = yyyymmdd(new Date());

  const data = {
    CantReg: 1,
    PtoVta: ptoVta,
    CbteTipo: cbteTipo,
    Concepto: 2, // Servicios
    DocTipo: 99, // Consumidor final sin identificar (el socio no carga CUIT/DNI para esto)
    DocNro: 0,
    CbteFch: hoy,
    FchServDesde: hoy,
    FchServHasta: hoy,
    FchVtoPago: hoy,
    ImpTotal: montoTotal,
    ImpTotConc: 0,
    ImpNeto: montoTotal,
    ImpOpEx: 0,
    ImpIVA: 0,
    ImpTrib: 0,
    MonId: 'PES',
    MonCotiz: 1,
  };

  const result = await afip.ElectronicBilling.createNextVoucher(data);
  return {
    cae: result.CAE,
    caeVencimiento: result.CAEFchVto,
    numero: result.voucherNumber,
    puntoVenta: ptoVta,
    tipoComprobante: cbteTipo,
    cuitEmisor: process.env.AFIP_CUIT,
  };
}

// QR obligatorio en todo comprobante electrónico desde la RG 4892 de AFIP.
// Formato: https://www.afip.gob.ar/fe/qr/?p=<JSON codificado en base64>
function buildQrUrl({ cae, fecha, puntoVenta, tipoComprobante, numero, montoTotal, cuitEmisor }) {
  const payload = {
    ver: 1,
    fecha: fecha || new Date().toISOString().slice(0, 10),
    cuit: Number(cuitEmisor),
    ptoVta: puntoVenta,
    tipoCmp: tipoComprobante,
    nroCmp: numero,
    importe: montoTotal,
    moneda: 'PES',
    ctz: 1,
    tipoDocRec: 99,
    nroDocRec: 0,
    tipoCodAut: 'E',
    codAut: Number(cae),
  };
  const base64 = Buffer.from(JSON.stringify(payload)).toString('base64');
  return `https://www.afip.gob.ar/fe/qr/?p=${base64}`;
}

module.exports = { isConfigured, emitirFactura, buildQrUrl };
