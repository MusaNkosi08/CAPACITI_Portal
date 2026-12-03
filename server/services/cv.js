/**
 * CV builder: data shape, cleaning, prefill and PDF rendering.
 * The PDF uses PDFKit's built-in Helvetica, so text is folded to the
 * characters that font can draw (accents like é and š are kept).
 */
const PDFDocument = require('pdfkit');

const TEMPLATES = ['chevron', 'classic', 'minimal'];
const LIMITS = { experience: 12, education: 8, projects: 10, certifications: 15, languages: 8, skills: 40, bullets: 8 };

const str = (v, max = 200) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const httpUrl = (v) => {
  const s = str(v, 300);
  if (!s) return '';
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'http:' || u.protocol === 'https:' ? withScheme : '';
  } catch {
    return '';
  }
};

function emptyCv() {
  return {
    personal: { fullName: '', headline: '', email: '', phone: '', location: '', linkedin: '', github: '', website: '' },
    summary: '',
    skills: [],
    experience: [],
    education: [],
    projects: [],
    certifications: [],
    languages: [],
    references: '',
  };
}

/** Accept only known fields, of the right types and sizes. */
function clean(input) {
  const d = input && typeof input === 'object' ? input : {};
  const p = d.personal && typeof d.personal === 'object' ? d.personal : {};
  return {
    personal: {
      fullName: str(p.fullName, 80),
      headline: str(p.headline, 120),
      email: str(p.email, 120),
      phone: str(p.phone, 40),
      location: str(p.location, 80),
      linkedin: httpUrl(p.linkedin),
      github: httpUrl(p.github),
      website: httpUrl(p.website),
    },
    summary: str(d.summary, 1200),
    skills: arr(d.skills, LIMITS.skills).map((s) => str(s, 40)).filter(Boolean),
    experience: arr(d.experience, LIMITS.experience).map((e) => ({
      title: str(e && e.title, 100),
      company: str(e && e.company, 100),
      location: str(e && e.location, 80),
      start: str(e && e.start, 20),
      end: str(e && e.end, 20),
      current: !!(e && e.current),
      bullets: arr(e && e.bullets, LIMITS.bullets).map((b) => str(b, 300)).filter(Boolean),
    })),
    education: arr(d.education, LIMITS.education).map((e) => ({
      qualification: str(e && e.qualification, 140),
      institution: str(e && e.institution, 120),
      start: str(e && e.start, 20),
      end: str(e && e.end, 20),
      details: str(e && e.details, 300),
    })),
    projects: arr(d.projects, LIMITS.projects).map((x) => ({
      title: str(x && x.title, 100),
      description: str(x && x.description, 400),
      tech: str(x && x.tech, 160),
      link: httpUrl(x && x.link),
    })),
    certifications: arr(d.certifications, LIMITS.certifications).map((c) => ({
      name: str(c && c.name, 120),
      issuer: str(c && c.issuer, 80),
      year: str(c && c.year, 10),
    })),
    languages: arr(d.languages, LIMITS.languages).map((l) => ({ name: str(l && l.name, 40), level: str(l && l.level, 40) })),
    references: str(d.references, 300),
  };
}

/** A first draft from what the portal already knows about the candidate. */
function prefill({ user, projects }) {
  const cv = emptyCv();
  cv.personal.fullName = user.name || '';
  cv.personal.email = user.email || '';
  cv.projects = (projects || []).slice(0, LIMITS.projects).map((p) => ({
    title: p.title || '',
    description: p.description || '',
    tech: '',
    link: p.live_url || p.repo_url || '',
  }));
  return cv;
}

// ---------------------------------------------------------------- PDF ----

