const bcrypt = require('bcryptjs');
const { db } = require('./db');
const config = require('../services/config');

// The role comes from the address: tdc.<CAPACITI_DOMAIN> means TDC.
const SEED_EMAIL = config.seedEmail;

/**
 * Seeds exactly one account: the TDC lead, already verified and approved.
 * Everything else is created through the register form.
 * Safe to call on every boot.
 */
function seed() {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(SEED_EMAIL);
  if (existing) return { created: false };
  const hash = bcrypt.hashSync(config.seedPassword, 12);
  db.prepare(
    `INSERT INTO users (name, email, password_hash, role, stream, language, theme, email_verified, approved)
     VALUES (?, ?, ?, 'tdc', NULL, 'en', NULL, 1, 1)` // NULL theme: first login follows the device
  ).run('TDC Lead', SEED_EMAIL, hash);
  return { created: true };
}

module.exports = { seed, SEED_EMAIL };

if (require.main === module) {
  const { created } = seed();
  console.log(created ? `Seeded ${SEED_EMAIL}` : `${SEED_EMAIL} already exists`);
}
