/**
 * Transactional email (recruiter approval). With SMTP_HOST set, mail goes out through nodemailer.
 * Without it (local development), each email is printed to the server console
 * so you can open the link.
 */
const nodemailer = require('nodemailer');
const config = require('./config');

const transport = config.smtp ? nodemailer.createTransport(config.smtp) : null;

function isConfigured() {
  return Boolean(transport);
}

const base = config.clientOrigin.replace(/\/$/, '');
const links = {
  login: () => `${base}/login`,
};

// Plain-text emails. English for every language for now; the portal itself
// shows each person's own language.
const TEMPLATES = {
  approved: ({ name, link }) => ({
    subject: 'Your recruiter account is approved',
    text:
      `Hi ${name},\n\n` +
      `A CAPACITI TDC has approved your recruiter account. You can sign in now:\n${link}\n`,
  }),
};

async function send(template, { to, name, link }) {
  const build = TEMPLATES[template];
  if (!build) throw new Error(`Unknown email template: ${template}`);
  const { subject, text } = build({ name, link });
  if (!transport) {
    console.log(`\n[mail:${template}] to ${to}\n[mail] ${subject}\n[mail] ${link}\n`);
    return { delivered: false };
  }
  try {
    await transport.sendMail({ from: config.mailFrom, to, subject, text });
    return { delivered: true };
  } catch (e) {
    // Never fail the request because mail is down.
    console.error(`[mail:${template}] failed for ${to}: ${e.message}`);
    return { delivered: false };
  }
}

module.exports = { send, links, isConfigured };
