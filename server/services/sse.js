/**
 * Server-Sent Events hub. One long-lived /api/stream connection per tab;
 * a user can have several tabs, so we keep a Set per user id.
 */
const clients = new Map(); // userId -> Set<{ res, role, stream }>

function addClient(user, res) {
  const entry = { res, role: user.role, stream: user.stream };
  if (!clients.has(user.id)) clients.set(user.id, new Set());
  clients.get(user.id).add(entry);
  return () => {
    const set = clients.get(user.id);
    if (!set) return;
    set.delete(entry);
    if (set.size === 0) clients.delete(user.id);
  };
}

function write(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    /* connection already closed; cleanup happens on 'close' */
  }
}

/** Push an event to every open tab of one user. */
function sendToUser(userId, event, data) {
  const set = clients.get(userId);
  if (!set) return 0;
  for (const c of set) write(c.res, event, data);
  return set.size;
}

function sendToUsers(userIds, event, data) {
  for (const id of new Set(userIds)) sendToUser(id, event, data);
}

/** Push to every connected user for whom predicate({ userId, role, stream }) is true. */
function broadcast(predicate, event, data) {
  for (const [userId, set] of clients) {
    for (const c of set) {
      if (predicate({ userId, role: c.role, stream: c.stream })) write(c.res, event, data);
    }
  }
}

function sendToRole(role, event, data) {
  broadcast((c) => c.role === role, event, data);
}

function connectedCount() {
  let n = 0;
  for (const set of clients.values()) n += set.size;
  return n;
}

// Keep proxies and browsers from timing the stream out.
const heartbeat = setInterval(() => {
  for (const set of clients.values()) {
    for (const c of set) {
      try { c.res.write(': ping\n\n'); } catch { /* ignore */ }
    }
  }
}, 25000);
heartbeat.unref();

module.exports = { addClient, sendToUser, sendToUsers, broadcast, sendToRole, connectedCount };
