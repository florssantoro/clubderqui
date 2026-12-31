let currentUser = null;
let activitiesCache = [];
let membersCache = [];

const ICONS = {
  clock: '<svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  phone: '<svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5h3.3l1.4 4-2 1.6a12 12 0 0 0 6.2 6.2l1.6-2 4 1.4V19a2 2 0 0 1-2.2 2A16 16 0 0 1 3 6.7 2 2 0 0 1 5 4.5Z"/></svg>',
};

function renderMembersTable(members) {
  const tbody = document.querySelector('#admin-members-table tbody');
  tbody.innerHTML = members.map(m => `
    <tr>
      <td>${escapeHtml(m.nombre + ' ' + m.apellido)}</td>
      <td>${escapeHtml(m.email)}</td>
      <td>
        <select class="js-member-role" data-id="${m.id}" style="font-size:12px; padding:4px;">
          <option value="socio" ${m.role === 'socio' ? 'selected' : ''}>Socio</option>
          <option value="prensa" ${m.role === 'prensa' ? 'selected' : ''}>Prensa</option>
          <option value="superadmin" ${m.role === 'superadmin' ? 'selected' : ''}>Superadmin</option>
        </select>
      </td>
      <td>
        <button class="js-member-cuota ${m.cuota_status === 'activo' ? 'btn-secondary' : 'btn-enroll'}" data-id="${m.id}" data-current="${m.cuota_status}" style="font-size:12px; padding:5px 10px;">
          ${m.cuota_status === 'activo' ? 'Activa — marcar pendiente' : 'Pendiente — marcar activa'}
        </button>
      </td>
      <td>${formatDate(m.created_at)}</td>
      <td><button class="btn-danger js-member-delete" data-id="${m.id}" data-nombre="${escapeHtml(m.nombre + ' ' + m.apellido)}">Borrar</button></td>
    </tr>`).join('') || '<tr><td colspan="6" class="muted">No se encontraron socios.</td></tr>';

  document.getElementById('members-count').textContent =
    `${members.length} socio${members.length === 1 ? '' : 's'}${membersCache.length !== members.length ? ` de ${membersCache.length}` : ''}`;

  tbody.querySelectorAll('.js-member-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm(`¿Borrar la cuenta de ${btn.dataset.nombre}? Esta acción no se puede deshacer.`)) return;
      try {
        await api(`/members/${btn.dataset.id}`, { method: 'DELETE' });
        loadAdminTab('socios');
      } catch (e) {
        alert(e.message);
      }
    });
  });
  tbody.querySelectorAll('.js-member-role').forEach(sel => {
    sel.addEventListener('change', async () => {
      await api(`/members/${sel.dataset.id}`, { method: 'PATCH', body: { role: sel.value } });
      if (currentUser && Number(sel.dataset.id) === currentUser.id) {
        const data = await api('/auth/me');
        currentUser = data.user;
        renderAccountArea();
      }
      loadAdminTab('socios');
    });
  });
  tbody.querySelectorAll('.js-member-cuota').forEach(btn => {
    btn.addEventListener('click', async () => {
      const nuevo = btn.dataset.current === 'activo' ? 'pendiente' : 'activo';
      await api(`/members/${btn.dataset.id}`, { method: 'PATCH', body: { cuota_status: nuevo } });
      loadAdminTab('socios');
    });
  });
}

async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) throw new Error(data.error || ('Error ' + res.status));
  return data;
}

/* ---------- Account area / header ---------- */
function renderAccountArea() {
  const desktop = document.getElementById('account-area');
  const mobile = document.getElementById('account-area-mobile');
  const navAdmin = document.getElementById('nav-admin');
  const navAdminMobile = document.getElementById('nav-admin-mobile');

  if (currentUser) {
    const initials = escapeHtml(((currentUser.nombre[0] || '') + (currentUser.apellido[0] || '')).toUpperCase());
    desktop.innerHTML = `<a href="#perfil" class="account-link"><span class="avatar-sm">${initials}</span>Mi perfil</a>`;
    mobile.innerHTML = `<a href="#perfil" class="nav-link" data-hash="perfil" style="font-weight:700;">Mi perfil (${escapeHtml(currentUser.nombre)})</a>`;
    const isAdmin = currentUser.role === 'prensa' || currentUser.role === 'superadmin';
    navAdmin.classList.toggle('hidden-el', !isAdmin);
    navAdminMobile.classList.toggle('hidden-el', !isAdmin);
  } else {
    desktop.innerHTML = `<a href="#ingresar" class="btn-header">Ingresar</a>`;
    mobile.innerHTML = `<a href="#ingresar" class="nav-link" data-hash="ingresar" style="font-weight:700;">Ingresar</a>`;
    navAdmin.classList.add('hidden-el');
    navAdminMobile.classList.add('hidden-el');
  }
  desktop.style.display = 'flex';
}

async function refreshSession() {
  try {
    const data = await api('/auth/me');
    currentUser = data.user;
  } catch (e) {
    currentUser = null;
  }
  renderAccountArea();
}

/* ---------- Home ---------- */
async function renderHome() {
  const newsWrap = document.getElementById('home-news');
  try {
    const { news } = await api('/news');
    const latest = news.slice(0, 2);
    newsWrap.innerHTML = latest.map(n => `
      <div class="card">
        ${n.image_url ? `<img src="${n.image_url}" alt="">` : ''}
        <div class="card-body">
          <span class="muted">${formatDate(n.published_at)}</span>
          <h3>${escapeHtml(n.title)}</h3>
        </div>
      </div>`).join('') || '<p class="muted">Todavía no hay noticias cargadas.</p>';
  } catch (e) { newsWrap.innerHTML = '<p class="muted">No se pudieron cargar las noticias.</p>'; }
}

/* ---------- Noticias ---------- */
async function renderNoticias() {
  const wrap = document.getElementById('noticias-list');
  try {
    const { news } = await api('/news');
    wrap.innerHTML = news.map(n => `
      <div class="card">
        ${n.image_url ? `<img src="${n.image_url}" alt="" style="height:190px;">` : ''}
        <div class="card-body">
          <span class="muted">${formatDate(n.published_at)}${n.author_nombre ? ' · ' + escapeHtml(n.author_nombre) : ''}</span>
          <h3 style="font-size:17px;">${escapeHtml(n.title)}</h3>
          <p>${escapeHtml(n.body)}</p>
        </div>
      </div>`).join('') || '<p class="muted">Todavía no hay noticias cargadas.</p>';
  } catch (e) { wrap.innerHTML = '<p class="muted">No se pudieron cargar las noticias.</p>'; }
}

