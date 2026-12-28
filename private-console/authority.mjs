import { randomUUID, randomBytes } from 'node:crypto';

export function runningChecks() {
  return process.env.NODE_ENV !== 'production' && Boolean(process.env.NODE_TEST_CONTEXT);
}

const secret = () => randomBytes(32).toString('base64url');
const minute = 60_000;
const rights = ['open', 'status', 'content', 'profile', 'sources', 'schedule', 'ai', 'approve'];
export function requireAccess(ok, status = 403) {
  if (!ok) throw Object.assign(new Error('Access unavailable'), { status });
}

// Local authority. The operator and IdP capabilities never go to either HTTP client.
export function authority({ environment, bot, origin, verify, now = Date.now, audit }) {
  requireAccess(environment === 'qa' && runningChecks() && typeof audit === 'function');
  const grants = new Map(), pending = new Map(), sessions = new Map(), limits = new Map();
  const features = new Set();
  let revision = 0;
  function record(event, actor, operator, version) {
    audit({ at: now(), event, actor, operator, revision: version, environment });
  }
  function retire(actor) {
    for (const map of [sessions, pending]) {
      for (const [id, row] of map) if (!actor || row.actor === actor) map.delete(id);
    }
  }
  function revoke(operator, actor) {
    requireAccess(operator && actor && operator !== actor);
    grants.delete(actor);
    retire(actor);
    record('revoke', actor, operator, ++revision);
  }
  function grant(operator, input) {
    const { actor, device, scopes, expires } = structuredClone(input);
    requireAccess(operator && actor && operator !== actor && device && Number.isSafeInteger(expires) && expires > now());
    requireAccess(input.environment === environment && input.bot === bot && Array.isArray(scopes) && scopes.length);
    const ids = new Set();
    for (const scope of scopes) {
      const { id, g, topic, member, permissions, label } = scope;
      requireAccess(typeof id === 'string' && id && !ids.has(id) && typeof label === 'string' && label);
      requireAccess(typeof g === 'string' && g.startsWith(bot + ':') && typeof member === 'string' && member);
      requireAccess(topic === null || Number.isSafeInteger(topic) && topic >= 0);
      requireAccess(Array.isArray(permissions) && permissions.includes('open') && permissions.every(p => rights.includes(p)));
      ids.add(id);
    }
    retire(actor);
    record('grant', actor, operator, ++revision);
    grants.set(actor, { device, scopes, expires, revision });
  }
  function configure(list) {
    requireAccess(list.every(key => ['route', 'read', 'profile', 'sources', 'schedule', 'ai', 'approve', 'external'].includes(key)));
    retire();
    features.clear();
    for (const key of list) features.add(key);
  }
  const enabled = () => features.has('route') && features.has('read');
  function allow(actor) {
    const row = grants.get(actor);
    return enabled() && row && row.expires > now() ? row : null;
  }
  function throttle(key, count) {
    const time = now();
    const entry = limits.get(key);
    const next = entry?.until > time ? entry : { attempts: 0, until: time + minute };
    limits.set(key, next);
    requireAccess(++next.attempts <= count, 429);
    if (limits.size > 256) for (const [k, v] of limits) if (v.until <= time) limits.delete(k);
  }
  async function current(row) {
    const identity = await row.recheck();
    const grant = allow(row.actor);
    requireAccess(grant && grant.revision === row.revision && identity?.actor === row.actor &&
      identity.binding === row.binding && identity.version === row.version);
    return grant;
  }
  async function begin(identity, recheck) {
    const { actor, version, binding } = identity;
    const grant = allow(actor);
    requireAccess(grant && binding && version && typeof recheck === 'function');
    throttle('open:' + actor, 5);
    retire(actor);
    const row = { actor, binding, version, revision: grant.revision, recheck, started: now() };
    const id = secret();
    pending.set(id, row);
    const challenge = Object.freeze({ actor, binding, origin, environment, device: grant.device, attempt: randomUUID() });
    try {
      const proof = await verify(challenge);
      await current(row);
      requireAccess(pending.get(id) === row && now() < row.started + 2 * minute && proof?.verified === true &&
        proof.method === 'mfa' && proof.issued >= row.started && proof.issued <= now() &&
        Object.keys(challenge).every(k => challenge[k] === proof[k]));
      row.verified = true;
      record('verified', actor, undefined, row.revision);
      return id;
    } catch {
      pending.delete(id);
      record('denied', actor, undefined, row.revision);
      requireAccess(false);
    }
  }
  async function consume(id, identity, phase) {
    const row = pending.get(id);
    requireAccess(row && row.verified && row.actor === identity.actor && row.binding === identity.binding &&
      row.version === identity.version && !row[phase] && (phase === 'shell' || phase === 'frame' && row.shell));
    row[phase] = true;
    await current(row);
    requireAccess(pending.get(id) === row && now() < row.started + 2 * minute);
    if (phase === 'shell') return;
    pending.delete(id);
    const ref = secret();
    sessions.set(ref, { ...row, session: randomUUID(), created: now(), last: now() });
    return ref;
  }
  async function lookup(ref, interact = false) {
    const row = sessions.get(ref);
    requireAccess(row);
    try {
      const grant = await current(row);
      requireAccess(sessions.get(ref) === row && now() < row.last + 15 * minute && now() < row.created + 480 * minute);
      if (interact) {
        throttle('action:' + row.actor, 90);
        row.last = now();
      }
      return { row, grant };
    } catch (error) {
      sessions.delete(ref);
      throw error;
    }
  }
  const permissions = scope => scope.permissions.filter(p => ['open', 'status', 'content'].includes(p) || features.has(p));
  async function groups(ref) {
    const { grant } = await lookup(ref);
    return grant.scopes.filter(s => s.permissions.includes('status')).map(scope => ({
      id: scope.id, label: scope.label, environment, permissions: permissions(scope),
    }));
  }
  async function authorize(ref, group) {
    const { row, grant } = await lookup(ref);
    const scope = grant.scopes.find(s => s.id === group && s.permissions.includes('status'));
    requireAccess(scope);
    const { actor, session, revision } = row;
    const { g, topic, member } = scope;
    return { actor, environment, bot, g, topic, member, permissions: permissions(scope), session, revision };
  }
  return {
    operator: { grant, revoke, configure, retire },
    gate: { enabled, allowed: actor => Boolean(allow(actor)), begin, consume, retire },
    child: { lookup: async (ref, interact) => { await lookup(ref, interact); }, groups },
    authorize,
  };
}
