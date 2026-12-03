const TZ = process.env.TZ || 'Africa/Johannesburg';

/** Today's date as YYYY-MM-DD in the configured timezone. */
function todayISO(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** MM-DD for today, used to match birthdays stored as YYYY-MM-DD. */
function todayMonthDay() {
  return todayISO().slice(5);
}

function isValidISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function isValidDateTime(s) {
  return typeof s === 'string' && s.length >= 10 && !Number.isNaN(new Date(s).getTime());
}

function daysSince(sqliteTimestamp) {
  if (!sqliteTimestamp) return 0;
  const t = new Date(sqliteTimestamp.replace(' ', 'T') + (sqliteTimestamp.includes('Z') ? '' : 'Z')).getTime();
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

module.exports = { TZ, todayISO, todayMonthDay, isValidISODate, isValidDateTime, daysSince };
