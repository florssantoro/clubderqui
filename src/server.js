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

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'clubderqui-dev-secret-cambiar-en-produccion',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 1000 * 60 * 60 * 24 * 7 },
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
