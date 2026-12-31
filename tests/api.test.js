// Pruebas de humo sobre la API, sin navegador: solo HTTP.
// Corren contra una base de datos propia y descartable (nunca la de uso real).
// Uso: npm test

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const TEST_DB = path.join(__dirname, '..', 'data', 'test.db');
const TEST_OUTBOX = path.join(__dirname, '..', 'data', 'test-outbox');
const TEST_COMPROBANTES = path.join(__dirname, '..', 'data', 'test-comprobantes');
fs.rmSync(TEST_DB, { force: true });
fs.rmSync(TEST_OUTBOX, { force: true, recursive: true });
fs.rmSync(TEST_COMPROBANTES, { force: true, recursive: true });
process.env.CLUBDERQUI_DB_FILE = TEST_DB;
process.env.CLUBDERQUI_OUTBOX_DIR = TEST_OUTBOX;
process.env.CLUBDERQUI_COMPROBANTES_DIR = TEST_COMPROBANTES;
process.env.SESSION_SECRET = 'test-secret';

const app = require('../src/server');
const db = require('../src/db');

let server;
let baseUrl;

test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(TEST_DB, { force: true });
  fs.rmSync(TEST_OUTBOX, { force: true, recursive: true });
  fs.rmSync(TEST_COMPROBANTES, { force: true, recursive: true });
});

