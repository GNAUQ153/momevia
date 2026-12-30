import { all, first, json, stmt } from './store.mjs';
import { validField, secret, defaults } from './settings.mjs';
import { keys, snapshot, digest, confirmation, impact, progressQuery } from './administration-read.mjs';
import {canReviewConnections} from './administration-connections.mjs';
import {calendarFields, acceptable, versionOf, planCalendar, calendarWrites} from './administration-calendar.mjs';
import {handoff, finalTicket, cancelTicket} from './administration-handoff.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const integer = x => Number.isSafeInteger(x) && x >= 0;
const fail = (status = 400) => { throw Object.assign(new Error('Unavailable'), { status }); };
const own = (obj, names) => obj && Object.keys(obj).length === names.length && names.every(k => Object.hasOwn(obj, k));
const basic = ['action', 'section', 'group', 'operation'];

function safe(value) {
  if (typeof value === 'string') return !secret(value) &&
    !/(?:token|password|passwd|private[_ -]?key|secret)["']?\s*[=:]|-----BEGIN .*PRIVATE KEY/i.test(value);
  if (Array.isArray(value)) return value.every(safe);
  if (value && typeof value === 'object') return Object.entries(value).every(([k, v]) => safe(k + '=') && safe(v));
  return true;
}

export function validateChange(input) {
  const { section, action, changes, context, operation } = input;
  const transfer=['profile','sources','schedule'].includes(section)&&['handoff','finalize','cancel'].includes(action);
  if (!Object.hasOwn(keys, section) || !transfer&&!['result', 'preview', 'draft', 'apply'].includes(action)) fail(403);
  if (typeof operation !== 'string' || !uuid.test(operation)) fail();
  if(action==='finalize'){
    if(!own(input,[...basic,'context'])||typeof context!=='string'||!/^[0-9a-f]{64}$/.test(context))fail();
    return;
  }
  if (action === 'result'||action==='cancel') {
    if (!own(input, basic)) fail();
    return;
  }
  if (!own(input, [...basic, 'changes', 'context']) || typeof context !== 'string' || !/^[0-9a-f]{64}$/.test(context) ||
      !Array.isArray(changes) || !changes.length || changes.length > 12) fail();
  const seen = new Set();
  for (const item of changes) {
    if (!own(item, ['key', 'value', 'base', 'draftRev']) || !keys[section].includes(item.key) ||
        seen.has(item.key) || !integer(item.base) || !integer(item.draftRev)) fail();
    const { key, value } = item;
    if (key === 'aiModel' || key === 'ai' && value !== 'off') fail();
    if (value === undefined || json(value).length > 4096) fail();
    if (key === 'weights') {
      if (!own(value, Object.keys(defaults.weights)) || !Object.values(value).every(Number.isFinite)) fail();
    } else if (key === 'holidays') {
      if (!Array.isArray(value) || value.some(v =>
        !(own(v, ['date','title']) || own(v, ['date','title','remindDays'])) ||
        typeof v.date !== 'string' || typeof v.title !== 'string' ||
        (Object.hasOwn(v, 'remindDays') && !(Array.isArray(v.remindDays) && v.remindDays.every(Number.isFinite))))) fail();
    } else if (Array.isArray(defaults[key])) {
      if (!Array.isArray(value) || !value.every(v => typeof v === 'string')) fail();
    } else if (value !== null && typeof value === 'object') fail();
    if (!safe(value)) fail();
    seen.add(key);
  }
}

const prefix = 'web:';
const selectEvent = `SELECT event FROM audit WHERE g=? AND CASE WHEN json_valid(event)
  THEN json_extract(event,'$.channel')='web' AND json_extract(event,'$.actor')=? ELSE 0 END`;

export async function history(c) {
  const rows = await all(c.db, selectEvent + ' ORDER BY at DESC,rowid DESC LIMIT 25', c.g, c.actorRef);
  return rows.map(row => {
    const { at, section, action, operation, items } = JSON.parse(row.event);
    const event = { at, section, action, operation, count: items.length };
    if (section==='connections'?canReviewConnections(c.grant,items):
      c.grant.permissions.includes('content') && c.grant.permissions.includes(section)) event.items = items;
    else delete event.operation;
    return event;
  });
}

async function receipt(c, input, fingerprint) {
  const { operation, section } = input;
  const prior = await first(c.db, 'SELECT at FROM operations WHERE g=? AND key=?', c.g, prefix + operation);
  if (!prior) return null;
  const row = await first(c.db, selectEvent + ` AND at=? AND
    CASE WHEN json_valid(event) THEN json_extract(event,'$.operation')=? ELSE 0 END`,
    c.g, c.actorRef, prior.at, operation);
  if (!row) fail(409);
  const event = JSON.parse(row.event);
  if (event.section !== section || fingerprint && event.fingerprint !== fingerprint) fail(409);
  return { at: event.at, items: event.items };
}

function classify(c, action, change) {
  const { key, base, value } = change;
  const rev = versionOf(c,key);
  const draft = c.drafts[key];
  const row = { key, rev, draftRev: Number(draft?.token ?? 0) };
  const same = json(c.group[key]) === json(value) && (rev || !['keywords', 'hashtags'].includes(key));
  if (same && action !== 'draft') return { ...row, status: 'unchanged' };
  if (row.draftRev !== change.draftRev || rev !== base) return { ...row, status: 'conflict', current: c.group[key] };
  if (draft && action === 'draft' && draft.value === json(value) && draft.base === base)
    return { ...row, status: 'unchanged' };
  if (!acceptable(c,key,value)) return { ...row, status: 'invalid' };
  if (action === 'draft') return { ...row, status: 'draft' };
  if (confirmation(c, key)) return { ...row, status: 'review' };
  return { ...row, status: action === 'preview' ? 'preview' : 'applied' };
}

function mutations(c, input, items) {
  const writes = [];
  const { db, g, user, now } = c;
  for (const [i, item] of items.entries()) {
    const { key, status, rev } = item;
    const value = json(input.changes[i].value);
    if (status === 'applied') {
      item.rev++;
      if(!calendarFields.includes(key))writes.push(stmt(db, 'INSERT INTO settings_versions(g,field,rev,value,user,at,action) VALUES(?,?,?,?,?,?,?)',
        g, key, item.rev, value, user, now, prefix + input.operation));
      if (item.draftRev) {
        writes.push(stmt(db, 'DELETE FROM settings_drafts WHERE g=? AND user=? AND field=? AND token=?',
          g, user, key, String(item.draftRev)));
        item.draftRev = 0;
      }
    } else if (['invalid', 'draft', 'review'].includes(status)) {
      item.draftRev = parseInt(crypto.randomUUID().replaceAll('-', '').slice(0, 12), 16) || 1;
      writes.push(stmt(db, `INSERT INTO settings_drafts(g,user,field,base,value,token,at)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT(g,user,field) DO UPDATE SET
        base=excluded.base,value=excluded.value,token=excluded.token,at=excluded.at`,
        g, user, key, rev, value, String(item.draftRev), now));
    }
  }
  return writes;
}

// Đọc lại trong chính giao dịch D1. Khóa NOT NULL khiến mọi câu lệnh lùi nếu điều kiện không còn đúng.
export function guard(c, input, extra={sql:'1',args:[]}, operationKey=prefix+input.operation) {
  const { db, g, grant, target, pending, schedule } = c;
  const drafts = input.changes.map(({ key }) => [key, c.drafts[key]?.token ?? '',c.drafts[key]?.value??null,c.drafts[key]?.base??null]);
  return stmt(db, `INSERT INTO operations(g,key,at)
    SELECT ?, CASE WHEN (${extra.sql}) AND EXISTS(SELECT 1 FROM groups WHERE g=? AND bot=? AND topic IS ? AND target_version=?
      AND g=bot||':'||chat)
      AND EXISTS(SELECT 1 FROM members WHERE g=? AND user=? AND role='admin')
      AND NOT EXISTS(SELECT 1 FROM settings_versions WHERE g=? GROUP BY field
        HAVING MAX(rev)<>coalesce(json_extract(?,'$.'||field),0))
      AND NOT EXISTS(SELECT 1 FROM json_each(?) j LEFT JOIN settings_drafts d
        ON d.g=? AND d.user=? AND d.field=json_extract(j.value,'$[0]')
        WHERE coalesce(d.token,'')<>json_extract(j.value,'$[1]') OR d.value IS NOT json_extract(j.value,'$[2]')
          OR d.base IS NOT json_extract(j.value,'$[3]'))
      AND (SELECT json_array(action,rev,active,scan,target,paused_until,next_at,next_scan,owner,spec,claim,lease,policy,stop_scan)
        FROM schedules WHERE g=?) IS ?
      AND (SELECT coalesce(MAX(rev),0) FROM campaigns WHERE g=? AND name=?)=?
      AND EXISTS(SELECT 1 FROM (${progressQuery}) WHERE parts=? AND periods=? AND last IS ? AND updated IS ?)
    THEN ? ELSE NULL END,?`, g, ...extra.args, g, grant.bot, target.topic, target.target_version, g, grant.member, g, json(c.versions),
    json(drafts), g, c.user, g, schedule ? json([schedule.action, schedule.rev, schedule.active, schedule.scan,
      schedule.target, schedule.paused_until, schedule.next_at, schedule.next_scan, schedule.owner,schedule.spec,
      schedule.claim,schedule.lease,schedule.policy,schedule.stop_scan]) : null,
    g, c.group.campaign, c.campaignRevision,
    g, target.topic, pending.parts, pending.periods, pending.last, pending.updated, operationKey, c.now);
}

async function commit(c, input, items, fingerprint, ticket) {
  const { operation, section, action } = input;
  const writes = mutations(c, input, items);
  const schedule=action==='finalize'&&section==='schedule';
  const update=[];
  if(schedule){
    const settings={...c.s,...Object.fromEntries(input.changes.map(v=>[v.key,v.value]))};
    const plan=planCalendar(c,settings,input.changes);
    if(plan.issue)fail(409);
    update.push(...await calendarWrites(c,settings,plan,operation));
  }
  if(ticket)update.push(stmt(c.db,'DELETE FROM previews WHERE g=? AND key=? AND body=?',c.g,ticket.key,ticket.body));
  const event = { at: c.now, channel: 'web', actor: c.actorRef, action, operation, section, fingerprint,
    items: items.map(({ key, rev, draftRev, status }, i) => ({ key, rev, draftRev, status, base: input.changes[i].base })) };
  // Chỉ ghi sự kiện nếu tồn tại đúng phiên bản và nháp. Nếu thiếu dòng, NOT NULL hủy cả lô.
  const audit = stmt(c.db, `INSERT INTO audit SELECT ?,?,CASE WHEN
    (?=0 OR EXISTS(SELECT 1 FROM schedules WHERE g=? AND action=?))
    AND (?=0 OR NOT EXISTS(SELECT 1 FROM previews WHERE g=? AND key=?)) AND NOT EXISTS (
    SELECT 1 FROM json_each(?) j WHERE
      (j.value->>'status'='applied' AND j.value->>'key' NOT IN (SELECT value FROM json_each(?))
        AND NOT EXISTS (SELECT 1 FROM settings_versions
        WHERE g=? AND field=j.value->>'key' AND action=? AND user=? AND rev=j.value->>'rev'))
      OR (j.value->>'status' IN ('applied','draft','invalid','review') AND
        coalesce((SELECT token FROM settings_drafts WHERE g=? AND user=? AND field=j.value->>'key'),'0')
        <>CAST(j.value->>'draftRev' AS TEXT))
    ) THEN ? ELSE NULL END`, c.g, c.now, Number(schedule),c.g,prefix+operation,Number(!!ticket),c.g,ticket?.key??'',
    json(event.items),json(calendarFields),c.g, prefix + operation, c.user,
    c.g, c.user, json(event));
  await c.check();
  const time=c.env.CLOCK?.()??Date.now();
  const extra=ticket?{sql:'EXISTS(SELECT 1 FROM previews WHERE g=? AND key=? AND body=? AND at>?)',
    args:[c.g,ticket.key,ticket.body,time-300000]}:undefined;
  const batch = [guard(c, input,extra), ...writes, ...update, audit];
  try {
    const results = await c.db.batch(batch);
    if (results.length !== batch.length || results.some(r=>!r.success) ||
      [...results.slice(0,1+writes.length),results.at(-1)].some(r=>r.meta?.changes!==1)||
      schedule&&results[1+writes.length].meta?.changes<1) fail(503);
  } catch (error) {
    const saved = await receipt(c, input, fingerprint);
    if (saved) return saved;
    fail(error.status ?? (/constraint/i.test(error.message) ? 409 : 503));
  }
  const applied = event.items.filter(i => i.status === 'applied'&&!calendarFields.includes(i.key));
  const found = await all(c.db, 'SELECT field,rev FROM settings_versions WHERE g=? AND action=? AND user=?',
    c.g, prefix + operation, c.user);
  if (applied.length !== found.length || applied.some(i => !found.some(row => row.field === i.key && row.rev === i.rev)))
    fail(503);
  return { at: c.now, items: items.map((item, i) => ({ ...item, base: event.items[i].base })) };
}

function preview(c, changes, items, section) {
  const planned = { ...c.s };
  for (const [i, item] of items.entries()) {
    if (item.status === 'preview' || item.status === 'review') planned[item.key] = changes[i].value;
  }
  const calendar=section==='schedule'?planCalendar(c,planned,changes).impact:{};
  return { at: c.now, items, context: c.context, impact: {...impact(c, planned),...calendar} };
}

export async function change(c, input) {
  const { action, section } = input;
  if (!c.grant.permissions.includes('content')) fail(403);
  if (!c.grant.permissions.includes(section) || !await first(c.db,
    "SELECT 1 FROM members WHERE g=? AND user=? AND role='admin'", c.g, c.grant.member)) fail(403);
  if (action === 'result') return await receipt(c, input) ?? fail(409);
  const fingerprint = await digest([c.grant.actor, input]);
  const prior = await receipt(c, input, fingerprint);
  if (prior) return prior;
  await snapshot(c, section);
  if(action==='cancel')return cancelTicket(c,input);
  if (c.context !== input.context) fail(409);
  if(action==='handoff')return handoff(c,input);
  if(action==='finalize'){
    const {ticket,changes}=await finalTicket(c,input);
    const items=changes.map(v=>({key:v.key,rev:v.base,draftRev:v.draftRev,status:'applied'}));
    return commit(c,{...input,changes},items,fingerprint,ticket);
  }
  const items = input.changes.map(change => classify(c, action, change));
  if (action === 'preview') return preview(c, input.changes, items, section);
  if (action === 'apply' && (items.some(i => i.status === 'review') ||
      section !== 'profile' && items.some(i => i.status === 'invalid' || i.status === 'conflict'))) {
    for (const item of items) if (item.status === 'applied') item.status = 'draft';
  }
  return commit(c, input, items, fingerprint);
}
