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

  // Horarios, teléfono de contacto e imágenes: tomados literalmente del sitio real
  // (clubderqui.org.ar) en la auditoría de contenido. Donde el sitio no tenía el dato
  // cargado (ninguna invención), se deja vacío para que el superadmin lo complete.
  const ATENCION_SOCIO_TEL = '0230-4483934 / 011 6737 8431 (Lun. a Vie. de 17 a 20:30 hs.)';
  const insertActivity = db.prepare(`
    INSERT INTO activities (slug, nombre, descripcion, horario, telefono_contacto, imagen_url)
    VALUES (@slug, @nombre, @descripcion, @horario, @telefono_contacto, @imagen_url)
  `);
  const activities = [
    { slug: 'basquet-femenino', nombre: 'Básquet Femenino', descripcion: 'Primera división y divisiones inferiores, AFMB.',
      horario: 'Martes y Jueves 17:30 a 22:00 hs.', telefono_contacto: ATENCION_SOCIO_TEL,
      imagen_url: 'https://clubderqui.org.ar/wp-content/uploads/2022/09/WhatsApp-Image-2022-09-28-at-20.23.42.jpeg' },
    { slug: 'futbol-11', nombre: 'Fútbol 11', descripcion: '', horario: '', telefono_contacto: ATENCION_SOCIO_TEL,
      imagen_url: 'https://clubderqui.org.ar/wp-content/uploads/2022/07/futbol-featured.jpg' },
    { slug: 'basquet-masculino', nombre: 'Básquet Masculino', descripcion: 'Liga Federal, tercer escalón de la Liga Nacional.',
      horario: 'Lunes y Miércoles 18:00 a 20:00 hs.', telefono_contacto: ATENCION_SOCIO_TEL,
      imagen_url: 'https://clubderqui.org.ar/wp-content/uploads/2022/09/WhatsApp-Image-2022-09-28-at-20.27.40.jpeg' },
    { slug: 'baby-futbol', nombre: 'Baby Fútbol', descripcion: '', horario: '', telefono_contacto: ATENCION_SOCIO_TEL,
      imagen_url: 'https://clubderqui.org.ar/wp-content/uploads/2022/09/301699229_494516072684440_3846132374846917089_n.jpg' },
    { slug: 'voley-femenino', nombre: 'Vóley Femenino', descripcion: '', horario: 'Lunes y Miércoles 18:00 a 20:00 hs.',
      telefono_contacto: ATENCION_SOCIO_TEL,
      imagen_url: 'https://clubderqui.org.ar/wp-content/uploads/2022/09/WhatsApp-Image-2022-09-28-at-20.59.33-e1664488927520.jpeg' },
    { slug: 'taekwondo', nombre: 'Taekwondo', descripcion: '', horario: 'Miércoles 19:30 a 22:30 hs.',
      telefono_contacto: ATENCION_SOCIO_TEL,
      imagen_url: 'https://clubderqui.org.ar/wp-content/uploads/2022/09/WhatsApp-Image-2022-09-28-at-20.59.33-1.jpeg' },
    { slug: 'voley-masculino', nombre: 'Vóley Masculino', descripcion: '', horario: '', telefono_contacto: ATENCION_SOCIO_TEL,
      imagen_url: 'https://clubderqui.org.ar/wp-content/uploads/2022/09/296908101_5538189116201691_4796460925418054142_n-1.jpg' },
    { slug: 'newcom', nombre: 'Newcom', descripcion: '', horario: '', telefono_contacto: ATENCION_SOCIO_TEL, imagen_url: '' },
    { slug: 'bochas', nombre: 'Bochas', descripcion: '', horario: '', telefono_contacto: ATENCION_SOCIO_TEL, imagen_url: '' },
  ];
  const activityIds = {};
  for (const a of activities) {
    const info = insertActivity.run(a);
    activityIds[a.slug] = info.lastInsertRowid;
  }

  // Único DT/staff de deporte confirmado por el sitio real (mencionado en la noticia
  // "La Liga Federal puso primera"): el resto queda para que el superadmin lo cargue.
  db.prepare(`INSERT INTO activity_staff (activity_id, nombre, cargo) VALUES (?, ?, ?)`)
    .run(activityIds['basquet-masculino'], 'Federico Martinez', 'DT');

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