// Mini cliente con cookie jar propio, porque fetch de Node no guarda cookies solo.
function makeClient() {
  let cookie = '';
  async function request(method, path, body) {
    const res = await fetch(baseUrl + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    let data = null;
    try { data = await res.json(); } catch { /* sin cuerpo JSON */ }
    return { status: res.status, body: data };
  }
  return {
    get: (p) => request('GET', p),
    post: (p, b) => request('POST', p, b),
    put: (p, b) => request('PUT', p, b),
    patch: (p, b) => request('PATCH', p, b),
    del: (p) => request('DELETE', p),
  };
}

function makeSuperadmin(email) {
  const client = makeClient();
  return (async () => {
    const reg = await client.post('/api/auth/register', {
      nombre: 'Admin', apellido: 'Test', email, password: 'claveSegura1',
    });
    assert.equal(reg.status, 201);
    db.prepare("UPDATE users SET role = 'superadmin' WHERE email = ?").run(email);
    return client;
  })();
}

test('registro + login básico', async () => {
  const client = makeClient();
  const reg = await client.post('/api/auth/register', {
    nombre: 'Lucía', apellido: 'Gómez', email: 'lucia@test.com', password: 'clave1234',
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.role, 'socio');
  assert.equal(reg.body.user.cuota_status, 'pendiente');

  const me = await client.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'lucia@test.com');
});

test('registro rechaza email inválido y email duplicado', async () => {
  const client = makeClient();
  const bad = await client.post('/api/auth/register', {
    nombre: 'X', apellido: 'Y', email: 'no-es-email', password: 'clave1234',
  });
  assert.equal(bad.status, 400);

  await client.post('/api/auth/register', {
    nombre: 'Dup', apellido: 'Licado', email: 'dup@test.com', password: 'clave1234',
  });
  const dup = await client.post('/api/auth/register', {
    nombre: 'Otro', apellido: 'Mas', email: 'dup@test.com', password: 'clave1234',
  });
  assert.equal(dup.status, 409);
});

test('registro rechaza contraseña demasiado corta', async () => {
  const client = makeClient();
  const r = await client.post('/api/auth/register', {
    nombre: 'Corta', apellido: 'Clave', email: 'claveCorta@test.com', password: 'abc',
  });
  assert.equal(r.status, 400);
});

test('login con contraseña incorrecta falla, y se frena tras muchos intentos', async () => {
  const client = makeClient();
  await client.post('/api/auth/register', {
    nombre: 'Rate', apellido: 'Limit', email: 'ratelimit@test.com', password: 'claveBuena1',
  });
  await client.post('/api/auth/logout');

  for (let i = 0; i < 8; i++) {
    const r = await client.post('/api/auth/login', { email: 'ratelimit@test.com', password: 'mala' + i });
    assert.equal(r.status, 401);
  }
  const blocked = await client.post('/api/auth/login', { email: 'ratelimit@test.com', password: 'claveBuena1' });
  assert.equal(blocked.status, 429);
});

test('rutas de administración rechazan a quien no está logueado o no tiene el rol', async () => {
  const anon = makeClient();
  assert.equal((await anon.get('/api/members')).status, 401);
  assert.equal((await anon.post('/api/news', { title: 'x', body: 'y' })).status, 401);

  const socio = makeClient();
  await socio.post('/api/auth/register', {
    nombre: 'Socio', apellido: 'Normal', email: 'socionormal@test.com', password: 'clave1234',
  });
  assert.equal((await socio.get('/api/members')).status, 403);
  assert.equal((await socio.post('/api/fixtures', { deporte: 'x', rival: 'y', fecha: '2026-01-01', hora: '10:00' })).status, 403);
});

test('superadmin puede cargar socios, el último superadmin no se puede borrar ni degradar', async () => {
  const admin = await makeSuperadmin('super1@test.com');

  const created = await admin.post('/api/members', {
    nombre: 'Nuevo', apellido: 'Socio', email: 'nuevosocio@test.com',
  });
  assert.equal(created.status, 201);
  assert.ok(created.body.temp_password);

  const me = await admin.get('/api/auth/me');
  const selfId = me.body.user.id;

  const selfDelete = await admin.del(`/api/members/${selfId}`);
  assert.equal(selfDelete.status, 400);

  const demote = await admin.patch(`/api/members/${selfId}`, { role: 'socio' });
  assert.equal(demote.status, 400);
});

test('importación por CSV: crea válidos y reporta los que se saltean', async () => {
  const admin = await makeSuperadmin('super2@test.com');
  const result = await admin.post('/api/members/bulk-import', {
    members: [
      { nombre: 'Ana', apellido: 'Lopez', email: 'ana.import@test.com', telefono: '123' },
      { nombre: 'Malo', apellido: '', email: 'sinapellido@test.com', telefono: '' },
      { nombre: 'Repe', apellido: 'Tido', email: 'ana.import@test.com', telefono: '' },
    ],
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.created.length, 1);
  assert.equal(result.body.skipped.length, 2);
});

test('cambiar la propia contraseña funciona y la vieja deja de servir', async () => {
  const client = makeClient();
  await client.post('/api/auth/register', {
    nombre: 'Cambia', apellido: 'Clave', email: 'cambiaclave@test.com', password: 'viejaClave1',
  });
  const wrong = await client.post('/api/auth/change-password', { current_password: 'mala', new_password: 'nuevaClave1' });
  assert.equal(wrong.status, 401);

  const ok = await client.post('/api/auth/change-password', { current_password: 'viejaClave1', new_password: 'nuevaClave1' });
  assert.equal(ok.status, 200);

  await client.post('/api/auth/logout');
  const oldLogin = await client.post('/api/auth/login', { email: 'cambiaclave@test.com', password: 'viejaClave1' });
  assert.equal(oldLogin.status, 401);
  const newLogin = await client.post('/api/auth/login', { email: 'cambiaclave@test.com', password: 'nuevaClave1' });
  assert.equal(newLogin.status, 200);
});

test('prensa puede publicar/editar/borrar noticias pero no fixtures', async () => {
  const admin = await makeSuperadmin('super3@test.com');
  const press = await admin.post('/api/members', {
    nombre: 'Prensa', apellido: 'CM', email: 'prensatest@test.com', role: 'prensa',
  });
  const tempPassword = press.body.temp_password;

  const pressClient = makeClient();
  const login = await pressClient.post('/api/auth/login', { email: 'prensatest@test.com', password: tempPassword });
  assert.equal(login.status, 200);

  const created = await pressClient.post('/api/news', { title: 'Primera', body: 'Contenido' });
  assert.equal(created.status, 201);
  const newsId = created.body.news.id;

  const edited = await pressClient.put(`/api/news/${newsId}`, { title: 'Editada', body: 'Contenido nuevo' });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.news.title, 'Editada');

  assert.equal((await pressClient.post('/api/fixtures', { deporte: 'x', rival: 'y', fecha: '2026-01-01', hora: '10:00' })).status, 403);

  const deleted = await pressClient.del(`/api/news/${newsId}`);
  assert.equal(deleted.status, 200);
});

test('inscripción y baja a una actividad', async () => {
  const admin = await makeSuperadmin('super4@test.com');
  const act = await admin.post('/api/activities', { nombre: 'Natación de prueba', descripcion: 'x' });
  assert.equal(act.status, 201);
  const actId = act.body.activity.id;

  const socio = makeClient();
  await socio.post('/api/auth/register', {
    nombre: 'Inscripto', apellido: 'Test', email: 'inscripto@test.com', password: 'clave1234',
  });
  assert.equal((await socio.post(`/api/activities/${actId}/enroll`)).status, 200);

  let list = await socio.get('/api/activities');
  assert.equal(list.body.activities.find(a => a.id === actId).enrolled, true);

  assert.equal((await socio.del(`/api/activities/${actId}/enroll`)).status, 200);
  list = await socio.get('/api/activities');
  assert.equal(list.body.activities.find(a => a.id === actId).enrolled, false);
});

test('Mercado Pago: sin MP_ACCESS_TOKEN, la app lo informa y no permite crear preferencia', async () => {
  const socio = makeClient();
  await socio.post('/api/auth/register', { nombre: 'Pag', apellido: 'Ador', email: 'mptest1@test.com', password: 'clave1234' });

  const config = await socio.get('/api/payments/mp/config');
  assert.equal(config.body.configured, false);

  const pref = await socio.post('/api/payments/mp/create-preference', { plan: 'individual' });
  assert.equal(pref.status, 503);
});

test('Mercado Pago: con token configurado, crea preferencia y el webhook confirma el pago (fetch simulado)', async () => {
  const socio = makeClient();
  await socio.post('/api/auth/register', { nombre: 'Pag', apellido: 'Ador2', email: 'mptest2@test.com', password: 'clave1234' });

  process.env.MP_ACCESS_TOKEN = 'TEST-fake-token';
  const originalFetch = global.fetch;
  let lastPreferenceBody = null;
  global.fetch = async (url, opts) => {
    if (String(url).includes('/checkout/preferences')) {
      lastPreferenceBody = JSON.parse(opts.body);
      return { ok: true, json: async () => ({ id: 'pref-123', init_point: 'https://mp.example/checkout/pref-123' }) };
    }
    if (String(url).includes('/v1/payments/')) {
      return { ok: true, json: async () => ({ id: 'mp-pay-999', status: 'approved', external_reference: lastPreferenceBody.external_reference }) };
    }
    return originalFetch(url, opts);
  };

  try {
    const pref = await socio.post('/api/payments/mp/create-preference', { plan: 'individual' });
    assert.equal(pref.status, 200);
    assert.equal(pref.body.init_point, 'https://mp.example/checkout/pref-123');
    assert.equal(lastPreferenceBody.external_reference, String(lastPreferenceBody.external_reference));

    const confirmed = await socio.post('/api/payments/mp/confirm', { payment_id: 'mp-pay-999' });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.body.payment.status, 'mp_aprobado');

    const me = await socio.get('/api/auth/me');
    assert.equal(me.body.user.cuota_status, 'activo');
  } finally {
    global.fetch = originalFetch;
    delete process.env.MP_ACCESS_TOKEN;
  }
});