/* ---------- Eventos ---------- */
async function renderEventos() {
  const wrap = document.getElementById('events-list');
  try {
    const { events } = await api('/events');
    const items = events.slice().sort((a, b) => (a.fecha + (a.hora||'')).localeCompare(b.fecha + (b.hora||'')));

    wrap.innerHTML = items.map(it => {
      const d = new Date(it.fecha + 'T00:00:00');
      const day = String(d.getDate()).padStart(2, '0');
      const month = d.toLocaleDateString('es-AR', { month: 'short' }).toUpperCase().replace('.', '');
      return `<div class="event-row">
        <div class="event-date"><div class="day">${day}</div><div class="month">${month}</div></div>
        <div><p class="title">${escapeHtml(it.title)}</p><span class="muted">${it.hora || ''}${it.lugar ? ' · ' + escapeHtml(it.lugar) : ''}</span></div>
      </div>`;
    }).join('') || '<p class="muted">Todavía no hay eventos cargados.</p>';
  } catch (e) { wrap.innerHTML = '<p class="muted">No se pudieron cargar los eventos.</p>'; }
}

/* ---------- Fixtures (pestaña propia, fuera del Home) ---------- */
let fixturesCache = [];
let fixturesSportFilter = '';

async function renderFixturesPage() {
  const filterWrap = document.getElementById('fixtures-filter');
  const wrap = document.getElementById('fixtures-list');
  try {
    const { fixtures } = await api('/fixtures');
    fixturesCache = fixtures;

    const deportes = [...new Set(fixtures.map(f => f.deporte))].sort();
    filterWrap.innerHTML = ['', ...deportes].map(d => `
      <button type="button" class="sport-pill ${fixturesSportFilter === d ? 'active' : ''}" data-sport="${escapeHtml(d)}">${d ? escapeHtml(d) : 'Todos'}</button>
    `).join('');
    filterWrap.querySelectorAll('.sport-pill').forEach(btn => {
      btn.addEventListener('click', () => { fixturesSportFilter = btn.dataset.sport; renderFixturesList(); });
    });

    renderFixturesList();
  } catch (e) { wrap.innerHTML = '<p class="muted">No se pudieron cargar los fixtures.</p>'; }
}

function renderFixturesList() {
  const wrap = document.getElementById('fixtures-list');
  const items = fixturesCache
    .filter(f => !fixturesSportFilter || f.deporte === fixturesSportFilter)
    .slice()
    .sort((a, b) => (a.fecha + (a.hora||'')).localeCompare(b.fecha + (b.hora||'')));

  wrap.innerHTML = items.map(f => {
    const d = new Date(f.fecha + 'T00:00:00');
    const day = String(d.getDate()).padStart(2, '0');
    const month = d.toLocaleDateString('es-AR', { month: 'short' }).toUpperCase().replace('.', '');
    return `<div class="event-row">
      <div class="event-date"><div class="day">${day}</div><div class="month">${month}</div></div>
      <div>
        <p class="title">${escapeHtml(f.deporte)}: Club Derqui vs. ${escapeHtml(f.rival)}</p>
        <span class="muted">${f.hora || ''}${f.lugar ? ' · ' + escapeHtml(f.lugar) : ''}</span>
      </div>
      ${f.resultado ? `<span class="fixture-result">${escapeHtml(f.resultado)}</span>` : '<span class="fixture-pending">A jugarse</span>'}
    </div>`;
  }).join('') || '<p class="muted">Todavía no hay fixtures cargados para esta disciplina.</p>';
}

/* ---------- Deportes / actividades ---------- */
async function renderActivities() {
  const wrap = document.getElementById('activities-list');
  try {
    const { activities } = await api('/activities');
    activitiesCache = activities;
    wrap.innerHTML = activities.map(a => `
      <div class="activity-card">
        ${a.imagen_url ? `<img src="${escapeHtml(a.imagen_url)}" alt="${escapeHtml(a.nombre)}" class="activity-card-img">` : ''}
        <h3>${escapeHtml(a.nombre)}</h3>
        <p>${escapeHtml(a.descripcion || '')}</p>
        ${a.horario ? `<p class="muted meta-line">${ICONS.clock} ${escapeHtml(a.horario)}</p>` : ''}
        ${a.telefono_contacto ? `<p class="muted meta-line">${ICONS.phone} ${escapeHtml(a.telefono_contacto)}</p>` : ''}
        <span class="muted" style="display:block; margin:6px 0 10px; font-size:13px;">${a.inscriptos_count} inscripto${a.inscriptos_count === 1 ? '' : 's'}</span>
        <div class="activity-staff-mini" id="activity-staff-mini-${a.id}"></div>
        ${a.enrolled
          ? `<button onclick="unenroll(${a.id})" class="btn-secondary">Dar de baja</button>`
          : `<button onclick="enroll(${a.id})" class="btn-enroll">Inscribirme</button>`}
      </div>`).join('');
    activities.forEach(loadActivityStaffMini);
  } catch (e) { wrap.innerHTML = '<p class="muted">No se pudieron cargar las actividades.</p>'; }
}

async function loadActivityStaffMini(activity) {
  const box = document.getElementById(`activity-staff-mini-${activity.id}`);
  if (!box) return;
  try {
    const { staff } = await api(`/activities/${activity.id}/staff`);
    if (!staff.length) return;
    box.innerHTML = `<p class="muted" style="font-size:12px; margin-bottom:6px;">Staff</p>` + staff.map(s => `
      <div class="staff-mini-item">
        ${s.foto_url ? `<img src="${escapeHtml(s.foto_url)}" alt="${escapeHtml(s.nombre)}">` : `<span class="avatar-sm">${escapeHtml((s.nombre[0]||'').toUpperCase())}</span>`}
        <span>${escapeHtml(s.nombre)}${s.cargo ? ` — ${escapeHtml(s.cargo)}` : ''}</span>
      </div>`).join('');
  } catch (e) { /* silencioso: no bloquea la tarjeta de la actividad */ }
}

