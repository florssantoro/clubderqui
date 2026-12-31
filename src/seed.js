const bcrypt = require('bcryptjs');
const db = require('./db');

function hash(pw) {
  return bcrypt.hashSync(pw, 10);
}

function run() {
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount > 0) {
    console.log('La base ya tiene datos, no se vuelve a sembrar. Borrá data/club.db si querés empezar de cero.');
    return;
  }

  const insertUser = db.prepare(`
    INSERT INTO users (nombre, apellido, email, password_hash, role, telefono, cuota_status)
    VALUES (@nombre, @apellido, @email, @password_hash, @role, @telefono, @cuota_status)
  `);

  const demoUsers = [
    { nombre: 'Flor', apellido: 'Superadmin', email: 'admin@clubderqui.org.ar', password: 'admin1234', role: 'superadmin', telefono: '', cuota_status: 'activo' },
    { nombre: 'Comunity', apellido: 'Manager', email: 'prensa@clubderqui.org.ar', password: 'prensa1234', role: 'prensa', telefono: '', cuota_status: 'activo' },
    { nombre: 'Juan', apellido: 'Pérez', email: 'socio1@ejemplo.com', password: 'socio1234', role: 'socio', telefono: '1122334455', cuota_status: 'activo' },
    { nombre: 'Lucía', apellido: 'Gómez', email: 'socio2@ejemplo.com', password: 'socio1234', role: 'socio', telefono: '1133445566', cuota_status: 'pendiente' },
    { nombre: 'Martín', apellido: 'Díaz', email: 'socio3@ejemplo.com', password: 'socio1234', role: 'socio', telefono: '1144556677', cuota_status: 'activo' },
  ];

  const userIds = {};
  for (const u of demoUsers) {
    const info = insertUser.run({
      nombre: u.nombre,
      apellido: u.apellido,
      email: u.email,
      password_hash: hash(u.password),
      role: u.role,
      telefono: u.telefono,
      cuota_status: u.cuota_status,
    });
    userIds[u.email] = info.lastInsertRowid;
  }

  const insertActivity = db.prepare(`INSERT INTO activities (slug, nombre, descripcion) VALUES (?, ?, ?)`);
  const activities = [
    ['basquet-femenino', 'Básquet Femenino', 'Torneo interno, entrenamientos martes y jueves.'],
    ['futbol-11', 'Fútbol 11', 'Categorías infantiles y mayores, entrenamientos martes y jueves.'],
    ['basquet-masculino', 'Básquet Masculino', 'Liga Federal, entrenamientos lunes, miércoles y viernes.'],
    ['baby-futbol', 'Baby Fútbol', 'Categorías iniciales, entrenamientos sábados.'],
    ['voley-femenino', 'Vóley Femenino', 'Clases abiertas para todas las edades, sábados por la mañana.'],
    ['taekwondo', 'Taekwondo', 'Clases para todas las edades, consultar días en secretaría.'],
    ['voley-masculino', 'Vóley Masculino', 'Entrenamientos y torneo interno, días a confirmar.'],
    ['newcom', 'Newcom', 'Actividad recreativa, consultar días en secretaría.'],
    ['bochas', 'Bochas', 'Actividad social y recreativa para todas las edades.'],
  ];
  const activityIds = {};
  for (const [slug, nombre, descripcion] of activities) {
    const info = insertActivity.run(slug, nombre, descripcion);
    activityIds[slug] = info.lastInsertRowid;
  }

  const enroll = db.prepare(`INSERT INTO enrollments (user_id, activity_id) VALUES (?, ?)`);
  enroll.run(userIds['socio1@ejemplo.com'], activityIds['futbol-11']);
  enroll.run(userIds['socio3@ejemplo.com'], activityIds['basquet-masculino']);
  enroll.run(userIds['socio3@ejemplo.com'], activityIds['voley-masculino']);

  const insertNews = db.prepare(`
    INSERT INTO news (title, body, image_url, author_id, published_at) VALUES (?, ?, ?, ?, ?)
  `);
  insertNews.run(
    'La Liga Federal puso primera',
    'El equipo que conducirá Federico Martinez en la Liga Federal 2026 ya inició su preparación para su undécima temporada consecutiva en el tercer escalón de la Liga Nacional.',
    '/images/news-masc.jpg',
    userIds['prensa@clubderqui.org.ar'],
    '2026-02-03'
  );
  insertNews.run(
    'El Básquet femenino va por un 2026 de consolidación',
    'El plantel femenino inicia la temporada con el objetivo de consolidar el proyecto deportivo del último año.',
    '/images/news-fem.jpeg',
    userIds['prensa@clubderqui.org.ar'],
    '2026-01-26'
  );

  const insertFixture = db.prepare(`
    INSERT INTO fixtures (deporte, rival, fecha, hora, lugar, resultado) VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertFixture.run('Fútbol', 'Unión Del Viso', '2026-11-29', '16:00', 'Cancha local', null);

  const insertEvent = db.prepare(`INSERT INTO events (title, fecha, hora, lugar) VALUES (?, ?, ?, ?)`);
  insertEvent.run('Clases abiertas de vóley', '2026-12-06', '18:00', 'Gimnasio');
  insertEvent.run('Torneo interno de básquet femenino', '2026-12-13', '10:00', 'Gimnasio');
  insertEvent.run('Asamblea anual de socios', '2026-12-20', '19:00', 'Sede social');

  console.log('Base de datos sembrada con usuarios, actividades, noticias y fixtures de ejemplo.');
  console.log('Usuarios de prueba:');
  for (const u of demoUsers) {
    console.log(`  ${u.role.padEnd(11)} ${u.email}  /  ${u.password}`);
  }
}

run();
