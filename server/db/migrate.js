const { db, tx } = require('./db');
const config = require('../services/config');

/**
 * Data fixes for databases created by earlier versions. Safe to run on every
 * boot: each statement only touches rows that still need it.
 */
function migrateData() {
  return tx(() => {
    const changes = {};
    // Email confirmation was removed: unlock anyone created while it existed.
    changes.unlocked = db.prepare('UPDATE users SET email_verified = 1 WHERE email_verified = 0').run().changes;
    // Streams are now Web Development, Software Engineering, IT Support,
    // Data Analytics and Cloud Computing.
    for (const table of ['users', 'candidates', 'certificates', 'events', 'feed_posts']) {
      db.prepare(`UPDATE ${table} SET stream = 'Software Engineering' WHERE stream = 'Software Development'`).run();
    }
    // Only candidates belong to a stream.
    changes.streamCleared = db.prepare("UPDATE users SET stream = NULL WHERE role <> 'candidate' AND stream IS NOT NULL").run().changes;
    // With recruiter approval switched off, nobody should stay stuck waiting.
    if (!config.recruiterApproval) {
      changes.approved = db.prepare('UPDATE users SET approved = 1 WHERE approved = 0').run().changes;
    }
    return changes;
  });
}

module.exports = { migrateData };