async function enroll(activityId) {
  if (!currentUser) { location.hash = 'ingresar'; return; }
  try {
    await api(`/activities/${activityId}/enroll`, { method: 'POST' });
    await renderActivities();
  } catch (e) { alert(e.message); }
}

async function unenroll(activityId) {
  if (!confirm('¿Dar de baja esta actividad?')) return;
  try {
    await api(`/activities/${activityId}/enroll`, { method: 'DELETE' });
    await renderActivities();
  } catch (e) { alert(e.message); }
}

/* ---------- Perfil ---------- */
async function renderPerfil() {
  const out = document.getElementById('perfil-logged-out');
  const inn = document.getElementById('perfil-logged-in');
  if (!currentUser) { out.classList.remove('hidden-el'); inn.classList.add('hidden-el'); return; }
  out.classList.add('hidden-el'); inn.classList.remove('hidden-el');

  document.getElementById('perfil-avatar').textContent = ((currentUser.nombre[0]||'') + (currentUser.apellido[0]||'')).toUpperCase();
  document.getElementById('perfil-nombre').textContent = currentUser.nombre + ' ' + currentUser.apellido;
  document.getElementById('perfil-email').textContent = currentUser.email;
  const rolePill = document.getElementById('perfil-role');
  rolePill.textContent = { socio: 'Socio', prensa: 'Prensa / CM', superadmin: 'Superadmin' }[currentUser.role] || currentUser.role;
  rolePill.className = 'role-pill role-' + currentUser.role;

  const estadoEl = document.getElementById('perfil-cuota-estado');
  const btn = document.getElementById('perfil-pagar-btn');
  if (currentUser.cuota_status === 'activo') {
    estadoEl.innerHTML = '<span class="stat-ok">Activa</span>';
    btn.style.display = 'none';
  } else {
    estadoEl.innerHTML = '<span class="stat-pending">Pendiente de pago</span>';
    btn.style.display = 'inline-block';
  }
  document.getElementById('perfil-desde').textContent = formatDate(currentUser.created_at);

  try {
    const { activities } = await api('/activities');
    const mine = activities.filter(a => a.enrolled);
    const actList = document.getElementById('perfil-actividades');
    actList.innerHTML = mine.length
      ? mine.map(a => `<li><span class="check">✓</span> ${escapeHtml(a.nombre)} <button onclick="unenroll(${a.id}).then(renderPerfil)" class="link-more" style="background:none;border:none;cursor:pointer;color:#dc2626;">Dar de baja</button></li>`).join('')
      : '<li style="color:#9ca3af;">Todavía no te inscribiste a ninguna actividad. <a href="#deportes" class="link-more">Ver actividades →</a></li>';
  } catch (e) { /* ignore */ }

  try {
    const { payments } = await api('/payments/mine');
    const list = document.getElementById('perfil-comprobantes');
    list.innerHTML = payments.length
      ? payments.map(p => `
        <li>
          ${formatDate(p.created_at)} — Plan ${escapeHtml(p.plan)}${p.monto != null ? ' — $' + Number(p.monto).toLocaleString('es-AR') : ''}
          ${p.factura_pdf_path
            ? `<a href="/api/payments/${p.id}/comprobante" target="_blank" class="link-more">${p.factura_cae ? 'Ver factura →' : 'Ver recibo →'}</a>`
            : '<span class="muted">Comprobante en camino…</span>'}
        </li>`).join('')
      : '<li style="color:#9ca3af;">Todavía no registrás pagos de cuota.</li>';
  } catch (e) { /* ignore */ }
}

/* ---------- Pagar cuota ---------- */
let mpConfig = { configured: false, precios: {}, precios_confirmados: false };

async function renderPagarCuota() {
  const out = document.getElementById('pagar-logged-out');
  const formWrap = document.getElementById('pagar-form-wrap');
  const success = document.getElementById('pagar-success');
  const confirming = document.getElementById('pagar-confirming');
  success.classList.add('hidden-el');
  confirming.classList.add('hidden-el');
  if (!currentUser) { out.classList.remove('hidden-el'); formWrap.classList.add('hidden-el'); return; }
  out.classList.add('hidden-el'); formWrap.classList.remove('hidden-el');

  try {
    mpConfig = await api('/payments/mp/config');
  } catch (e) { /* si falla, se asume no configurado y sigue andando el modo simulado */ }

  const noteBox = document.getElementById('pagar-note-box');
  noteBox.textContent = mpConfig.configured
    ? 'Mercado Pago está conectado: al elegir ese medio, te vamos a redirigir al checkout real.'
    : 'Mercado Pago todavía no está conectado en este servidor: esto queda registrado como una simulación, visible para el administrador.';
  updatePagarMontoYBoton();

  // Volvemos de un checkout real de Mercado Pago (la URL trae payment_id y status).
  const params = new URLSearchParams(location.search);
  const paymentId = params.get('payment_id') || params.get('collection_id');
  if (paymentId) {
    formWrap.classList.add('hidden-el');
    confirming.classList.remove('hidden-el');
    try {
      const { payment } = await api('/payments/mp/confirm', { method: 'POST', body: { payment_id: paymentId } });
      confirming.classList.add('hidden-el');
      if (payment.status === 'mp_aprobado') {
        document.getElementById('pagar-success-title').textContent = '¡Pago aprobado por Mercado Pago!';
        success.classList.remove('hidden-el');
        currentUser.cuota_status = 'activo';
      } else {
        formWrap.classList.remove('hidden-el');
        alert('Mercado Pago informó que el pago no fue aprobado (estado: ' + payment.status + ').');
      }
    } catch (e) {
      confirming.classList.add('hidden-el');
      formWrap.classList.remove('hidden-el');
      alert('No pudimos confirmar el pago: ' + e.message);
    }
    history.replaceState(null, '', location.pathname + location.hash);
  }
}

function updatePagarMontoYBoton() {
  const plan = document.querySelector('#form-pago input[name=plan]:checked').value;
  const metodo = document.querySelector('#form-pago input[name=metodo]:checked').value;
  const monto = mpConfig.precios[plan];
  document.getElementById('pagar-monto').innerHTML = monto
    ? `Monto: <strong>$${monto.toLocaleString('es-AR')}</strong>${mpConfig.precios_confirmados ? '' : ' <span class="muted">(a confirmar por tesorería)</span>'}`
    : 'Monto: <strong>a definir por tesorería</strong>';
  const btn = document.getElementById('pagar-submit-btn');
  btn.textContent = (metodo === 'mercadopago' && mpConfig.configured) ? 'Pagar con Mercado Pago' : 'Confirmar pago (simulado)';
}

