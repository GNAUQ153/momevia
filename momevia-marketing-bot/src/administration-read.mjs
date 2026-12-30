import { all, first, json } from './store.mjs';
import { getSettings, validField } from './settings.mjs';
import { effective } from './team.mjs';
import { nextRuns } from './schedule.mjs';
import { sources } from './administration-sources.mjs';
import { config } from './config.mjs';
import { aiCapability, aiReadiness } from './ai.mjs';
import { profileFields } from './settings-fields.mjs';
import { telegramReceipt } from './diagnostics.mjs';
import { calendarFields, calendarValues, acceptable, versionOf, planCalendar } from './administration-calendar.mjs';
import { currentTicket } from './administration-handoff.mjs';
import { realTarget } from './group-connections.mjs';

export const keys = {
  profile: profileFields,
  sources: ['exclude', 'campaign', 'sources', 'region', 'keywords', 'hashtags', 'holidays',
    'lookbackHours', 'allowStale', 'dedupHours', 'limit', 'empty'],
  schedule: ['scanMinutes', 'timezone', 'quiet', 'approval', 'catchupMinutes', 'mergeWeekly', ...calendarFields],
  ai: ['alertPercent', 'alertsPerDay', 'ai', 'aiModel', 'aiBudgetMicros', 'aiCalls', 'freeOnly']
};
export const sections = ['overview', ...Object.keys(keys), 'delivery', 'audit'];
const sensitive = new Set([...keys.sources.slice(0, 6), 'lookbackHours', ...keys.schedule, ...keys.ai.slice(2)]);
export const confirmation = (c, key) => sensitive.has(key) || Boolean(c.schedule?.active) ||
  Boolean(c.schedule?.scan && key === 'holidays');

