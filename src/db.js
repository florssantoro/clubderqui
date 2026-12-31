const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const dbFile = process.env.CLUBDERQUI_DB_FILE || path.join(dataDir, 'club.db');
const db = new Database(dbFile);
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  apellido TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('socio','prensa','superadmin')) DEFAULT 'socio',
  telefono TEXT,
  cuota_status TEXT NOT NULL DEFAULT 'pendiente' CHECK (cuota_status IN ('pendiente','activo')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  descripcion TEXT,
  horario TEXT,
  telefono_contacto TEXT,
  imagen_url TEXT
);

CREATE TABLE IF NOT EXISTS activity_staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  cargo TEXT,
  foto_url TEXT,
  telefono TEXT
);

CREATE TABLE IF NOT EXISTS enrollments (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, activity_id)
);

CREATE TABLE IF NOT EXISTS news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  published_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fixtures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deporte TEXT NOT NULL,
  rival TEXT NOT NULL,
  fecha TEXT NOT NULL,
  hora TEXT NOT NULL,
  lugar TEXT,
  resultado TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  fecha TEXT NOT NULL,
  hora TEXT,
  lugar TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  metodo TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'simulado_ok',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  mp_preference_id TEXT,
  mp_payment_id TEXT,
  factura_cae TEXT,
  factura_numero TEXT,
  factura_pdf_path TEXT,
  invoice_email_sent INTEGER NOT NULL DEFAULT 0
);
`);

function addColumnIfMissing(table, column, definition) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  if (!existing.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

addColumnIfMissing('activities', 'horario', 'TEXT');
addColumnIfMissing('activities', 'telefono_contacto', 'TEXT');
addColumnIfMissing('activities', 'imagen_url', 'TEXT');
addColumnIfMissing('payments', 'mp_preference_id', 'TEXT');
addColumnIfMissing('payments', 'mp_payment_id', 'TEXT');
addColumnIfMissing('payments', 'factura_cae', 'TEXT');
addColumnIfMissing('payments', 'factura_numero', 'TEXT');
addColumnIfMissing('payments', 'factura_pdf_path', 'TEXT');
addColumnIfMissing('payments', 'invoice_email_sent', "INTEGER NOT NULL DEFAULT 0");
addColumnIfMissing('payments', 'monto', 'REAL');
addColumnIfMissing('users', 'reset_token_hash', 'TEXT');
addColumnIfMissing('users', 'reset_token_expires', 'INTEGER');

module.exports = db;
