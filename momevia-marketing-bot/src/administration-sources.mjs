import { all } from './store.mjs';
import { evidenceCounts, readAttempt } from './sources/index.mjs';
import { inspectSocial, isSocial, sampleSocial } from './sources/social.mjs';
import { rss } from './sources/rss.mjs';


const providers = ['rss', 'manual', 'calendar', 'threads', 'instagram', 'facebook', 'tiktok', 'youtube'];
const fail = status => { throw Object.assign(new Error('Unavailable'), { status }); };

function permissions(c, key) {
  if (isSocial(key)) {
    const checked = inspectSocial(c, key);
    const provider = c.env.SOCIAL_FIXTURES?.[c.g]?.[key];
    const spec = key === 'facebook' ? provider?.pages?.[(checked.index ?? 1) - 1] : provider;
    return {
      configured: Boolean(provider), allowed: Boolean(checked.available),
      useDefaults: key !== 'youtube' && spec?.useDefaults === true,
      useApprovedQueries: Boolean(checked.available && checked.reused)
    };
  }
  const configured = key === 'rss'
    ? typeof c.env.RSS_FIXTURE === 'string' || typeof c.env.SOURCE_FIXTURE === 'function'
    : key === 'manual' || Boolean(c.s.holidays.length);
  return { configured, allowed: configured, useDefaults: false, useApprovedQueries: false };
}

export async function sources(c) {
  const rows = await all(c.db, 'SELECT source,state,checked,retry,detail FROM sources WHERE g=?', c.g);
  const counts = await evidenceCounts({ ...c, s: { ...c.s, allowStale: false } });
  return providers.map(key => {
    const permission = permissions(c, key);
    const selected = c.s.sources.includes(key);
    const row = rows.find(r => r.source === key);
    const sample = counts.find(r => r.source === key);
    const attempt = readAttempt(row);
    const current = attempt.mode === 'mock' && attempt.region === c.s.region;
    const count = isSocial(key) ? current && permission.allowed ? attempt.received ?? null : null
      : row || sample ? sample?.included ?? 0 : null;
    let state;
    if (!permission.configured) state = 'unconfigured';
    else if (!permission.allowed) state = 'restricted';
    else if (!row) state = count ? 'ready' : sample ? 'stale' : 'never';
    else if (!current) state = 'stale';
    else if (row.state === 'waiting') state = 'restricted';
    else if (row.state === 'quota') state = 'quota';
    else if (!['active', 'mock'].includes(row.state)) state = 'error';
    else if (attempt.received === 0) state = 'empty';
    else if (isSocial(key) || !count) state = 'stale';
    else state = 'ready';
    const inspectable = c.editable && c.grant.permissions.includes('content') &&
      selected && permission.allowed && (key === 'rss' || isSocial(key)) && !(row?.retry > c.now);
    return { key, selected, ...permission, count, state, checked: row?.checked ?? null, retry: row?.retry ?? null,
      inspectable, stale: Boolean(sample?.total > 0 && !sample.included) };
  });
}

export async function inspect(c, input, snapshot) {
  const { context, section, key } = input;
  if (section !== 'sources' || Object.keys(input).length !== 5 || !providers.includes(key) ||
      !c.grant.permissions.includes('content') || !c.grant.permissions.includes(section)) fail(403);
  const fixture = c.env.SOURCE_FIXTURE;
  const check = async () => {
    const live = { ...c, now: c.env.CLOCK?.() ?? Date.now() };
    await snapshot(live, section);
    if (context !== live.context || fixture !== c.env.SOURCE_FIXTURE) fail(409);
    if (!(await sources(live)).some(row => row.key === key && row.inspectable)) fail(403);
    await c.check();
    return live;
  };
  const state = await check();
  try {
    const count = key === 'rss' ? (await rss(state, check)).length :
      await sampleSocial(state, key, inspectSocial(state, key).index, check);
    await check();
    return { state: count ? 'ready' : 'empty', count };
  } catch (error) {
    await check();
    if (error.status) throw error;
    return { state: error.state === 'waiting' ? 'restricted' : error.state === 'quota' ? 'quota' : 'error',
      count: null, retry: error.retryAt ?? null };
  }
}