export async function digest(value) {
  const data = new TextEncoder().encode(json(value));
  const bytes = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export const progressQuery = `SELECT count(*) parts, count(DISTINCT json_array(topic,kind,period)) periods,
  max(id) last, max(updated) updated FROM deliveries
  WHERE g=? AND topic IS ? AND schedule='calendar' AND state IN ('pending','review','retry','leased')`;

export function impact(c, settings = c.s) {
  const r = c.schedule;
  const scanChanged = Boolean(r && settings.scanMinutes !== r.scan_minutes);
  const next = r ? nextRuns(JSON.parse(r.spec), settings, c.now).map(v => v.date + ' ' + v.time) : [];
  return {
    periods: c.pending.periods, parts: c.pending.parts, timezone: settings.timezone,
    next, active: Boolean(r?.active && r.target === c.target.target_version), scan: Boolean(r?.scan && settings.scanMinutes),
    paused: Boolean(r?.paused_until > c.now), allDayQuiet: Boolean(settings.quiet &&
      settings.quiet.slice(0, 5) === settings.quiet.slice(6)),
    theoretical: true, scanMinutes: settings.scanMinutes, scanChanged,
    nextScan: !scanChanged && r?.scan && settings.scanMinutes ? r.next_scan : null,
    linked: c.target.topic !== null,
    owner: !r ? 'none' : r.owner === c.grant.member ? 'self' : 'other'
  };
}

async function sourceContext(c) {
  // Chỉ đối chiếu phiên bản cài đặt. Không trả kết nối hoặc danh sách đã duyệt.
  const relevant = ['sources', 'region', 'campaign', 'keywords', 'hashtags', 'timezone', 'lookbackHours'];
  return digest([c.context, relevant.map(k => c.versions[k] ?? 0), c.env.RSS_ENDPOINT, c.env.SOURCE_NETWORK]);
}

export async function snapshot(c, section) {
  const { db, g, grant } = c;
  c.group = await getSettings(db, g);
  c.s = c.group;
  c.s = await effective(c);
  c.campaignRevision = c.campaignVersion ?? (c.group.campaign
    ? (await first(db, 'SELECT coalesce(MAX(rev),0) rev FROM campaigns WHERE g=? AND name=?', g, c.group.campaign)).rev
    : 0);
  c.editable = grant.permissions.includes(section) && Boolean(await first(db,
    "SELECT 1 FROM members WHERE g=? AND user=? AND role='admin'", g, grant.member));
  c.schedule = await first(db, 'SELECT * FROM schedules WHERE g=?', g);
  if(section==='schedule'){
    c.calendarVersion=c.schedule?parseInt((await digest([c.schedule.action,c.schedule.rev,c.target])).slice(0,12),16):0;
    Object.assign(c.group,calendarValues(c));
  }
  c.pending = await first(db, progressQuery, g, c.target.topic);
  c.user = 'web:' + c.actorRef;
  c.drafts = {};
  if (grant.permissions.includes('content')) {
    const rows = await all(db, `SELECT field,base,value,token FROM settings_drafts
      WHERE g=? AND user=? AND field IN (SELECT value FROM json_each(?))`, g, c.user, json(keys[section]));
    c.drafts = Object.fromEntries(rows.map(row => [row.field, row]));
  }
  const versions = ['campaign', 'region', 'timezone', 'connectionModes', 'trendSummary', ...keys.schedule, ...keys.ai.slice(2)];
  c.context = await digest([grant, c.target, c.schedule, c.pending, section, c.campaignVersion,
    c.env.DELIVERY, versions.map(key => c.versions[key] ?? 0)]);
  if (section === 'sources') c.context = await sourceContext(c);
}

function fields(c, section) {
  if (!c.grant.permissions.includes('content')) return [];
  return keys[section].map(key => {
    const row = c.drafts[key];
    const rev = versionOf(c,key);
    const source = c.campaignFields.includes(key) ? 'campaign' : rev ? 'group' : 'default';
    const result = {
      key, value: c.group[key], effective: calendarFields.includes(key)?c.group[key]:c.s[key], rev, source,
      editable: c.editable && key !== 'aiModel',
      confirmation: confirmation(c, key), draftRev: Number(row?.token ?? 0)
    };
    if (row) {
      result.draft = JSON.parse(row.value);
      result.draftBase = row.base;
      result.draftValid = acceptable(c,key,result.draft);
    }
    return result;
  });
}

export async function read(c, section) {
  const { db, g, now: at } = c;
  if (section === 'overview') {
    const { periods, parts } = await first(db, progressQuery, g, c.target.topic);
    const {username,mode:configured}=config(c.env);
    const mode=configured==='authorized'&&!realTarget(c.env,g)?'preview':configured;
    const telegram={username:/^\w{1,64}$/.test(username)?username:undefined,
      destination:c.target.topic===null?'unconfirmed':c.target.topic===0?'general':'topic',
      ...await telegramReceipt(db,g,c.grant.member,c.target.topic,0,mode)};
    return { at, linked: c.target.topic !== null, mode, periods, parts, telegram };
  }
  if (section === 'delivery') {
    const deliveries = await all(db, `SELECT state,mode,count(*) parts,
      count(DISTINCT json_array(schedule,kind,period)) periods FROM deliveries
      WHERE g=? AND topic IS ? GROUP BY state,mode`, g, c.target.topic);
    return { at, deliveries };
  }
  await snapshot(c, section);
  const result = { at, context: c.context, fields: fields(c, section) };
  if (section === 'schedule') result.impact = {...impact(c),...planCalendar(c,c.s,[]).impact};
  if(section!=='ai'&&c.editable&&c.grant.permissions.includes('content')){
    const ticket=await currentTicket(c,section);
    if(ticket)result.ticket=ticket;
  }
  if (section === 'ai') {
    const period = new Date(at).toISOString().slice(0, 7);
    const mode = c.s.ai === 'workers' ? 'workers' : 'off';
    const usage = await first(db, `SELECT count(*) calls,coalesce(sum(amount),0) spentMicros
      FROM ai_usage WHERE g=? AND provider=? AND period=? AND state<>'cancelled'`, g, mode, period);
    const detail = mode === 'off' ? 'AI đang tắt cho nhóm.' : aiCapability(c.env, c.s, at);
    const allowed = mode === 'workers' && detail.startsWith('Workers AI · ');
    // Chỉ báo cấu hình và số liệu đã lưu. Màn hình quản trị không gọi nhà cung cấp.
    const readiness = mode==='workers'?await aiReadiness(c):{};
    const accountAllowed = Boolean(allowed && readiness.accountAllowed);
    result.ai = { mode, allowed, period, network: allowed, models: allowed ? [c.s.aiModel] : [], accountAllowed,
      cacheOnly: allowed && Boolean(readiness.issue), issue:readiness.issue,
      detail, ...usage };
  }
  if (section === 'sources') {
    result.sources = await sources(c);
    if (c.grant.permissions.includes('content')) {
      const date = new Intl.DateTimeFormat('sv-SE', { timeZone: c.s.timezone }).format(c.now);
      result.campaigns = await all(c.db, `SELECT name,expires FROM campaigns r WHERE g=? AND expires>=?
        AND rev=(SELECT MAX(rev) FROM campaigns v WHERE r.g=v.g AND r.name=v.name)
        ORDER BY expires,name LIMIT 100`, c.g, date);
    }
  }
  return result;
}
