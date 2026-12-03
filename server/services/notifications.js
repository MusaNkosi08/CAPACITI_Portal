const { db } = require('../db/db');
const sse = require('./sse');

// Which user preference switch controls each notification type.
const PREF_FOR_TYPE = {
  birthday: 'birthdays',
  feed_post: 'feed',
  stage_change: 'stage',
  release: 'stage',
  interview: 'interviews',
  offer_update: 'interviews',
  scorecard: 'scorecards',
  scorecard_feedback: 'scorecards',
};

const getPrefs = db.prepare('SELECT notification_prefs FROM users WHERE id = ?');
const insert = db.prepare(
  'INSERT INTO notifications (user_id, type, message, link) VALUES (?, ?, ?, ?)'
);
const byId = db.prepare('SELECT * FROM notifications WHERE id = ?');

function wantsType(userId, type) {
  const pref = PREF_FOR_TYPE[type];
  if (!pref) return true;
  const row = getPrefs.get(userId);
  if (!row) return false;
  try {
    const prefs = JSON.parse(row.notification_prefs || '{}');
    return prefs[pref] !== false;
  } catch {
    return true;
  }
}

function serialize(row) {
  let message;
  try { message = JSON.parse(row.message); } catch { message = { key: 'notifications.generic', params: {} }; }
  return {
    id: row.id,
    type: row.type,
    key: message.key,
    params: message.params || {},
    link: row.link,
    isRead: !!row.is_read,
    createdAt: row.created_at,
  };
}

/**
 * Store a notification and push it live. The message is an i18n key + params
 * so each user sees it in their own language.
 * Returns the serialized notification or null when the user opted out.
 */
function notify(userId, { type, key, params = {}, link = null }) {
  if (!userId || !wantsType(userId, type)) return null;
  const info = insert.run(userId, type, JSON.stringify({ key, params }), link);
  const n = serialize(byId.get(info.lastInsertRowid));
  sse.sendToUser(userId, 'notification', n);
  return n;
}

function notifyMany(userIds, payload) {
  return [...new Set(userIds)].map((id) => notify(id, payload)).filter(Boolean);
}

module.exports = { notify, notifyMany, serialize };
