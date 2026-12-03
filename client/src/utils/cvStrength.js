// Scores a CV out of 100 and lists what would improve it. Labels are i18n keys.
const WEAK_START = /^(i\s|i'm\s|responsible for|helped|worked on|tasked with|in charge of|assisted|did\s)/i;

export function cvStrength(cv) {
  const p = cv.personal || {};
  const bullets = (cv.experience || []).flatMap((e) => e.bullets || []).filter((b) => b.trim());
  const descriptions = (cv.projects || []).map((x) => x.description || '').filter(Boolean);
  const words = (cv.summary || '').trim().split(/\s+/).filter(Boolean).length;
  const withNumbers = [...bullets, ...descriptions].filter((t) => /\d/.test(t)).length;
  const strongBullets = bullets.filter((b) => !WEAK_START.test(b.trim())).length;
  const entries = (cv.experience || []).filter((e) => e.title || e.company).length + (cv.projects || []).filter((x) => x.title).length;
  const hasLink = [p.linkedin, p.github, p.website, ...(cv.projects || []).map((x) => x.link)].some(Boolean);

  const checks = [
    { key: 'contact', weight: 10, ok: !!(p.fullName && p.email && p.phone) },
    { key: 'headline', weight: 5, ok: !!p.headline },
    { key: 'summary', weight: 15, ok: words >= 25 && words <= 90, params: { words } },
    { key: 'skills', weight: 10, ok: (cv.skills || []).length >= 6, params: { n: (cv.skills || []).length } },
    { key: 'experience', weight: 15, ok: entries >= 2, params: { n: entries } },
    { key: 'bullets', weight: 10, ok: bullets.length >= 3, params: { n: bullets.length } },
    { key: 'verbs', weight: 10, ok: bullets.length > 0 && strongBullets / bullets.length >= 0.7 },
    { key: 'numbers', weight: 10, ok: withNumbers >= 2, params: { n: withNumbers } },
    { key: 'education', weight: 10, ok: (cv.education || []).some((e) => e.qualification || e.institution) },
    { key: 'links', weight: 5, ok: hasLink },
  ];
  const score = checks.reduce((s, c) => s + (c.ok ? c.weight : 0), 0);
  return { score, checks };
}
