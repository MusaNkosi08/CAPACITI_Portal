/**
 * One place for security-relevant settings, validated at boot.
 * The server refuses to start in production with unsafe values.
 */
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const isProd = process.env.NODE_ENV === 'production';
const bool = (v, fallback) => (v === undefined || v === '' ? fallback : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

let jwtSecret = process.env.JWT_SECRET || '';
if (jwtSecret.length < 32) {
  if (isProd) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production. Refusing to start.');
  }
  // Development: a random secret per boot. Sessions end on restart, but no
  // well-known secret ever exists that could be used to forge tokens.
  jwtSecret = crypto.randomBytes(48).toString('hex');
  console.warn('[config] JWT_SECRET missing or shorter than 32 characters. Using a random per-boot secret (sessions reset on restart).');
}

const demoMode = bool(process.env.DEMO_MODE, false);
if (isProd && demoMode) {
  console.warn('[config] DEMO_MODE is on in production. Demo controls and demo shortcuts are exposed.');
}

const seedPassword = process.env.SEED_TDC_PASSWORD || (isProd ? '' : 'Password123!');
if (isProd && seedPassword.length < 12) {
  throw new Error('SEED_TDC_PASSWORD must be set (12+ characters) in production. Refusing to start.');
}

const capacitiDomain = (process.env.CAPACITI_DOMAIN || 'capaciti.org.za').toLowerCase();

module.exports = {
  isProd,
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  demoMode,
  capacitiDomain,
  // Off by default: recruiters sign in straight away. Turn on to have a TDC approve each new recruiter.
  recruiterApproval: bool(process.env.RECRUITER_APPROVAL, false),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  trustProxy: process.env.TRUST_PROXY || false,
  seedEmail: (process.env.SEED_TDC_EMAIL || `tdc.lead@tdc.${capacitiDomain}`).toLowerCase(),
  seedPassword,
  smtp: process.env.SMTP_HOST
    ? {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: bool(process.env.SMTP_SECURE, false),
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      }
    : null,
  mailFrom: process.env.MAIL_FROM || `CAPACITI Placement Portal <no-reply@${capacitiDomain}>`,
};
