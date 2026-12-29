import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const minute = 60_000;
export const lifetime = 8 * 60 * minute;
const idle = 15 * minute;
const codeLifetime = 2 * minute;

export function requireAccess(ok, status = 403) {
  if (!ok) throw Object.assign(new Error('Access unavailable'), { status });
}

// A marketing unlock is bound to one live website session and its current role.
export function authority({ sendMail, now = Date.now }) {
  const pending = new Map();
  const sessions = new Map();
  const quotas = new Map();
  const secret = randomBytes(32);
  const digest = (...parts) => createHmac('sha256', secret).update(JSON.stringify(parts)).digest();
  const binding = user => digest('session', user.actor, user.binding, user.version, user.email).toString('hex');

  function prune() {
    const time = now();
    for (const [id, row] of pending) if (row.until <= time) pending.delete(id);
    for (const [id, row] of sessions) if (row.until <= time || row.last + idle <= time) sessions.delete(id);
    for (const [id, row] of quotas) if (row.until <= time) quotas.delete(id);
  }

  function allow(key, limit, windowMs) {
    let row = quotas.get(key);
    if (!row || row.until <= now()) {
      requireAccess(quotas.size < 2048, 429);
      row = { count: 0, until: now() + windowMs };
      quotas.set(key, row);
    }
    requireAccess(++row.count <= limit, 429);
  }

  async function requestCode(user, checkGrant) {
    prune();
    requireAccess(typeof sendMail === 'function' && user.email, 503);
    allow('send:' + user.actor, 1, minute);
    allow('open:' + user.actor, 5, 15 * minute);
    const session = binding(user);
    await checkGrant(session);
    requireAccess(pending.size < 256, 429);
    const code = String(randomInt(100_000_000)).padStart(8, '0');
    pending.set(user.actor, { session, proof: digest(session, code), until: now() + codeLifetime, attempts: 0 });
    await sendMail({
      to: user.email,
      subject: 'Momevia · Mã truy cập quản trị Marketing',
      text: 'Mã mở trang quản trị Marketing của bạn là ' + code + '. Mã dùng một lần trong 2 phút. Giữ mã này riêng tư.',
    });
  }

  function verify(user, code) {
    prune();
    const row = pending.get(user.actor);
    const session = binding(user);
    requireAccess(row && row.session === session, 422);
    row.attempts++;
    if (row.attempts >= 5) pending.delete(user.actor);
    requireAccess(typeof code === 'string' && /^\d{8}$/.test(code) &&
      timingSafeEqual(row.proof, digest(session, code)), 422);
    pending.delete(user.actor);
    requireAccess(sessions.size < 512, 429);
    const ref = randomBytes(32).toString('base64url');
    sessions.set(session, { ref, last: now(), until: now() + lifetime });
    return ref;
  }

  function lookup(user, ref, interact = false) {
    prune();
    const session = binding(user);
    const row = sessions.get(session);
    if (!row || row.ref !== ref) return null;
    if (interact) {
      allow('action:' + user.actor, 90, minute);
      row.last = now();
    }
    return session;
  }

  function lock(user, ref) {
    const session = lookup(user, ref);
    if (session) sessions.delete(session);
  }

  return { requestCode, verify, lookup, lock, binding };
}
