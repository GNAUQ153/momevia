// Cổng nội bộ cho QA. Không xuất từ Worker, không nhận lệnh Telegram hoặc env từ client.
import { matchesDatabase } from './config.mjs';
import { first } from './store.mjs';
import { sections, read, snapshot, digest } from './administration-read.mjs';
import { inspect } from './administration-sources.mjs';
import { change, history, validateChange } from './administration-write.mjs';

function reject(status = 403) {
  throw Object.assign(new Error('Unavailable'), { status });
}

function validate(input) {
  const { action, group, section } = input ?? {};
  if (!sections.includes(section)) reject();
  if (typeof group !== 'string' || !group || group.length > 128) reject(400);
  if (action === 'inspect') return;
  if (action !== 'read') return validateChange(input);
  if (Object.keys(input).some(k => !['action', 'group', 'section'].includes(k))) reject(400);
}

function principal(grant, env, environment) {
  if (!grant || grant.environment !== environment || grant.bot !== env.BOT_ID ||
      typeof grant.g !== 'string' || !grant.g.startsWith(grant.bot + ':-') ||
      typeof grant.actor !== 'string' || !grant.actor || grant.actor.length > 128 ||
      typeof grant.session !== 'string' || !grant.session ||
      !Number.isSafeInteger(grant.revision) || grant.revision < 0 ||
      !Array.isArray(grant.permissions) || !grant.permissions.includes('open') ||
      !grant.permissions.includes('status')) reject();
  const { actor, bot, g, topic, member, permissions, session, revision } = grant;
  return { actor, bot, g, topic, member, permissions: [...permissions], session, revision };
}

async function targetFor(db, { g, bot, topic }) {
  const target = await first(db,
    'SELECT target_version, topic FROM groups WHERE g=? AND bot=? AND topic IS ? AND g=bot||\':\'||chat',
    g, bot, topic);
  if (!target) reject();
  return target;
}

// Tham chiếu dịch vụ do cầu nối nội bộ cấp, không lấy từ yêu cầu HTTP.
export function createAdministration({ env, environment, authorize, service, submit }) {
  const previews = new Map();
  return async (caller, sessionRef, input) => {
    if (!service || typeof service !== 'object' || caller !== service || !sessionRef ||
        environment !== 'qa' || env.DELIVERY !== 'mock') reject();
    const request = structuredClone(input);
    validate(request);
    const identify = async () => principal(await authorize(sessionRef, request.group), env, environment);
    const grant = await identify();
    if (request.section === 'profile' && !grant.permissions.includes('content')) reject();
    const db = env.BOT_DB;
    if (!await matchesDatabase(env)) reject(503);
    const target = await targetFor(db, grant);
    const check = async () => {
      if (env.DELIVERY !== 'mock' || db !== env.BOT_DB ||
          target.target_version !== (await targetFor(db, grant)).target_version ||
          JSON.stringify(grant) !== JSON.stringify(await identify())) reject();
    };
    const c = { env, db, grant, g: grant.g, target, now: env.CLOCK?.() ?? Date.now(), check, previews, submit };
    c.actorRef = await digest([environment, grant.actor]);
    const output = request.action === 'inspect' ? await inspect(c, request, snapshot) :
      request.action !== 'read' ? await change(c, request) :
      request.section === 'audit' ? { at: c.now, events: await history(c) } : await read(c, request.section);
    await check();
    return output;
  };
}