test('staff por actividad: alta, listado público y permisos', async () => {
  const admin = await makeSuperadmin('super5@test.com');
  const act = await admin.post('/api/activities', {
    nombre: 'Rugby de prueba', horario: 'Sábados 10 a 12', telefono_contacto: '011-0000', imagen_url: 'https://x/foto.jpg',
  });
  const actId = act.body.activity.id;
  assert.equal(act.body.activity.horario, 'Sábados 10 a 12');

  const socio = makeClient();
  assert.equal((await socio.post(`/api/activities/${actId}/staff`, { nombre: 'Alguien' })).status, 401);

  const created = await admin.post(`/api/activities/${actId}/staff`, { nombre: 'Juan Coach', cargo: 'Entrenador', telefono: '011-1111' });
  assert.equal(created.status, 201);
  const staffId = created.body.staff.id;

  const publicView = await socio.get(`/api/activities/${actId}/staff`);
  assert.equal(publicView.status, 200);
  assert.equal(publicView.body.staff.length, 1);
  assert.equal(publicView.body.staff[0].nombre, 'Juan Coach');

  assert.equal((await socio.del(`/api/activities/staff/${staffId}`)).status, 401);
  assert.equal((await admin.del(`/api/activities/staff/${staffId}`)).status, 200);
  const afterDelete = await socio.get(`/api/activities/${actId}/staff`);
  assert.equal(afterDelete.body.staff.length, 0);
});