/* ---------- Admin ---------- */
let adminTab = 'noticias';

function setAdminTab(tab) {
  adminTab = tab;
  document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.admin-panel').forEach(p => p.classList.toggle('active', p.id === 'admin-panel-' + tab));
  loadAdminTab(tab);
}

async function renderAdmin() {
  const noAccess = document.getElementById('admin-no-access');
  const content = document.getElementById('admin-content');
  const isAdmin = currentUser && (currentUser.role === 'prensa' || currentUser.role === 'superadmin');
  if (!isAdmin) { noAccess.classList.remove('hidden-el'); content.classList.add('hidden-el'); return; }
  noAccess.classList.add('hidden-el'); content.classList.remove('hidden-el');

  document.getElementById('admin-current-role').textContent = currentUser.role === 'superadmin' ? 'Superadmin' : 'Prensa / Community Manager';

  const superOnlyTabs = ['fixtures', 'eventos', 'actividades', 'socios', 'pagos'];
  document.querySelectorAll('.admin-tab-btn').forEach(b => {
    const restricted = superOnlyTabs.includes(b.dataset.tab) && currentUser.role !== 'superadmin';
    b.classList.toggle('hidden-el', restricted);
  });

  setAdminTab(currentUser.role === 'superadmin' ? adminTab : 'noticias');
}

