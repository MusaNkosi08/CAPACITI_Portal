const path = require('path');
const fs = require('fs');
const config = require('./services/config'); // loads .env and validates security settings first
const ai = require('./services/ai');

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const { db } = require('./db/db');
const { seed, SEED_EMAIL } = require('./db/seed');
const { requireAuth } = require('./middleware/auth');
const { requireRole } = require('./middleware/roles');
const limits = require('./middleware/rateLimit');
const { errorHandler, notFoundHandler } = require('./middleware/error');
const { DIRS } = require('./services/uploads');
const { startBirthdayCron, runBirthdayJob } = require('./cron/birthdays');
const mailer = require('./services/mailer');
const sse = require('./services/sse');

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.disable('x-powered-by');
// Behind a load balancer or reverse proxy, set TRUST_PROXY (e.g. 1) so rate
// limits see real client IPs and secure cookies work.
if (config.trustProxy) app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy);

// Security headers. The CSP fits the built client served by this server.
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"], // FullCalendar and Vue style bindings
      'img-src': ["'self'", 'data:', 'blob:'],
      'font-src': ["'self'", 'data:'],
      'connect-src': ["'self'"],
      'worker-src': ["'self'", 'blob:'],
      'object-src': ["'none'"],
      'frame-ancestors': ["'none'"],
      'upgrade-insecure-requests': config.isProd ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  hsts: config.isProd,
}));
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(cookieParser());
app.use('/api', limits.api);

// Large bodies only where files are uploaded; everything else stays small.
const bigJson = express.json({ limit: '8mb' });
const smallJson = express.json({ limit: '100kb' });
const UPLOAD_ROUTES = [/^\/api\/candidates\/\d+\/(cv|projects)$/, /^\/api\/users\/me$/, /^\/api\/feed$/];
app.use((req, res, next) => (UPLOAD_ROUTES.some((r) => r.test(req.path)) ? bigJson : smallJson)(req, res, next));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, sseClients: sse.connectedCount() });
});

// Public settings the client needs before sign-in. Nothing secret.
app.get('/api/config', (req, res) => {
  res.json({
    demoMode: config.demoMode,
    capacitiDomain: config.capacitiDomain,
    recruiterApproval: config.recruiterApproval,
    mailConfigured: mailer.isConfigured(),
    // true: the assistant, CV help and interview feedback use the AI provider.
    // false: they use the built-in offline coach. Only true/false is exposed.
    aiConfigured: ai.isConfigured(),
  });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/candidates', require('./routes/candidates'));
app.use('/api/candidates', require('./routes/projects'));
app.use('/api/scorecards', require('./routes/scorecards'));
app.use('/api/certificates', require('./routes/certificates'));
app.use('/api/interviews', require('./routes/interviews'));
app.use('/api/events', require('./routes/events'));
app.use('/api/feed', require('./routes/feed'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/cv', require('./routes/cv'));
app.use('/api/practice', require('./routes/practice'));
app.use('/api/stream', require('./routes/stream'));

// Demo control: run the midnight birthday job now. Exists only with DEMO_MODE on.
if (config.demoMode) {
  app.post('/api/demo/birthdays', requireAuth, requireRole(['tdc']), (req, res) => {
    res.json({ celebrated: runBirthdayJob().length });
  });
}

// Images (avatars, project shots, feed images) for signed-in users only.
// CVs live in uploads/private and are only served through /api/candidates/:id/cv.
// Images (avatars, project shots, feed images) use long random file names, so the
// URL itself is the key. No session needed, which lets every tab load them
// whichever role it's signed in as. CVs are never served from here: they stay in
// uploads/private and go through the access-checked /api/candidates/:id/cv.
app.use('/uploads/img', express.static(DIRS.img, { fallthrough: false, maxAge: '1h', setHeaders: (res) => res.setHeader('Cache-Control', 'private, max-age=3600') }));

app.use('/api', notFoundHandler);

// Production: serve the built client if it exists.
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|uploads).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use(errorHandler);

const { migrateData } = require('./db/migrate');
migrateData();
const { created } = seed();
if (created) console.log(`[seed] created ${SEED_EMAIL}${config.isProd ? '' : ' / Password123!'}`);
startBirthdayCron();

const server = app.listen(PORT, () => {
  const users = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  console.log(`CAPACITI Placement Portal API on http://localhost:${PORT} (${users} user(s))`);
  console.log(`[config] demo mode ${config.demoMode ? 'ON' : 'off'} · recruiter approval ${config.recruiterApproval ? 'ON' : 'off'} · mail ${mailer.isConfigured() ? 'SMTP' : 'console only'}`);
  const aiInfo = ai.describe();
  console.log(aiInfo.configured
    ? `[config] AI: ${aiInfo.model} via ${aiInfo.host}`
    : '[config] AI: not configured, using the built-in offline coach (set AI_API_KEY or AI_BASE_URL to use a model)');
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
