// Cổng quản trị nội bộ, không nhận lệnh Telegram hoặc cấu hình từ client.
import { matchesDatabase } from './config.mjs';
import { first } from './store.mjs';
import { sections, read, digest } from './administration-read.mjs';
import { change, history, validateChange } from './administration-write.mjs';
import {groupEnvironment} from './group-connections.mjs';
import {connections,canSetConnections} from './administration-connections.mjs';

function reject(status = 403) {
  throw Object.assign(new Error('Unavailable'), { status });
}

function validate(input) {
  const { action, group, section } = input ?? {};
  if (!sections.includes(section)&&section!=='connections') reject();
  if (typeof group !== 'string' || !group || group.length > 128) reject(400);
  if (action !== 'read') return section==='connections'?undefined:validateChange(input);
  if (Object.keys(input).some(k => !['action', 'group', 'section'].includes(k))) reject(400);
}

function principal(grant, env, session) {
  if (!grant || grant.bot !== String(env.BOT_ID ?? '') ||
      typeof grant.g !== 'string' || !grant.g.startsWith(grant.bot + ':-') ||
      typeof grant.actor !== 'string' || !grant.actor || grant.actor.length > 128 ||
      !session || grant.session !== session ||
      !Number.isSafeInteger(grant.revision) || grant.revision < 0 ||
      !Array.isArray(grant.permissions) || !grant.permissions.includes('open') ||
      !grant.permissions.includes('status')) reject();
  const { actor, bot, g, topic, member, permissions, revision } = grant;
  return { actor, bot, g, topic, member, permissions: [...permissions], session, revision, id:grant.id };
}

async function targetFor(db, { g, bot, topic, revision }) {
  const target = await first(db,
    'SELECT target_version, topic FROM groups WHERE g=? AND bot=? AND topic IS ? AND target_version=? AND g=bot||\':\'||chat',
    g, bot, topic, revision);
  if (!target) reject();
  return target;
}

export async function runAdministration({ env, authorize, session, input }) {
  validate(input);
  const db = env.BOT_DB;
  const mode = env.DELIVERY;
  if (!await matchesDatabase(env)) reject(503);
  const identify = async () => principal(await authorize(), env, session);
  const grant = await identify();
  if (input.section==='connections'?!canSetConnections(grant):
    !['overview', 'delivery', 'audit'].includes(input.section) && !grant.permissions.includes(input.section)) reject();
  const target = await targetFor(db, grant);
  const check = async () => {
    if (env.DELIVERY !== mode || db !== env.BOT_DB || JSON.stringify(grant) !== JSON.stringify(await identify())) reject();
  };
  const c = { env:await groupEnvironment(env,grant.g), db, grant, g: grant.g, target, now: env.CLOCK?.() ?? Date.now(), check,
    actorRef: await digest(['live', grant.actor]) };
  const output = input.section==='connections'?await connections(c,input):input.action !== 'read' ? await change(c, input) :
    input.section === 'audit' ? { at: c.now, events: await history(c) } : await read(c, input.section);
  await check();
  return output;
}
