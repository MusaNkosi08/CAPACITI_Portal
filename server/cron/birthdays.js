const cron = require('node-cron');
const { db, tx } = require('../db/db');
const { notify } = require('../services/notifications');
const sse = require('../services/sse');
const { TZ, todayISO, todayMonthDay } = require('../services/dates');

const birthdaysToday = db.prepare(
  `SELECT id, name, role, stream FROM users
   WHERE birthday IS NOT NULL AND substr(birthday, 6, 5) = ?`
);
const alreadyRan = db.prepare('SELECT 1 FROM birthday_runs WHERE user_id = ? AND run_date = ?');
const markRan = db.prepare('INSERT OR IGNORE INTO birthday_runs (user_id, run_date) VALUES (?, ?)');
// Peers: everyone in the same stream, plus all TDCs (they look after every cohort).
const peersOf = db.prepare(
  `SELECT id FROM users WHERE id <> ? AND ((? IS NOT NULL AND stream = ?) OR role = 'tdc')`
);

/**
 * For every user whose birthday is today and who has not been celebrated yet:
 * notify them, notify their stream peers, and broadcast a live 'birthday' event.
 * Idempotent per user per day, so cron, boot catch-up and registration can all call it.
 * @param {number[]=} onlyUserIds limit the run to these users
 */
function runBirthdayJob(onlyUserIds) {
  const date = todayISO();
  let people = birthdaysToday.all(todayMonthDay());
  if (onlyUserIds) people = people.filter((p) => onlyUserIds.includes(p.id));

  const celebrated = [];
  for (const person of people) {
    const fresh = tx(() => {
      if (alreadyRan.get(person.id, date)) return false;
      markRan.run(person.id, date);
      return true;
    });
    if (!fresh) continue;

    notify(person.id, {
      type: 'birthday',
      key: 'notifications.birthdaySelf',
      params: { name: person.name },
      link: '/calendar',
    });
    for (const peer of peersOf.all(person.id, person.stream, person.stream)) {
      notify(peer.id, {
        type: 'birthday',
        key: 'notifications.birthdayPeer',
        params: { name: person.name },
        link: '/feed',
      });
    }
    sse.broadcast(
      (c) => c.userId !== person.id && ((person.stream && c.stream === person.stream) || c.role === 'tdc' || c.role === 'tech_team'),
      'birthday',
      { userId: person.id, name: person.name, stream: person.stream, date }
    );
    celebrated.push(person.id);
  }
  return celebrated;
}

function startBirthdayCron() {
  // Daily at 00:00 in the configured timezone.
  cron.schedule('0 0 * * *', () => {
    try {
      const ids = runBirthdayJob();
      console.log(`[cron] birthday job ran, celebrated ${ids.length} user(s)`);
    } catch (e) {
      console.error('[cron] birthday job failed', e);
    }
  }, { timezone: TZ });
  // Catch up if the server was down at midnight.
  runBirthdayJob();
}

module.exports = { runBirthdayJob, startBirthdayCron };