test('pago simulado activa la cuota', async () => {
  const socio = makeClient();
  await socio.post('/api/auth/register', {
    nombre: 'Paga', apellido: 'Cuota', email: 'pagacuota@test.com', password: 'clave1234',
  });
  const before = await socio.get('/api/auth/me');
  assert.equal(before.body.user.cuota_status, 'pendiente');

  const pay = await socio.post('/api/payments/simulate', { plan: 'individual', metodo: 'mercadopago' });
  assert.equal(pay.status, 200);

  const after = await socio.get('/api/auth/me');
  assert.equal(after.body.user.cuota_status, 'activo');
});

test('al aprobarse un pago se genera un recibo PDF y se "envía" por email (sin AFIP/SMTP configurados, queda en el outbox local)', async () => {
  const admin = await makeSuperadmin('super6@test.com');
  const socio = makeClient();
  await socio.post('/api/auth/register', {
    nombre: 'Rec', apellido: 'Ibo', email: 'recibo@test.com', password: 'clave1234',
  });

  await socio.post('/api/payments/simulate', { plan: 'familiar', metodo: 'transferencia' });

  const payments = await admin.get('/api/payments');
  const row = payments.body.payments.find(p => p.email === 'recibo@test.com');
  assert.ok(row, 'el pago debería listarse para el admin');
  assert.equal(row.factura_cae, null, 'sin AFIP configurado no debería haber CAE');
  assert.equal(row.invoice_email_sent, 0, 'sin SMTP configurado, no se manda un email real');

  const allFiles = fs.readdirSync(TEST_OUTBOX).filter(f => f.includes('recibo@test.com'));
  const htmlFiles = allFiles.filter(f => f.endsWith('.html'));
  const pdfFiles = allFiles.filter(f => f.endsWith('.pdf'));
  assert.equal(htmlFiles.length, 1, 'el email debería quedar guardado en el outbox local');
  assert.equal(pdfFiles.length, 1, 'el recibo en PDF debería quedar adjunto en el outbox local');
  const html = fs.readFileSync(path.join(TEST_OUTBOX, htmlFiles[0]), 'utf8');
  assert.match(html, /Recibo de tu pago/);
  const pdfBytes = fs.readFileSync(path.join(TEST_OUTBOX, pdfFiles[0]));
  assert.equal(pdfBytes.subarray(0, 4).toString(), '%PDF', 'el adjunto debería ser un PDF real');

  const mine = await socio.get('/api/payments/mine');
  assert.equal(mine.status, 200);
  assert.equal(mine.body.payments.length, 1);
  assert.ok(mine.body.payments[0].factura_pdf_path, 'el comprobante debería quedar guardado en disco, no solo mandado');

  const paymentId = row.id;
  const comprobantesDir = path.join(__dirname, '..', 'data', 'test-comprobantes');
  assert.ok(fs.existsSync(path.join(comprobantesDir, `pago-${paymentId}.pdf`)), 'el PDF debería existir en la carpeta de comprobantes');

  const ownDownload = await socio.get(`/api/payments/${paymentId}/comprobante`);
  assert.equal(ownDownload.status, 200, 'el dueño del pago debería poder descargar su comprobante');

  const adminDownload = await admin.get(`/api/payments/${paymentId}/comprobante`);
  assert.equal(adminDownload.status, 200, 'un superadmin también debería poder verlo');

  const otroSocio = makeClient();
  await otroSocio.post('/api/auth/register', {
    nombre: 'Otro', apellido: 'Socio', email: 'otro-socio@test.com', password: 'clave1234',
  });
  const ajenoDownload = await otroSocio.get(`/api/payments/${paymentId}/comprobante`);
  assert.equal(ajenoDownload.status, 403, 'otro socio no debería poder ver el comprobante ajeno');

  const anonimo = makeClient();
  const sinLogin = await anonimo.get(`/api/payments/${paymentId}/comprobante`);
  assert.equal(sinLogin.status, 401, 'sin sesión no se debería poder descargar ningún comprobante');
});