// Characters Helvetica (WinAnsi) can draw beyond basic ASCII.
const WIN_ANSI = new Set([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ']);
function pdfText(s) {
  return [...String(s || '')].map((ch) => {
    if (ch.charCodeAt(0) < 128 || WIN_ANSI.has(ch)) return ch;
    const base = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '');
    return [...base].every((c) => c.charCodeAt(0) < 128) ? base : '';
  }).join('');
}

const THEMES = {
  chevron: { accent: '#D3372E', ink: '#1B2240', muted: '#5A6279', band: '#1B2240', bandText: '#FFFFFF', heading: 'Helvetica-Bold', body: 'Helvetica' },
  classic: { accent: '#1B2240', ink: '#111111', muted: '#444444', band: null, bandText: '#111111', heading: 'Times-Bold', body: 'Times-Roman' },
  minimal: { accent: '#5A6279', ink: '#1B2240', muted: '#5A6279', band: null, bandText: '#1B2240', heading: 'Helvetica-Bold', body: 'Helvetica' },
};

const dates = (start, end, current) => [start, current ? 'Present' : end].filter(Boolean).join(' - ');
const displayUrl = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');

/**
 * Render a CV to a PDF Buffer.
 * @param {object} cv cleaned CV data
 * @param {string} template one of TEMPLATES
 * @param {object} labels section headings (already in the right language)
 */
function renderPdf(cv, template = 'chevron', labels = {}) {
  const L = {
    summary: 'Profile', skills: 'Skills', experience: 'Experience', projects: 'Projects', education: 'Education',
    certifications: 'Certifications', languages: 'Languages', references: 'References', present: 'Present', ...labels,
  };
  const th = THEMES[template] || THEMES.chevron;
  const doc = new PDFDocument({ size: 'A4', margins: { top: 0, bottom: 48, left: 54, right: 54 }, info: { Title: `${pdfText(cv.personal.fullName) || 'CV'}`, Creator: 'CAPACITI Placement Portal' } });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const W = doc.page.width - 108;
  const left = 54;
  const p = cv.personal;
  const contact = [p.email, p.phone, p.location].filter(Boolean).map(pdfText).join('   |   ');
  const links = [p.linkedin, p.github, p.website].filter(Boolean).map((u) => pdfText(displayUrl(u))).join('   |   ');

  // Header
  if (th.band) {
    const bandH = 112 + (links ? 14 : 0);
    doc.rect(0, 0, doc.page.width, bandH).fill(th.band);
    // brand chevrons
    doc.save().lineWidth(5).strokeColor(th.accent);
    doc.moveTo(doc.page.width - 88, 30).lineTo(doc.page.width - 66, 56).lineTo(doc.page.width - 88, 82).stroke();
    doc.moveTo(doc.page.width - 70, 30).lineTo(doc.page.width - 48, 56).lineTo(doc.page.width - 70, 82).stroke();
    doc.restore();
    doc.fillColor(th.bandText).font(th.heading).fontSize(24).text(pdfText(p.fullName) || ' ', left, 30, { width: W - 70 });
    if (p.headline) doc.font(th.body).fontSize(12).fillColor('#FF9A92').text(pdfText(p.headline), { width: W - 70 });
    doc.moveDown(0.4).font(th.body).fontSize(9).fillColor('#D8DBE6');
    if (contact) doc.text(contact, { width: W - 70 });
    if (links) doc.text(links, { width: W - 70 });
    doc.y = bandH + 22;
  } else {
    doc.y = 48;
    const align = template === 'classic' ? 'center' : 'left';
    doc.fillColor(th.ink).font(th.heading).fontSize(template === 'classic' ? 22 : 24).text(pdfText(p.fullName) || ' ', left, doc.y, { width: W, align });
    if (p.headline) doc.font(th.body).fontSize(12).fillColor(th.accent).text(pdfText(p.headline), { width: W, align });
    doc.moveDown(0.3).font(th.body).fontSize(9).fillColor(th.muted);
    if (contact) doc.text(contact, { width: W, align });
    if (links) doc.text(links, { width: W, align });
    doc.moveDown(0.6);
    doc.moveTo(left, doc.y).lineTo(left + W, doc.y).lineWidth(template === 'classic' ? 1 : 0.6).strokeColor(template === 'classic' ? th.ink : '#E4E7EF').stroke();
    doc.moveDown(0.8);
  }

  const ensureSpace = (h) => {
    if (doc.y + h > doc.page.height - doc.page.margins.bottom) {
      doc.addPage({ margins: { top: 48, bottom: 48, left: 54, right: 54 } });
    }
  };

  const section = (title) => {
    ensureSpace(46);
    doc.moveDown(0.5);
    const y = doc.y;
    if (template === 'chevron') {
      doc.save().lineWidth(2.2).strokeColor(th.accent).moveTo(left, y + 2).lineTo(left + 5, y + 6.5).lineTo(left, y + 11).stroke().restore();
      doc.font(th.heading).fontSize(11.5).fillColor(th.ink).text(pdfText(title).toUpperCase(), left + 12, y, { width: W - 12, characterSpacing: 0.8 });
    } else {
      doc.font(th.heading).fontSize(template === 'classic' ? 12.5 : 11).fillColor(th.accent).text(template === 'classic' ? pdfText(title) : pdfText(title).toUpperCase(), left, y, { width: W, characterSpacing: template === 'classic' ? 0 : 1 });
    }
    doc.moveTo(left, doc.y + 2).lineTo(left + W, doc.y + 2).lineWidth(0.5).strokeColor('#E4E7EF').stroke();
    doc.moveDown(0.5);
    doc.x = left;
  };

  const body = (text, opts = {}) => doc.font(th.body).fontSize(10).fillColor(th.ink).text(pdfText(text), left, doc.y, { width: W, lineGap: 2, ...opts });

  const titleLine = (leftText, rightText, sub) => {
    ensureSpace(40);
    const y = doc.y;
    doc.font(th.heading).fontSize(10.5).fillColor(th.ink).text(pdfText(leftText), left, y, { width: W - 130 });
    const afterLeft = doc.y;
    if (rightText) doc.font(th.body).fontSize(9).fillColor(th.muted).text(pdfText(rightText), left + W - 130, y + 1, { width: 130, align: 'right' });
    doc.y = Math.max(afterLeft, doc.y);
    if (sub) doc.font(th.body).fontSize(9.5).fillColor(th.muted).text(pdfText(sub), left, doc.y, { width: W });
    doc.moveDown(0.15);
  };

  const bullets = (items) => {
    for (const b of items) {
      ensureSpace(16);
      const y = doc.y;
      doc.font(th.body).fontSize(10).fillColor(template === 'chevron' ? th.accent : th.muted).text(template === 'chevron' ? '›' : '•', left + 4, y, { width: 10 });
      doc.font(th.body).fontSize(10).fillColor(th.ink).text(pdfText(b), left + 16, y, { width: W - 16, lineGap: 1.5 });
      doc.moveDown(0.1);
    }
  };

  if (cv.summary) {
    section(L.summary);
    body(cv.summary);
  }
  if (cv.skills.length) {
    section(L.skills);
    body(cv.skills.join('   ·   '));
  }
  const exp = cv.experience.filter((e) => e.title || e.company);
  if (exp.length) {
    section(L.experience);
    for (const e of exp) {
      titleLine([e.title, e.company].filter(Boolean).join(', '), dates(e.start, e.end, e.current).replace('Present', L.present), e.location);
      bullets(e.bullets);
      doc.moveDown(0.4);
    }
  }
  const projects = cv.projects.filter((x) => x.title);
  if (projects.length) {
    section(L.projects);
    for (const x of projects) {
      titleLine(x.title, x.link ? displayUrl(x.link) : '', x.tech);
      if (x.description) body(x.description);
      doc.moveDown(0.4);
    }
  }
  const edu = cv.education.filter((e) => e.qualification || e.institution);
  if (edu.length) {
    section(L.education);
    for (const e of edu) {
      titleLine(e.qualification, dates(e.start, e.end), e.institution);
      if (e.details) body(e.details);
      doc.moveDown(0.3);
    }
  }
  const certs = cv.certifications.filter((c) => c.name);
  if (certs.length) {
    section(L.certifications);
    bullets(certs.map((c) => [c.name, c.issuer, c.year].filter(Boolean).join(', ')));
  }
  const langs = cv.languages.filter((l) => l.name);
  if (langs.length) {
    section(L.languages);
    body(langs.map((l) => (l.level ? `${l.name} (${l.level})` : l.name)).join('   ·   '));
  }
  if (cv.references) {
    section(L.references);
    body(cv.references);
  }

  doc.end();
  return done;
}

// --------------------------------------------------------- offline help ----

const ACTION_VERBS = ['Built', 'Developed', 'Designed', 'Implemented', 'Improved', 'Automated', 'Analysed', 'Resolved', 'Led', 'Created', 'Configured', 'Delivered', 'Reduced', 'Increased', 'Supported', 'Tested', 'Deployed', 'Documented', 'Collaborated', 'Optimised'];
const VERB_FOR = [
  [/report|presentation|document/, 'Produced'],
  [/bug|issue|problem|error|fault|ticket/, 'Resolved'],
  [/dashboard|website|web ?site|app|page|feature|api|tool|script|system/, 'Built'],
  [/data|analys|insight|spreadsheet|excel|sql/, 'Analysed'],
  [/test/, 'Tested'],
  [/user|customer|client|staff|help ?desk|support/, 'Supported'],
  [/team|group/, 'Collaborated with'],
  [/server|network|cloud|deploy|install|config/, 'Configured'],
  [/train|teach|mentor/, 'Trained'],
  [/process|manual|automat/, 'Automated'],
];
const WEAK_STARTS = /^(i\s+)?(was\s+)?(responsible for|helped( with)?|worked on|did|tasked with|in charge of|involved in|assisted( with)?)\s+/i;

/** Rule-based suggestions used when no AI provider is configured. */
function offlineAssist(kind, { text = '', context = {} }) {
  const stream = context.stream || 'tech';
  const skills = (context.skills || []).slice(0, 4);
  if (kind === 'summary') {
    const head = context.headline || `${stream} candidate`;
    const skillText = skills.length ? skills.join(', ') : 'modern tools';
    return [
      `${head} with hands-on project experience in ${skillText}. Completing the CAPACITI programme in ${stream}, where I build, test and present working solutions every week. Looking for a role where I can deliver reliable work and keep growing.`,
      `Motivated ${stream} professional who turns problems into working solutions using ${skillText}. Known for clear communication, teamwork and finishing what I start. Ready to contribute from day one.`,
      text ? `${text.trim().replace(/\s+/g, ' ').replace(/^i am /i, '').replace(/^./, (c) => c.toUpperCase())}${/[.!?]$/.test(text.trim()) ? '' : '.'} Currently building practical ${stream} skills on the CAPACITI programme.` : null,
    ].filter(Boolean);
  }
  if (kind === 'bullet') {
    const t = text.trim().replace(/\s+/g, ' ');
    if (!t) return [];
    let core = t.replace(WEAK_STARTS, '').replace(/[.]+$/, '');
    const startsWithVerb = ACTION_VERBS.some((v) => core.toLowerCase().startsWith(v.toLowerCase().slice(0, -2)));
    if (!startsWithVerb) {
      // Pick a verb that fits what the bullet is about, and drop a leading "-ing" word it replaces.
      const lower = core.toLowerCase();
      const verb = VERB_FOR.find(([re]) => re.test(lower));
      core = core.replace(/^\w+ing\s+/i, '');
      core = `${verb ? verb[1] : 'Delivered'} ${core.charAt(0).toLowerCase()}${core.slice(1)}`;
    } else {
      core = core.charAt(0).toUpperCase() + core.slice(1);
    }
    const hasNumber = /\d/.test(core);
    return [
      `${core}.`,
      hasNumber ? `${core}, which helped the team deliver on time.` : `${core}, [add a result, e.g. "used by 20 staff" or "saving 3 hours a week"].`,
      `${core} using ${skills[0] || '[the main tool you used]'}.`,
    ];
  }
  return [];
}

module.exports = { TEMPLATES, emptyCv, clean, prefill, renderPdf, offlineAssist, pdfText };
