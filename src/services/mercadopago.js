const MP_API = 'https://api.mercadopago.com';

function isConfigured() {
  return !!process.env.MP_ACCESS_TOKEN;
}

function publicBaseUrl() {
  return process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
}

async function createPreference({ title, unitPrice, externalReference, payerEmail }) {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) throw new Error('Mercado Pago no está configurado (falta MP_ACCESS_TOKEN).');

  const base = publicBaseUrl();
  const body = {
    items: [{ title, quantity: 1, currency_id: 'ARS', unit_price: unitPrice }],
    payer: payerEmail ? { email: payerEmail } : undefined,
    external_reference: String(externalReference),
    back_urls: {
      success: `${base}/#perfil`,
      failure: `${base}/#perfil`,
      pending: `${base}/#perfil`,
    },
    auto_return: 'approved',
    notification_url: `${base}/api/payments/mp/webhook`,
  };

  const resp = await fetch(`${MP_API}/checkout/preferences`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.message || 'Mercado Pago rechazó la creación de la preferencia de pago.');
  }
  return json;
}

async function getPayment(paymentId) {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) throw new Error('Mercado Pago no está configurado (falta MP_ACCESS_TOKEN).');
  const resp = await fetch(`${MP_API}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.message || 'No se pudo consultar el pago en Mercado Pago.');
  }
  return json;
}

// Precios de referencia: NO hay ningún arancel publicado en el sitio real del club
// (se buscó explícitamente en la auditoría de contenido y no existe). Estos valores
// son un placeholder editable por variable de entorno hasta que tesorería defina el
// monto real — se exponen tal cual al front para que se muestren como "a confirmar".
const PRECIOS = {
  individual: Number(process.env.MP_PRECIO_INDIVIDUAL) || 5000,
  familiar: Number(process.env.MP_PRECIO_FAMILIAR) || 9000,
};
const PRECIOS_CONFIRMADOS = !!(process.env.MP_PRECIO_INDIVIDUAL && process.env.MP_PRECIO_FAMILIAR);

module.exports = { isConfigured, createPreference, getPayment, PRECIOS, PRECIOS_CONFIRMADOS, publicBaseUrl };