test('pago simulado rechaza plan o medio inválido', async () => {
  const socio = makeClient();
  await socio.post('/api/auth/register', {
    nombre: 'Pago', apellido: 'Invalido', email: 'pagoinvalido@test.com', password: 'clave1234',
  });
  const bad = await socio.post('/api/payments/simulate', { plan: 'oro-24-kilates', metodo: 'mercadopago' });
  assert.equal(bad.status, 400);
});

test('cabeceras de seguridad básicas están presentes', async () => {
  const res = await fetch(baseUrl + '/');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('recuperar contraseña: pide el enlace por email y lo usa para elegir una nueva', async () => {
  const socio = makeClient();
  await socio.post('/api/auth/register', {
    nombre: 'Olvido', apellido: 'Diza', email: 'olvido@test.com', password: 'clave-vieja',
  });

  const forgot = await socio.post('/api/auth/forgot-password', { email: 'olvido@test.com' });
  assert.equal(forgot.status, 200);
  assert.equal(forgot.body.ok, true);

  const htmlFiles = fs.readdirSync(TEST_OUTBOX).filter(f => f.includes('olvido@test.com') && f.endsWith('.html'));
  assert.equal(htmlFiles.length, 1, 'debería quedar guardado el email con el enlace de recuperación');
  const html = fs.readFileSync(path.join(TEST_OUTBOX, htmlFiles[0]), 'utf8');
  const match = html.match(/token=([a-f0-9]+)/);
  assert.ok(match, 'el email debería incluir el enlace con el token');
  const token = match[1];

  const badToken = await socio.post('/api/auth/reset-password', { token: 'no-es-el-token-correcto', password: 'clave-nueva' });
  assert.equal(badToken.status, 400, 'un token inventado no debería funcionar');

  const reset = await socio.post('/api/auth/reset-password', { token, password: 'clave-nueva' });
  assert.equal(reset.status, 200);

  const oldLogin = await makeClient().post('/api/auth/login', { email: 'olvido@test.com', password: 'clave-vieja' });
  assert.equal(oldLogin.status, 401, 'la contraseña vieja ya no debería servir');

  const newLogin = await makeClient().post('/api/auth/login', { email: 'olvido@test.com', password: 'clave-nueva' });
  assert.equal(newLogin.status, 200, 'la contraseña nueva sí debería funcionar');

  const reused = await makeClient().post('/api/auth/reset-password', { token, password: 'otra-mas' });
  assert.equal(reused.status, 400, 'el mismo token no debería poder usarse dos veces');
});

test('recuperar contraseña: no revela si el email existe o no', async () => {
  const anonimo = makeClient();
  const res = await anonimo.post('/api/auth/forgot-password', { email: 'no-existe-este-email@test.com' });
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true, 'la respuesta debería ser igual exista o no la cuenta');
});

test('en producción, arrancar sin SESSION_SECRET falla en vez de usar un secreto por defecto', () => {
  const { spawnSync } = require('node:child_process');
  const result = spawnSync(process.execPath, ['-e', "require('./src/server')"], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'production', SESSION_SECRET: '', CLUBDERQUI_DB_FILE: TEST_DB },
  });
  assert.notEqual(result.status, 0, 'el proceso debería fallar al arrancar');
  assert.match(result.stderr.toString(), /SESSION_SECRET/);
});
