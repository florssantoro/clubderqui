const path = require('path');
const express = require('express');
const session = require('express-session');

require('./db'); // asegura que las tablas existan antes de levantar rutas
const { attachUser } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const newsRoutes = require('./routes/news');
const fixturesRoutes = require('./routes/fixtures');
const eventsRoutes = require('./routes/events');
const activitiesRoutes = require('./routes/activities');
const membersRoutes = require('./routes/members');
const paymentsRoutes = require('./routes/payments');

if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
  throw new Error('Falta SESSION_SECRET: es obligatorio definirlo para correr esto en producción.');
}

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// Necesario para que "secure: true" en la cookie funcione bien detrás de un
// proxy (nginx, Cloudflare, etc.), algo típico al mudar esto a un hosting real.
if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'clubderqui-dev-secret-cambiar-en-produccion',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    // Si forzáramos "secure" siempre, la sesión no andaría corriendo esto
    // en localhost por http. Se activa sola al desplegar con HTTPS real.
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  },
}));
app.use(attachUser);

app.use('/api/auth', authRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/fixtures', fixturesRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/activities', activitiesRoutes);
app.use('/api/members', membersRoutes);
app.use('/api/payments', paymentsRoutes);

app.use(express.static(path.join(__dirname, '..', 'public')));

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Club Derqui corriendo en http://localhost:${PORT}`);
  });
}

module.exports = app;