async function loadAdminTab(tab) {
  if (tab === 'noticias') {
    const { news } = await api('/news');
    const tbody = document.querySelector('#admin-news-table tbody');
    tbody.innerHTML = news.map(n => `
      <tr>
        <td>${formatDate(n.published_at)}</td>
        <td>${escapeHtml(n.title)}</td>
        <td>${escapeHtml((n.author_nombre || '') + ' ' + (n.author_apellido || ''))}</td>
        <td>
          <button class="btn-secondary js-edit-news" data-id="${n.id}" data-title="${escapeHtml(n.title)}" data-body="${escapeHtml(n.body)}" data-image="${escapeHtml(n.image_url || '')}">Editar</button>
          <button class="btn-danger" onclick="deleteNews(${n.id})">Borrar</button>
        </td>
      </tr>`).join('');
    tbody.querySelectorAll('.js-edit-news').forEach(btn => {
      btn.addEventListener('click', () => startNewsEdit(btn.dataset.id, btn.dataset.title, btn.dataset.body, btn.dataset.image));
    });
  }
  if (tab === 'fixtures') {
    const { fixtures } = await api('/fixtures');
    const tbody = document.querySelector('#admin-fixtures-table tbody');
    tbody.innerHTML = fixtures.map(f => `
      <tr>
        <td>${formatDate(f.fecha)} ${f.hora}</td>
        <td>${escapeHtml(f.deporte)}</td>
        <td>${escapeHtml(f.rival)}</td>
        <td>${escapeHtml(f.resultado || '—')}</td>
        <td>
          <button class="btn-secondary js-edit-fixture"
            data-id="${f.id}" data-deporte="${escapeHtml(f.deporte)}" data-rival="${escapeHtml(f.rival)}"
            data-fecha="${escapeHtml(f.fecha)}" data-hora="${escapeHtml(f.hora)}"
            data-lugar="${escapeHtml(f.lugar || '')}" data-resultado="${escapeHtml(f.resultado || '')}">Editar</button>
          <button class="btn-danger" onclick="deleteFixture(${f.id})">Borrar</button>
        </td>
      </tr>`).join('');
    tbody.querySelectorAll('.js-edit-fixture').forEach(btn => {
      btn.addEventListener('click', () => startFixtureEdit(btn.dataset));
    });
  }
  if (tab === 'eventos') {
    const { events } = await api('/events');
    const tbody = document.querySelector('#admin-events-table tbody');
    tbody.innerHTML = events.map(e => `
      <tr>
        <td>${formatDate(e.fecha)} ${e.hora || ''}</td>
        <td>${escapeHtml(e.title)}</td>
        <td>${escapeHtml(e.lugar || '—')}</td>
        <td><button class="btn-danger" onclick="deleteEvent(${e.id})">Borrar</button></td>
      </tr>`).join('');
  }
  if (tab === 'actividades') {
    const { activities } = await api('/activities');
    const tbody = document.querySelector('#admin-activities-table tbody');
    tbody.innerHTML = activities.map(a => `
      <tr>
        <td>${escapeHtml(a.nombre)}</td>
        <td>${escapeHtml(a.horario || '')}</td>
        <td><button class="btn-secondary js-view-roster" data-id="${a.id}" data-nombre="${escapeHtml(a.nombre)}">${a.inscriptos_count} ver</button></td>
        <td>
          <button class="btn-secondary js-edit-activity"
            data-id="${a.id}" data-nombre="${escapeHtml(a.nombre)}" data-descripcion="${escapeHtml(a.descripcion || '')}"
            data-horario="${escapeHtml(a.horario || '')}" data-telefono="${escapeHtml(a.telefono_contacto || '')}" data-imagen="${escapeHtml(a.imagen_url || '')}">Editar</button>
          <button class="btn-secondary js-view-staff" data-id="${a.id}" data-nombre="${escapeHtml(a.nombre)}">Staff</button>
          <button class="btn-danger" onclick="deleteActivity(${a.id})">Borrar</button>
        </td>
      </tr>`).join('');
    tbody.querySelectorAll('.js-edit-activity').forEach(btn => {
      btn.addEventListener('click', () => startActivityEdit(btn.dataset));
    });
    tbody.querySelectorAll('.js-view-roster').forEach(btn => {
      btn.addEventListener('click', () => showActivityRoster(btn.dataset.id, btn.dataset.nombre));
    });
    tbody.querySelectorAll('.js-view-staff').forEach(btn => {
      btn.addEventListener('click', () => showActivityStaff(btn.dataset.id, btn.dataset.nombre));
    });
    document.getElementById('activity-roster').classList.add('hidden-el');
    document.getElementById('activity-staff-box').classList.add('hidden-el');
  }
  if (tab === 'socios') {
    const { members } = await api('/members');
    membersCache = members;
    renderMembersTable(members);
    const searchInput = document.getElementById('members-search');
    searchInput.value = '';
    searchInput.oninput = () => {
      const q = searchInput.value.trim().toLowerCase();
      const filtered = q
        ? membersCache.filter(m => (m.nombre + ' ' + m.apellido + ' ' + m.email).toLowerCase().includes(q))
        : membersCache;
      renderMembersTable(filtered);
    };
  }
  if (tab === 'pagos') {
    const { payments } = await api('/payments');
    const tbody = document.querySelector('#admin-payments-table tbody');
    tbody.innerHTML = payments.map(p => `
      <tr>
        <td>${formatDate(p.created_at)}</td>
        <td>${escapeHtml(p.nombre + ' ' + p.apellido)}</td>
        <td>${escapeHtml(p.plan)}</td>
        <td>${escapeHtml(p.metodo)}</td>
        <td>${escapeHtml(p.status)}</td>
        <td>${p.monto != null ? '$' + Number(p.monto).toLocaleString('es-AR') : '—'}</td>
        <td>${p.factura_cae ? `Factura ${escapeHtml(p.factura_numero || '')} (CAE ${escapeHtml(p.factura_cae)})` : 'Recibo (sin AFIP)'}
          ${p.factura_pdf_path ? `<br><a href="/api/payments/${p.id}/comprobante" target="_blank" class="link-more" style="font-size:12px;">Ver PDF →</a>` : ''}
        </td>
        <td>${p.invoice_email_sent ? 'Enviado' : 'No enviado aún'}</td>
      </tr>`).join('') || '<tr><td colspan="8" class="muted">Todavía no hay pagos registrados.</td></tr>';

    document.getElementById('payments-export-btn').onclick = () => {
      const header = 'fecha,socio,email,plan,medio,estado,monto,factura_numero,factura_cae,email_enviado';
      // El nombre de un socio lo carga él mismo al registrarse: si empezara con
      // =, +, -, @ o un tab, Excel/Sheets puede interpretarlo como una fórmula
      // al abrir el CSV ("CSV injection"). Anteponerle una comilla simple lo
      // deja como texto, sin cambiar lo que el archivo dice.
      const csvEscape = (v) => {
        let s = String(v);
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return `"${s.replace(/"/g, '""')}"`;
      };
      const rows = payments.map(p => [
        p.created_at, `${p.nombre} ${p.apellido}`, p.email, p.plan, p.metodo, p.status,
        p.monto ?? '', p.factura_numero ?? '', p.factura_cae ?? '', p.invoice_email_sent ? 'si' : 'no',
      ].map(csvEscape).join(','));
      const csv = [header, ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pagos-clubderqui-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    };
  }
}

async function deleteNews(id) {
  if (!confirm('¿Borrar esta noticia? Esta acción no se puede deshacer.')) return;
  await api(`/news/${id}`, { method: 'DELETE' });
  loadAdminTab('noticias');
}
async function deleteFixture(id) {
  if (!confirm('¿Borrar este partido? Esta acción no se puede deshacer.')) return;
  await api(`/fixtures/${id}`, { method: 'DELETE' });
  loadAdminTab('fixtures');
}
async function deleteEvent(id) {
  if (!confirm('¿Borrar este evento? Esta acción no se puede deshacer.')) return;
  await api(`/events/${id}`, { method: 'DELETE' });
  loadAdminTab('eventos');
}
async function deleteActivity(id) {
  if (!confirm('¿Borrar esta actividad? Los socios inscriptos perderán su inscripción. Esta acción no se puede deshacer.')) return;
  await api(`/activities/${id}`, { method: 'DELETE' });
  loadAdminTab('actividades');
}

function startActivityEdit(data) {
  document.getElementById('act-id').value = data.id;
  document.getElementById('act-nombre').value = data.nombre;
  document.getElementById('act-descripcion').value = data.descripcion;
  document.getElementById('act-horario').value = data.horario || '';
  document.getElementById('act-telefono').value = data.telefono || '';
  document.getElementById('act-imagen').value = data.imagen || '';
  document.getElementById('activity-form-title').textContent = 'Editar actividad';
  document.getElementById('act-submit-btn').textContent = 'Guardar cambios';
  document.getElementById('act-cancel-btn').classList.remove('hidden-el');
}

async function showActivityRoster(id, nombre) {
  const box = document.getElementById('activity-roster');
  const title = document.getElementById('activity-roster-title');
  const list = document.getElementById('activity-roster-list');
  box.classList.remove('hidden-el');
  title.textContent = `Inscriptos en ${nombre}`;
  list.innerHTML = '<li class="muted">Cargando...</li>';
  try {
    const { members } = await api(`/activities/${id}/members`);
    list.innerHTML = members.length
      ? members.map(m => `<li>${escapeHtml(m.nombre + ' ' + m.apellido)} — ${escapeHtml(m.email)}</li>`).join('')
      : '<li class="muted">Todavía no hay nadie inscripto.</li>';
  } catch (e) {
    list.innerHTML = `<li class="muted">${escapeHtml(e.message)}</li>`;
  }
}

function cancelActivityEdit() {
  document.getElementById('form-admin-activity').reset();
  document.getElementById('act-id').value = '';
  document.getElementById('activity-form-title').textContent = 'Nueva actividad';
  document.getElementById('act-submit-btn').textContent = 'Crear actividad';
  document.getElementById('act-cancel-btn').classList.add('hidden-el');
}

async function showActivityStaff(id, nombre) {
  const box = document.getElementById('activity-staff-box');
  const title = document.getElementById('activity-staff-title');
  const list = document.getElementById('activity-staff-list');
  box.classList.remove('hidden-el');
  document.getElementById('staff-activity-id').value = id;
  title.textContent = `Staff de ${nombre}`;
  list.innerHTML = '<li class="muted">Cargando...</li>';
  try {
    const { staff } = await api(`/activities/${id}/staff`);
    list.innerHTML = staff.length
      ? staff.map(s => `
        <li style="margin-bottom:6px;">
          ${escapeHtml(s.nombre)}${s.cargo ? ` — ${escapeHtml(s.cargo)}` : ''}${s.telefono ? ` — ${escapeHtml(s.telefono)}` : ''}
          <button class="btn-danger" style="margin-left:8px;" onclick="deleteActivityStaff(${s.id}, ${id}, '${escapeHtml(nombre).replace(/'/g, "\\'")}')">Borrar</button>
        </li>`).join('')
      : '<li class="muted">Todavía no hay nadie cargado.</li>';
  } catch (e) {
    list.innerHTML = `<li class="muted">${escapeHtml(e.message)}</li>`;
  }
}

async function deleteActivityStaff(staffId, activityId, nombre) {
  if (!confirm('¿Borrar a esta persona del staff?')) return;
  await api(`/activities/staff/${staffId}`, { method: 'DELETE' });
  showActivityStaff(activityId, nombre);
}

function startNewsEdit(id, title, body, image) {
  document.getElementById('news-id').value = id;
  document.getElementById('news-title').value = title;
  document.getElementById('news-body').value = body;
  document.getElementById('news-image').value = image;
  document.getElementById('news-form-title').textContent = 'Editar noticia';
  document.getElementById('news-submit-btn').textContent = 'Guardar cambios';
  document.getElementById('news-cancel-btn').classList.remove('hidden-el');
}

function cancelNewsEdit() {
  document.getElementById('form-admin-news').reset();
  document.getElementById('news-id').value = '';
  document.getElementById('news-form-title').textContent = 'Publicar noticia';
  document.getElementById('news-submit-btn').textContent = 'Publicar';
  document.getElementById('news-cancel-btn').classList.add('hidden-el');
}

function startFixtureEdit(data) {
  document.getElementById('fx-id').value = data.id;
  document.getElementById('fx-deporte').value = data.deporte;
  document.getElementById('fx-rival').value = data.rival;
  document.getElementById('fx-fecha').value = data.fecha;
  document.getElementById('fx-hora').value = data.hora;
  document.getElementById('fx-lugar').value = data.lugar;
  document.getElementById('fx-resultado').value = data.resultado;
  document.getElementById('fixture-form-title').textContent = 'Editar partido';
  document.getElementById('fx-submit-btn').textContent = 'Guardar cambios';
  document.getElementById('fx-cancel-btn').classList.remove('hidden-el');
}

function cancelFixtureEdit() {
  document.getElementById('form-admin-fixture').reset();
  document.getElementById('fx-id').value = '';
  document.getElementById('fixture-form-title').textContent = 'Cargar partido';
  document.getElementById('fx-submit-btn').textContent = 'Cargar partido';
  document.getElementById('fx-cancel-btn').classList.add('hidden-el');
}

/* ---------- Colegio (tabs estáticas) ---------- */
function setColegioTab(tab) {
  document.querySelectorAll('.colegio-panel').forEach(p => p.classList.add('hidden-el'));
  document.getElementById('colegio-panel-' + tab).classList.remove('hidden-el');
  ['inicio', 'multimedia', 'noticias'].forEach(t => {
    document.getElementById('colegio-tab-' + t).classList.toggle('active', t === tab);
  });
}

/* ---------- Router ---------- */
const VALID_VIEWS = ['home','institucional','socios','deportes','fixtures','noticias','eventos','multimedia','colegio','ingresar','perfil','pagar-cuota','admin','reset-password'];
let resetPasswordToken = '';

function showView(name) {
  if (!VALID_VIEWS.includes(name)) name = 'home';
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const el = document.getElementById('view-' + name);
  if (el) el.classList.add('active');
  document.querySelectorAll('.nav-link').forEach(a => a.classList.toggle('active-link', a.dataset.hash === name));
  document.getElementById('mobile-nav').classList.add('hidden');
  document.getElementById('burger-btn').setAttribute('aria-expanded', 'false');
  document.body.classList.toggle('is-home', name === 'home');
  window.scrollTo(0, 0);

  if (name === 'home') renderHome();
  if (name === 'deportes') renderActivities();
  if (name === 'fixtures') renderFixturesPage();
  if (name === 'noticias') renderNoticias();
  if (name === 'eventos') renderEventos();
  if (name === 'perfil') renderPerfil();
  if (name === 'pagar-cuota') renderPagarCuota();
  if (name === 'admin') renderAdmin();
  if (name === 'colegio') setColegioTab('inicio');
  if (name === 'reset-password') renderResetPassword();
  if (name === 'ingresar') setAuthTab('login');
}

function route() {
  const raw = (location.hash || '#home').slice(1);
  const [hash, query] = raw.split('?');
  resetPasswordToken = query ? new URLSearchParams(query).get('token') || '' : '';
  showView(hash);
}

/* ---------- Actions ---------- */
function goToMembership() {
  location.hash = currentUser ? 'pagar-cuota' : 'ingresar';
}

async function logout() {
  await api('/auth/logout', { method: 'POST' });
  currentUser = null;
  renderAccountArea();
  location.hash = 'home';
}

function setAuthTab(tab) {
  const isLogin = tab === 'login';
  const isForgot = tab === 'forgot';
  document.getElementById('form-login').classList.toggle('hidden-el', !isLogin);
  document.getElementById('form-register').classList.toggle('hidden-el', isLogin || isForgot);
  document.getElementById('form-forgot-password').classList.toggle('hidden-el', !isForgot);
  document.getElementById('tab-login').classList.toggle('active', isLogin);
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
  document.getElementById('auth-tabs').classList.toggle('hidden-el', isForgot);
}

/* ---------- Helpers ---------- */
function formatDate(s) {
  if (!s) return '';
  const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T') + 'Z');
  if (isNaN(d)) return s;
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}

/* ---------- Form handlers ---------- */
document.getElementById('form-login').addEventListener('submit', async function (e) {
  e.preventDefault();
  const err = document.getElementById('login-error');
  try {
    const data = await api('/auth/login', { method: 'POST', body: {
      email: document.getElementById('login-email').value.trim(),
      password: document.getElementById('login-password').value,
    }});
    currentUser = data.user;
    err.classList.add('hidden-el');
    renderAccountArea();
    location.hash = 'perfil';
  } catch (e2) {
    err.textContent = e2.message;
    err.classList.remove('hidden-el');
  }
});

document.getElementById('form-register').addEventListener('submit', async function (e) {
  e.preventDefault();
  const err = document.getElementById('register-error');
  try {
    const data = await api('/auth/register', { method: 'POST', body: {
      nombre: document.getElementById('reg-nombre').value.trim(),
      apellido: document.getElementById('reg-apellido').value.trim(),
      email: document.getElementById('reg-email').value.trim(),
      telefono: document.getElementById('reg-telefono').value.trim(),
      password: document.getElementById('reg-password').value,
    }});
    currentUser = data.user;
    err.classList.add('hidden-el');
    renderAccountArea();
    this.reset();
    location.hash = 'perfil';
  } catch (e2) {
    err.textContent = e2.message;
    err.classList.remove('hidden-el');
  }
});

document.getElementById('form-forgot-password').addEventListener('submit', async function (e) {
  e.preventDefault();
  const err = document.getElementById('forgot-error');
  const msg = document.getElementById('forgot-success');
  err.classList.add('hidden-el');
  msg.classList.add('hidden-el');
  try {
    const data = await api('/auth/forgot-password', { method: 'POST', body: {
      email: document.getElementById('forgot-email').value.trim(),
    }});
    msg.textContent = data.message;
    msg.classList.remove('hidden-el');
    this.reset();
  } catch (e2) {
    err.textContent = e2.message;
    err.classList.remove('hidden-el');
  }
});

async function renderResetPassword() {
  const form = document.getElementById('form-reset-password');
  const noToken = document.getElementById('reset-no-token');
  const err = document.getElementById('reset-error');
  const success = document.getElementById('reset-success');
  err.classList.add('hidden-el');
  success.classList.add('hidden-el');
  if (!resetPasswordToken) {
    form.classList.add('hidden-el');
    noToken.classList.remove('hidden-el');
  } else {
    form.classList.remove('hidden-el');
    noToken.classList.add('hidden-el');
  }
}

document.getElementById('form-reset-password').addEventListener('submit', async function (e) {
  e.preventDefault();
  const err = document.getElementById('reset-error');
  const success = document.getElementById('reset-success');
  err.classList.add('hidden-el');
  const newPass = document.getElementById('reset-new-password').value;
  const confirmPass = document.getElementById('reset-confirm-password').value;
  if (newPass !== confirmPass) {
    err.textContent = 'Las contraseñas no coinciden.';
    err.classList.remove('hidden-el');
    return;
  }
  try {
    await api('/auth/reset-password', { method: 'POST', body: { token: resetPasswordToken, password: newPass } });
    this.classList.add('hidden-el');
    success.classList.remove('hidden-el');
  } catch (e2) {
    err.textContent = e2.message;
    err.classList.remove('hidden-el');
  }
});

document.querySelectorAll('#form-pago input[name=plan], #form-pago input[name=metodo]').forEach(input => {
  input.addEventListener('change', updatePagarMontoYBoton);
});

document.getElementById('form-pago').addEventListener('submit', async function (e) {
  e.preventDefault();
  const btn = document.getElementById('pagar-submit-btn');
  const plan = document.querySelector('input[name=plan]:checked').value;
  const metodo = document.querySelector('input[name=metodo]:checked').value;
  const originalLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Procesando...';
  try {
    if (metodo === 'mercadopago' && mpConfig.configured) {
      const { init_point } = await api('/payments/mp/create-preference', { method: 'POST', body: { plan } });
      location.href = init_point;
      return;
    }
    await api('/payments/simulate', { method: 'POST', body: { plan, metodo } });
    const data = await api('/auth/me');
    currentUser = data.user;
    document.getElementById('pagar-success-title').textContent = '¡Pago simulado con éxito!';
    document.getElementById('pagar-form-wrap').classList.add('hidden-el');
    document.getElementById('pagar-success').classList.remove('hidden-el');
  } catch (e2) {
    alert(e2.message);
  } finally {
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
});

document.getElementById('form-admin-news').addEventListener('submit', async function (e) {
  e.preventDefault();
  const id = document.getElementById('news-id').value;
  const body = {
    title: document.getElementById('news-title').value.trim(),
    body: document.getElementById('news-body').value.trim(),
    image_url: document.getElementById('news-image').value.trim() || null,
  };
  if (id) {
    await api(`/news/${id}`, { method: 'PUT', body });
  } else {
    await api('/news', { method: 'POST', body });
  }
  cancelNewsEdit();
  loadAdminTab('noticias');
});

document.getElementById('form-admin-fixture').addEventListener('submit', async function (e) {
  e.preventDefault();
  const id = document.getElementById('fx-id').value;
  const body = {
    deporte: document.getElementById('fx-deporte').value.trim(),
    rival: document.getElementById('fx-rival').value.trim(),
    fecha: document.getElementById('fx-fecha').value,
    hora: document.getElementById('fx-hora').value,
    lugar: document.getElementById('fx-lugar').value.trim(),
    resultado: document.getElementById('fx-resultado').value.trim(),
  };
  if (id) {
    await api(`/fixtures/${id}`, { method: 'PUT', body });
  } else {
    await api('/fixtures', { method: 'POST', body });
  }
  cancelFixtureEdit();
  loadAdminTab('fixtures');
});

document.getElementById('form-admin-event').addEventListener('submit', async function (e) {
  e.preventDefault();
  await api('/events', { method: 'POST', body: {
    title: document.getElementById('ev-title').value.trim(),
    fecha: document.getElementById('ev-fecha').value,
    hora: document.getElementById('ev-hora').value,
    lugar: document.getElementById('ev-lugar').value.trim(),
  }});
  this.reset();
  loadAdminTab('eventos');
});

document.getElementById('form-admin-member').addEventListener('submit', async function (e) {
  e.preventDefault();
  const msg = document.getElementById('mem-created-msg');
  try {
    const data = await api('/members', { method: 'POST', body: {
      nombre: document.getElementById('mem-nombre').value.trim(),
      apellido: document.getElementById('mem-apellido').value.trim(),
      email: document.getElementById('mem-email').value.trim(),
      telefono: document.getElementById('mem-telefono').value.trim(),
      role: document.getElementById('mem-role').value,
      cuota_status: document.getElementById('mem-cuota').value,
    }});
    msg.textContent = `Socio cargado. Contraseña temporal para pasarle: ${data.temp_password}`;
    msg.classList.remove('hidden-el');
    this.reset();
    loadAdminTab('socios');
  } catch (e2) {
    msg.textContent = e2.message;
    msg.classList.remove('hidden-el');
  }
});

document.getElementById('form-admin-activity').addEventListener('submit', async function (e) {
  e.preventDefault();
  const id = document.getElementById('act-id').value;
  const body = {
    nombre: document.getElementById('act-nombre').value.trim(),
    descripcion: document.getElementById('act-descripcion').value.trim(),
    horario: document.getElementById('act-horario').value.trim(),
    telefono_contacto: document.getElementById('act-telefono').value.trim(),
    imagen_url: document.getElementById('act-imagen').value.trim(),
  };
  if (id) {
    await api(`/activities/${id}`, { method: 'PUT', body });
  } else {
    await api('/activities', { method: 'POST', body });
  }
  cancelActivityEdit();
  loadAdminTab('actividades');
});

document.getElementById('form-admin-staff').addEventListener('submit', async function (e) {
  e.preventDefault();
  const activityId = document.getElementById('staff-activity-id').value;
  const activity = activitiesCache.find(a => String(a.id) === String(activityId));
  const body = {
    nombre: document.getElementById('staff-nombre').value.trim(),
    cargo: document.getElementById('staff-cargo').value.trim(),
    telefono: document.getElementById('staff-telefono').value.trim(),
    foto_url: document.getElementById('staff-foto').value.trim(),
  };
  await api(`/activities/${activityId}/staff`, { method: 'POST', body });
  this.reset();
  document.getElementById('staff-activity-id').value = activityId;
  showActivityStaff(activityId, activity ? activity.nombre : '');
});

function parseMembersCsv(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) return [];
  const header = lines[0].split(',').map(h => h.trim().toLowerCase());
  const idx = {
    nombre: header.indexOf('nombre'),
    apellido: header.indexOf('apellido'),
    email: header.indexOf('email'),
    telefono: header.indexOf('telefono'),
  };
  const dataLines = (idx.nombre === -1 || idx.email === -1) ? lines : lines.slice(1);
  const safeIdx = (idx.nombre === -1 || idx.email === -1) ? { nombre: 0, apellido: 1, email: 2, telefono: 3 } : idx;
  return dataLines.map(line => {
    const cols = line.split(',').map(c => c.trim());
    return {
      nombre: cols[safeIdx.nombre] || '',
      apellido: cols[safeIdx.apellido] || '',
      email: cols[safeIdx.email] || '',
      telefono: safeIdx.telefono >= 0 ? (cols[safeIdx.telefono] || '') : '',
    };
  });
}

document.getElementById('csv-import-btn').addEventListener('click', async function () {
  const resultBox = document.getElementById('csv-import-result');
  const fileInput = document.getElementById('csv-file-input');
  const textInput = document.getElementById('csv-text-input');
  let text = textInput.value.trim();
  if (!text && fileInput.files[0]) {
    text = await fileInput.files[0].text();
  }
  if (!text) {
    resultBox.innerHTML = '<span class="error-text">Subí un archivo o pegá el contenido CSV primero.</span>';
    return;
  }
  const members = parseMembersCsv(text);
  if (members.length === 0) {
    resultBox.innerHTML = '<span class="error-text">No se encontraron filas para importar.</span>';
    return;
  }
  this.disabled = true;
  this.textContent = 'Importando...';
  try {
    const data = await api('/members/bulk-import', { method: 'POST', body: { members } });
    let html = `<p class="ok-text">Se cargaron ${data.created.length} socios nuevos.</p>`;
    if (data.created.length) {
      html += '<ul style="font-size:12px; color:#a7a3a8; margin-top:6px;">' +
        data.created.map(c => `<li>${escapeHtml(c.email)} — contraseña temporal: <strong>${escapeHtml(c.temp_password)}</strong></li>`).join('') +
        '</ul>';
    }
    if (data.skipped.length) {
      html += `<p class="error-text" style="margin-top:10px;">${data.skipped.length} filas no se importaron:</p>` +
        '<ul style="font-size:12px; color:#dc2626;">' +
        data.skipped.map(s => `<li>${escapeHtml(s.email)} — ${escapeHtml(s.motivo)}</li>`).join('') +
        '</ul>';
    }
    resultBox.innerHTML = html;
    textInput.value = '';
    fileInput.value = '';
    loadAdminTab('socios');
  } catch (e) {
    resultBox.innerHTML = `<span class="error-text">${escapeHtml(e.message)}</span>`;
  } finally {
    this.disabled = false;
    this.textContent = 'Importar';
  }
});

document.getElementById('form-change-password').addEventListener('submit', async function (e) {
  e.preventDefault();
  const msg = document.getElementById('cp-msg');
  try {
    await api('/auth/change-password', { method: 'POST', body: {
      current_password: document.getElementById('cp-current').value,
      new_password: document.getElementById('cp-new').value,
    }});
    msg.textContent = 'Contraseña actualizada.';
    msg.className = 'ok-text';
    msg.classList.remove('hidden-el');
    this.reset();
  } catch (e2) {
    msg.textContent = e2.message;
    msg.className = 'error-text';
    msg.classList.remove('hidden-el');
  }
});

document.getElementById('burger-btn').addEventListener('click', function () {
  const nav = document.getElementById('mobile-nav');
  const nowHidden = nav.classList.toggle('hidden');
  this.setAttribute('aria-expanded', String(!nowHidden));
});

/* ---------- Tema claro / oscuro ---------- */
function applyTheme(theme) {
  if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  const isLight = theme === 'light';
  document.getElementById('theme-toggle').setAttribute('aria-label', isLight ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro');
  document.getElementById('theme-toggle-mobile').querySelector('.theme-toggle-label').textContent = isLight ? 'Modo oscuro' : 'Modo claro';
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const next = current === 'light' ? 'dark' : 'light';
  try { localStorage.setItem('clubderqui-theme', next); } catch (e) { /* ignorar si no hay localStorage */ }
  applyTheme(next);
}

document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
document.getElementById('theme-toggle-mobile').addEventListener('click', toggleTheme);
applyTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');

/* Sombra del header al bajar la página, para que se note que queda flotando arriba. */
const siteHeader = document.querySelector('header');
window.addEventListener('scroll', function () {
  siteHeader.classList.toggle('is-scrolled', window.scrollY > 8);
}, { passive: true });

window.addEventListener('hashchange', route);
window.addEventListener('DOMContentLoaded', async function () {
  setAuthTab('login');
  await refreshSession();
  route();
});
