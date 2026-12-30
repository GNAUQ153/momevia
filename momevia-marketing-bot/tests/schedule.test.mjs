import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from '../scripts/simulation.mjs';
import {tick} from '../src/delivery.mjs';
import {calendarCommand} from '../src/schedule.mjs';
import {getSettings} from '../src/settings.mjs';

const time = value => Date.parse(value + '+07:00');
const started = time('2026-12-28T10:00:00');
const pauseAt = time('2026-12-28T10:10:00');
const resumeAt = time('2026-12-29T10:00:00');
const resumedScan = time('2026-12-29T11:00:00');
const deadline = time('2027-01-01T00:00:00');
const pause = '/pause all 2027-01-01';
const schedule = app => app.sql.prepare('SELECT * FROM schedules').get();

async function start(t, {send = false, minutes} = {}) {
  const app = await fixture();
  t.after(() => app.close());
  app.setNow(started);
  await app.send('/start');
  if (minutes !== undefined) {
    await app.send('/settings scanMinutes ' + minutes);
    await app.send('/settings apply');
  }
  if (send) await app.send('/settings target here');
  await app.send(send ? '/calendar on' : '/calendar scan on');
  assert.equal(schedule(app).scan, 1);
  assert.equal(schedule(app).active, Number(send));
  app.setNow(pauseAt);
  return app;
}

async function resumeDirect(app, env = app.env, db = app.db) {
  const {g, owner: user} = schedule(app);
  return calendarCommand({db, env, g, user, role:'admin', now:env.CLOCK(),
    s:await getSettings(db,g), text:'/resume', key:'resume-' + crypto.randomUUID()});
}

async function cron(app, now, env = app.env) {
  const kinds = [];
  app.setNow(now);
  await tick(env, (_, kind) => { kinds.push(kind); });
  return kinds;
}

test('resume replaces the old pause deadline with the scan interval and resumes delivery', async t => {
  const app = await start(t, {send:true});
  await app.send(pause);
  assert.equal(schedule(app).next_scan, deadline);
  app.setNow(resumeAt);
  await app.send('/resume');
  const row = schedule(app);
  assert.equal(row.stop_scan, 0);
  assert.equal(row.paused_until, 0);
  assert.equal(row.next_scan, resumedScan);
  assert.equal(row.next_at, time('2026-12-29T16:00:00'));
  assert.equal(row.due, resumedScan);
  assert.deepEqual(await cron(app, resumedScan - 1), []);
  assert.deepEqual(await cron(app, resumedScan), ['scan']);
});

test('shortening a finite pause and switching to a delivery-only pause release scans at the right times', async t => {
  const app = await start(t, {send:true});
  await app.send(pause);
  app.setNow(resumeAt);
  await app.send('/pause all 2026-12-30');
  const shortened = time('2026-12-30T00:00:00');
  assert.equal(schedule(app).next_scan, shortened);
  assert.deepEqual(await cron(app, resumeAt + 60_000), []);
  await app.send('/pause 2026-12-30');
  assert.equal(schedule(app).paused_until, shortened);
  assert.equal(schedule(app).stop_scan, 0);
  assert.equal(schedule(app).next_scan, resumedScan + 60_000);
  assert.deepEqual(await cron(app, resumedScan + 60_000), ['scan']);
});

test('an indefinite pause resumes from the current interval and finite pauses expire naturally', async t => {
  const app = await start(t);
  await app.send('/pause all');
  assert.equal(schedule(app).next_scan, null);
  app.setNow(resumeAt);
  await app.send('/resume');
  assert.equal(schedule(app).next_scan, resumedScan);
  await app.send(pause);
  assert.deepEqual(await cron(app, deadline - 1), []);
  assert.deepEqual(await cron(app, deadline), ['scan']);
});

test('resume preserves a scan independently scheduled after the pause and keeps disabled schedules off', async t => {
  const minutes = 7200;
  const app = await start(t, {minutes});
  const independent = started + minutes * 60_000;
  assert.ok(independent > deadline);
  assert.equal(schedule(app).next_scan, independent);
  await app.send(pause);
  app.setNow(resumeAt);
  await app.send('/resume');
  assert.equal(schedule(app).next_scan, independent);
  await app.send(pause);
  await app.send('/calendar off');
  await app.send('/resume');
  const row = schedule(app);
  assert.deepEqual([row.scan, row.active, row.next_scan, row.next_at, row.due], [0,0,null,null,null]);
});

test('resume leaves the scan unscheduled when its configured interval is zero', async t => {
  const app = await start(t, {minutes:0});
  await app.send(pause);
  app.setNow(resumeAt);
  await app.send('/resume');
  const row = schedule(app);
  assert.equal(row.stop_scan, 0);
  assert.deepEqual([row.scan_minutes, row.next_scan, row.due], [0,null,null]);
});

test('resume starts paused scans even when delivery is blocked and never promotes a mock schedule to live', async t => {
  const app = await start(t, {send:true});
  await app.send(pause);
  app.setNow(resumeAt);
  const delivery = {...app.env, DELIVERY:'authorized', CONFIRMED_BOT:app.env.BOT_ID, CONFIRMED_CHATS:'',
    BOT_TOKEN:app.env.BOT_ID + ':' + 'x'.repeat(32)};
  const result = await resumeDirect(app, delivery);
  assert.match(result.text, /Lịch phát vẫn tạm dừng/);
  assert.equal(schedule(app).paused_until, deadline);
  assert.equal(schedule(app).next_scan, resumedScan);
  assert.equal(schedule(app).stop_scan, 0);
  assert.deepEqual(await cron(app, resumedScan, delivery), ['scan']);

  const confirmed = {...delivery, CONFIRMED_CHATS:'-10'};
  await resumeDirect(app, confirmed);
  const row = schedule(app);
  assert.equal(row.paused_until, 0);
  assert.equal(JSON.parse(row.spec).deliveryMode, 'mock');
  assert.equal(row.next_at, time('2026-12-29T16:00:00'));
  assert.deepEqual(await cron(app, row.next_at, confirmed), ['scan']);
  assert.equal(app.sql.prepare('SELECT reason FROM schedule_events WHERE slot=?').get(row.next_at).reason, 'target');
});

test('resume does not overwrite a new scan timestamp committed after its read', async t => {
  const app = await start(t);
  await app.send(pause);
  app.setNow(resumeAt);
  const previous = schedule(app);
  const changed = deadline + 60_000;
  const db = {...app.db, batch(statements) {
    app.sql.prepare('UPDATE schedules SET next_scan=?, due=?').run(changed,changed);
    return app.db.batch(statements);
  }};
  const result = await resumeDirect(app, app.env, db);
  assert.match(result.text, /Lịch đã thay đổi/);
  const row = schedule(app);
  assert.equal(row.action, previous.action);
  assert.equal(row.rev, previous.rev);
  assert.equal(row.paused_until, deadline);
  assert.equal(row.next_scan, changed);
});
