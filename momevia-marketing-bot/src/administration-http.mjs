import { runAdministration } from './administration.mjs';
import { matchesDatabase } from './config.mjs';
import { all } from './store.mjs';
import { fields, validActor, parseGrants, identity, maxBytes } from './admin-grants.mjs';
export { marketingAdminPath } from './admin-grants.mjs';

const token = /^[A-Za-z0-9_-]{43,256}$/;
const sessionRef = /^[0-9a-f]{64}$/;
const encoder = new TextEncoder();
const unavailable = { error: 'Unavailable' };

async function authorized(request, env) {
  const secret = env.MARKETING_ADMIN_KEY;
  const bearer = /^Bearer ([A-Za-z0-9_-]{43,256})$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (typeof secret !== 'string' || !token.test(secret) || !bearer ||
      secret === env.BOT_SECRET || secret === env.BOT_TOKEN ||
      typeof env.BOT_TOKEN === 'string' && secret === env.BOT_TOKEN.split(':')[1]) return false;
  if (typeof env.BOT_SOCIAL === 'string' && env.BOT_SOCIAL) {
    let social;
    try { social = JSON.parse(env.BOT_SOCIAL); } catch { social = null; }
    const values = [social];
    while (values.length) {
      const value = values.pop();
      if (value === secret) return false;
      if (value !== null && typeof value === 'object') values.push(...Object.values(value));
    }
  }
  const expected = encoder.encode(secret);
  const key = await crypto.subtle.importKey('raw', expected, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const signature = await crypto.subtle.sign('HMAC', key, expected);
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(bearer));
}

async function jsonInput(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let chunks = '';
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(chunks + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) return null;
      chunks += decoder.decode(value, { stream: true });
    }
  } catch { return null; }
  finally { await reader.cancel().catch(() => {}); }
}

async function activeRows(db, bot, grants) {
  if (!grants.length) return [];
  const selected = grants.map(({ id, chat, topic, member }) => [id, chat, topic, member]);
  // Kênh chung có topic NULL trước khi chọn đích và 0 sau /settings target here.
  const rows = await all(db, `SELECT json_extract(j.value,'$[0]') AS id, g.target_version AS revision, g.topic
    FROM json_each(?) j JOIN groups g ON g.bot=? AND g.chat=json_extract(j.value,'$[1]')
      AND g.g=g.bot||':'||g.chat AND coalesce(g.topic,0)=coalesce(json_extract(j.value,'$[2]'),0)
    JOIN members m ON m.g=g.g AND m.user=json_extract(j.value,'$[3]') AND m.role='admin'`, JSON.stringify(selected), bot);
  return rows.filter(row => Number.isSafeInteger(row.revision) && row.revision >= 0);
}

function reply(data = unavailable, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

export async function receiveMarketingAdmin(request, env) {
  if (request.method !== 'POST') return reply(unavailable, 405);
  // A server-side fetch implementation may add Sec-Fetch-Mode by itself.
  if (request.url.includes('?') || ['origin', 'cookie', 'referer', 'sec-fetch-site', 'sec-fetch-dest', 'sec-fetch-user']
    .some(header => request.headers.has(header))) {
    return reply(unavailable, 403);
  }
  try {
    const key=env.MARKETING_ADMIN_KEY, source=env.MARKETING_ADMIN_GRANTS, db=env.BOT_DB, tag=env.BOT_DB_TAG;
    const bot = String(env.BOT_ID ?? '');
    const unchanged=()=>env.MARKETING_ADMIN_KEY===key && env.MARKETING_ADMIN_GRANTS===source &&
      env.BOT_DB===db && env.BOT_DB_TAG===tag && String(env.BOT_ID)===bot;
    if (!await authorized(request, env)) return reply(unavailable, 403);
    const type = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
    if (type !== 'application/json') return reply(unavailable, 415);
    const body = await jsonInput(request);
    if (!fields(body, ['actor', 'session', 'input']) || !validActor(body.actor) ||
        typeof body.session !== 'string' || !sessionRef.test(body.session) || !body.input ||
        typeof body.input !== 'object' || Array.isArray(body.input)) return reply(unavailable, 400);
    const grants = parseGrants(source);
    if (!identity.test(bot) || !grants) return reply(unavailable, 503);
    const candidates = grants.filter(row => row.actor === body.actor &&
      row.permissions.includes('open') && row.permissions.includes('status'));
    const { input, session } = body;
    if (input.action === 'groups') {
      if (!fields(input, ['action'])) return reply(unavailable, 400);
      if (!await matchesDatabase(env)) return reply(unavailable, 503);
      const active = await activeRows(env.BOT_DB, bot, candidates);
      if(!unchanged())return reply(unavailable,403);
      const groups = candidates.filter(row => active.some(entry => entry.id === row.id))
        .map(({ id, label, permissions }) => ({ id, label, permissions }));
      return reply({ groups });
    }
    const chosen = candidates.find(row => row.id === input.group);
    if (!chosen) return reply(unavailable, 403);
    const authorize = async () => {
      if(!unchanged())return null;
      const [current] = await activeRows(env.BOT_DB, bot, [chosen]);
      if (!current||!unchanged()) return null;
      return { ...chosen, bot, session, g: `${bot}:${chosen.chat}`, topic: current.topic, revision: current.revision };
    };
    return reply(await runAdministration({ env, authorize, session, input }));
  } catch (error) {
    return reply(unavailable, [400, 403, 409, 429, 503].includes(error?.status) ? error.status : 503);
  }
}
