import { all } from './store.mjs';
import { evidenceCounts, readAttempt } from './sources/index.mjs';
import { inspectSocial, isSocial } from './sources/social.mjs';
import { modeOf } from './sources/rss-buffer.mjs';


const providers = ['rss', 'manual', 'calendar', 'threads', 'instagram', 'facebook', 'tiktok', 'youtube'];
const googleTrends = 'https://trends.google.com/trending/rss';

function permissions(c, key, connections) {
  if (isSocial(key)) {
    const checked = inspectSocial(c, key);
    const provider = connections?.[key];
    const spec = key === 'facebook' ? provider?.pages?.[(checked.index ?? 1) - 1] : provider;
    return {
      configured: Boolean(provider), allowed: Boolean(checked.available),
      useDefaults: key !== 'youtube' && spec?.useDefaults === true,
      useApprovedQueries: Boolean(checked.available && checked.reused)
    };
  }
  const configured = key === 'rss'
    ? (c.env.RSS_ENDPOINT ?? googleTrends) === googleTrends && /^[A-Z]{2}$/.test(c.s.region)
    : key === 'manual' || Boolean(c.s.holidays.length);
  const allowed = configured && (key !== 'rss' || c.env.SOURCE_NETWORK === 'authorized');
  return { configured, allowed, useDefaults: false, useApprovedQueries: false };
}

export async function sources(c) {
  const rows = await all(c.db, 'SELECT source,state,checked,retry,detail FROM sources WHERE g=?', c.g);
  const counts = await evidenceCounts({ ...c, s: { ...c.s, allowStale: false } });
  let connections;
  try { connections = JSON.parse(c.env.BOT_SOCIAL ?? '{}')?.[c.g]; } catch { connections = null; }
  return providers.map(key => {
    const permission = permissions(c, key, connections);
    const selected = c.s.sources.includes(key);
    const row = rows.find(r => r.source === key);
    const sample = counts.find(r => r.source === key);
    const attempt = readAttempt(row);
    const current = attempt.mode === modeOf(c) && attempt.region === c.s.region;
    const count = isSocial(key) ? current && permission.allowed ? attempt.received ?? null : null
      : row || sample ? sample?.included ?? 0 : null;
    let state;
    if (!permission.configured) state = 'unconfigured';
    else if (!permission.allowed) state = 'restricted';
    else if (!row) state = count ? 'ready' : sample ? 'stale' : 'never';
    else if (!current) state = 'stale';
    else if (row.state === 'waiting') state = 'restricted';
    else if (row.state === 'quota') state = 'quota';
    else if (row.state !== 'active') state = 'error';
    else if (attempt.received === 0) state = 'empty';
    else if (!count || isSocial(key) && row.checked < c.now - c.s.lookbackHours * 3600000) state = 'stale';
    else state = 'ready';
    return { key, selected, ...permission, count, state, checked: row?.checked ?? null, retry: row?.retry ?? null,
      inspectable: false, stale: Boolean(sample?.total > 0 && !sample.included) };
  });
}
