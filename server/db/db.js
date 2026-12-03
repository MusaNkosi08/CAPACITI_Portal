const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const Database = require('better-sqlite3');

const dbFile = path.join(__dirname, '..', process.env.DB_FILE || 'capaciti.db');
const db = new Database(dbFile);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

// Databases created before these columns existed get them added here.
// (CREATE TABLE IF NOT EXISTS never alters an existing table.)
function addColumnIfMissing(table, column, ddl) {
  const exists = db.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name=?`).get(table);
  if (!exists) return;
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}
addColumnIfMissing('users', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('users', 'approved', 'INTEGER NOT NULL DEFAULT 1');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

db.exec(schema);

// Sanity check so a misconfigured build fails loudly instead of silently
// ignoring ON DELETE CASCADE and REFERENCES.
if (db.pragma('foreign_keys', { simple: true }) !== 1) {
  throw new Error('SQLite foreign_keys pragma could not be enabled');
}

/** Run fn inside a transaction and return its result. Throws roll back. */
function tx(fn) {
  return db.transaction(fn)();
}

module.exports = { db, tx, dbFile };
