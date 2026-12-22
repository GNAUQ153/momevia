import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { JourneyService } from '../../../src/modules/analytics/service.mjs';
import { reportWindow, retention } from '../../../src/modules/analytics/report.mjs';
import { registerJourneyRoutes } from '../../../src/modules/analytics/routes.mjs';
import { recordDraft, recordGiftResponse } from '../../../src/modules/analytics/hooks.mjs';
import { Router } from '../../../src/shared/http.mjs';
import { trackCardStart, trackDraftEdit, trackGiftAction, trackRecipientOpen, trialHeaders } from '../../../web/js/features/analytics/journey.js';
import { journeySummary } from '../../../web/js/pages/admin/admin-journey.js';
import { JSDOM } from 'jsdom';

const now = Date.UTC(2026, 10, 29, 8);
const at = delta => new Date(now + delta).toISOString();
function fixture(enabled = true) {
  const rows = new Map();
  const repository = {
    insert: async row => { if (!rows.has(row.key)) rows.set(row.key, row); },
    read: async () => [...rows.values()],
    purge: async cutoff => { for (const [key,row] of rows) if (Date.parse(row.at) < cutoff) rows.delete(key); },
  };
  const analytics = new JourneyService({ repository, secret: 'in-process-only', enabled, now: () => now });
  return { analytics, repository, rows };
}
const headers = session => ({ origin: 'http://localhost:4100', 'sec-fetch-site':'same-origin', 'x-momevia-journey-session':session });
const ratio = (n,d) => ({ numerator:n, denominator:d, rate:d ? n/d : null });

test('two sender sessions, three drafts, two gifts and three recipient sessions match the hand-calculated cohort', async () => {
  const {analytics, rows} = fixture();
  const [a,b,c] = Array.from({length:3}, random);
  const [one,two,three,gift1,gift2,guest1,guest2,guest3,trial] = Array.from({length:9}, random);
  const write = (type, id, card, options = {}) => analytics.write(type, id, card, { at: at(-1000), ...options });
  for (const session of [a,b,c]) await write('visit',session,'unspecified',{at:at(-8000)});
  await write('trial_edited',trial,'greeting',{session:a,at:at(-6000)});
  const draft = {id:one, source:{kind:'blank'}, document:{cardStudio:{mode:'greeting'}}, createdAt:at(-5000)};
  const req = {headers:{...headers(a),'x-momevia-journey-trial':trial}};
  const input = {trialBindings:{},trialId:trial,mutationId:random()};
  recordDraft({analytics},req,{design:draft},input);
  recordDraft({analytics},req,{design:draft},input);
  await write('draft_created',two,'invitation',{session:b,at:at(-7000)});
  await write('draft_created',three,'greeting',{session:b,at:at(-7000)});
  await write('edit_started',two,'invitation',{session:b});
  await write('draft_saved',two,'invitation');
  await write('draft_completed',two,'invitation');
  await write('gift_published',gift1,'greeting',{related:one});
  await write('gift_published',gift2,'invitation',{related:two});
  await write('link_copied',gift1,'greeting');
  // Native share was opened twice and cancelled, so no completed action is emitted.
  await write('share_opened',gift1,'greeting');
  await write('share_opened',gift1,'greeting');
  for (const session of [guest1,guest1,guest2,guest3])
    await write('interactive_open',gift2,'invitation',{session,at:at(-900)});
  // Preview, crawler, demo checkout and owner-entered RSVP are outside the event vocabulary.
  for (const type of ['preview','crawler','demo_paid','manual_rsvp']) await write(type,gift1,'greeting');
  const reply = randomUUID(), receipt = randomUUID();
  const service = {analytics, validateSlug:async()=>({id:gift2,documentSnapshot:{cardStudio:{mode:'invitation'}},recipientMode:'list',recipients:[{id:receipt, token:'example-private-token'}]})};
  const response = (session,type,details) => recordGiftResponse(service,{headers:headers(session)},'private-slug',type,details);
  response(guest1,'reply_sent',{id:reply,at:at(-500)});
  response(guest3,'reply_sent',{id:reply,at:at(-500)}); // same committed reply, new browser session
  response(guest2,'rsvp_sent',{token:'example-private-token',at:at(-400)});
  response(guest3,'rsvp_sent',{token:'example-private-token',at:at(-400)});
  await analytics.close();
  const report = await analytics.report(at(-10000),at(0));
  const result = report.overall;
  assert.deepEqual(result.visitToEdit,ratio(2,3));
  assert.deepEqual(result.trialToDraft,ratio(1,1));
  for (const key of ['draftToEdit','draftToSave','draftToPublished']) assert.deepEqual(result[key],ratio(2,3));
  assert.deepEqual(result.draftToComplete,ratio(1,3));
  assert.deepEqual(result.draftToLinkTime,{count:2,medianMs:5000});
  assert.deepEqual(result.publishedToInteractiveOpen,ratio(1,2));
  assert.deepEqual(result.interactiveSessionToResponse,ratio(2,3));
  assert.deepEqual(result.reply_sent,ratio(1,3));
  assert.deepEqual(result.rsvp_sent,ratio(1,3));
  assert.deepEqual(result.giftActions.share_opened,ratio(1,2));
  assert.deepEqual(result.giftActions.share_completed,ratio(0,2));
  assert.deepEqual(report.byCardType.greeting.interactiveSessionToResponse,ratio(0,0));
  assert.deepEqual(report.byCardType.invitation.publishedToInteractiveOpen,ratio(1,1));
  assert.deepEqual(report.byCardType.greeting.draftToEdit, ratio(1, 2));
  assert.equal(displayedMetric(report, 'greeting', 'Nháp → có chỉnh sửa'), '1 / 2 · 50%');
  assert.deepEqual(report.byCardType.invitation.draftToEdit, ratio(1, 1));
  assert.equal(displayedMetric(report, 'invitation', 'Nháp → có chỉnh sửa'), '1 / 1 · 100%');
  const raw = JSON.stringify([...rows.values()]);
  for (const privateValue of [a,one,gift1,reply,receipt,'private-slug','example-private-token']) assert.ok(!raw.includes(privateValue));
  assert.doesNotMatch(JSON.stringify(report),/subject|session_key|[0-9a-f]{64}/);
});
function random() { return randomUUID(); }

for (const editType of ['edit_started', 'trial_edited']) {
  test(`visit counts two editing sessions on the same ${editType} subject, including its historical row`, async () => {
    const { analytics, rows } = fixture();
    const [first, second, draft, trial] = Array.from({ length: 4 }, random);
    const subjectId = editType === 'edit_started' ? draft : trial;
    for (const session of [first, second]) await analytics.write('visit', session, 'unspecified', { at: at(-9000) });
    // The layout before session-scoped edit keys is durable in existing databases.
    const subject = analytics.alias(editType === 'edit_started' ? 'draft' : 'trial', subjectId);
    const key = analytics.alias(editType, subject);
    rows.set(key, { type: editType, card: 'greeting', subject, key, session: analytics.alias('session', first),
      related: null, at: at(-8000) });
    await analytics.write('draft_created', draft, 'greeting', {
      at: at(-7000), session: first, ...(editType === 'trial_edited' ? { related: trial } : {}),
    });
    for (const session of [second, second, first]) {
      await analytics.write(editType, subjectId, 'greeting', { session, at: at(-4000) });
    }
    const report = await analytics.report(at(-10000), at(0));
    assert.deepEqual(report.overall.visitToEdit, ratio(2, 2));
    assert.equal(report.overall.drafts, 1);
    assert.deepEqual(report.overall.draftToEdit, ratio(1, 1));
    assert.deepEqual(report.byCardType.greeting.draftToEdit, ratio(1, 1));
    assert.deepEqual(report.overall.trialToDraft, editType === 'trial_edited' ? ratio(1, 1) : ratio(0, 0));
    for (const group of Object.values(report.byCardType)) {
      assert.deepEqual(group.visitToEdit, { scope: 'overall_only', numerator: null, denominator: null, rate: null });
    }
  });
}

test('claim links a validated trial id independently of its account save key and accepts a legacy claim', async () => {
  const {analytics,rows}=fixture();
  const trialId=random(), session=random();
  const req={headers:{...headers(session),'x-momevia-journey-trial':trialId}};
  for (const input of [{trialId,mutationId:random()}, {mutationId:trialId}, {trialId:random(),mutationId:trialId}]) {
    recordDraft({analytics},req,{design:{id:random(),createdAt:at(-1000)}},{...input,trialBindings:{}});
  }
  await analytics.close();
  const drafts=[...rows.values()].filter(row=>row.type==='draft_created');
  assert.equal(drafts.length,3);
  assert.equal(drafts.filter(row=>row.related===analytics.alias('trial',trialId)).length,2);
  assert.equal(drafts.filter(row=>row.related===null).length,1);
});

test('Card Studio counts one start across reload, authentication and retry, with a separate save acknowledgement', async t => {
  const { analytics, rows } = fixture();
  const designs = { router: new Router() }, gifts = { router: new Router() };
  const routes = registerJourneyRoutes({ analytics, designs, gifts, resolveUser: async () => assert.fail('guest event') });
  t.after(() => routes.close());
  const first = random(), second = random();
  const start = { type: 'card_started', id: first, card: 'greeting' };
  const observe = body => dispatch(designs.router, 'POST', '/journey', body, headers(random()));
  for (const body of [{ ...start, id: 'invalid' }, { ...start, card: 'unspecified' }, { ...start, title: 'private' }]) {
    assert.equal((await observe(body)).status, 400);
  }
  analytics.now = () => now - 6000;
  for (const body of [start, start, { ...start, id: second }, { ...start, type: 'trial_edited' }]) {
    assert.equal((await observe(body)).status, 200);
  }
  await analytics.close();
  analytics.now = () => now;
  const before = (await analytics.report(at(-10000), at(0))).overall;
  assert.equal(before.cardStarts, 2);
  assert.equal(before.drafts, 0);
  assert.deepEqual(before.trialToDraft, ratio(0, 1));

  const makeDesign = mode => ({ id: random(), document: { cardStudio: { mode } }, createdAt: at(-2000) });
  const claim = makeDesign('greeting'), signedIn = makeDesign('invitation');
  for (let i = 0; i < 2; i++) {
    const req = { headers: { ...headers(random()), ...trialHeaders(first) } };
    recordDraft({ analytics }, req, { design: claim }, { editor: 'card', mutationId: first });
    recordDraft({ analytics }, { headers: headers(random()) }, { design: signedIn }, { editor: 'card', mutationId: second });
  }
  await analytics.close();
  const report = await analytics.report(at(-10000), at(0));
  assert.equal(displayedMetric(report, 'all', 'Lượt tạo thiệp'), '3');
  assert.equal(report.byCardType.greeting.cardStarts, 2);
  assert.equal(report.byCardType.invitation.cardStarts, 1);
  assert.equal(report.overall.drafts, 2);
  assert.deepEqual(report.overall.trialToDraft, ratio(1, 1));
  assert.deepEqual(report.overall.draftToSave, ratio(0, 2));
  assert.equal((await analytics.report(at(-3000), at(0))).overall.cardStarts, 1);
  assert.equal([...rows.values()].filter(row => row.type === 'card_started').length, 3);
  assert.ok(!JSON.stringify([...rows.values()]).includes(first));
  await analytics.write('draft_saved', claim.id, 'greeting', { at: at(-1000) });
  assert.deepEqual((await analytics.report(at(-10000), at(0))).overall.draftToSave, ratio(1, 2));
});

test('guest start transmits a UUID and card type once, separately from first edit', t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push({ path, body: JSON.parse(options.body) });
    return { ok: true };
  });
  const id = random();
  trackCardStart('invalid', 'greeting');
  trackCardStart(id, 'private');
  trackCardStart(id, 'greeting');
  trackCardStart(id, 'greeting');
  assert.deepEqual(calls, [{ path: '/api/designs/journey', body: { type: 'card_started', id, card: 'greeting' } }]);
});

test('browser emits only trusted keyboard/click interactions and approved action names', async t => {
  const calls=[];
  t.mock.method(globalThis,'fetch',async (path,options)=>{ calls.push({path,options}); return {ok:true}; });
  const endpoint='/gifts/gifts/sample';
  trackRecipientOpen({type:'click',isTrusted:false},endpoint);
  trackRecipientOpen({type:'keydown',key:'Tab',isTrusted:true},endpoint);
  trackRecipientOpen({type:'click',isTrusted:true},'/designs/preview');
  trackGiftAction('paid_production',random());
  assert.equal(calls.length,0);
  trackRecipientOpen({type:'keydown',key:'Enter',isTrusted:true},endpoint,'?r=fixture-token');
  trackRecipientOpen({type:'click',isTrusted:true},endpoint);
  const giftId=random().replace(/^(........-....-)4/,'$18');
  trackGiftAction('share_opened',giftId);
  const draft=random(); trackDraftEdit(draft); trackDraftEdit(draft);
  assert.equal(calls.length,3);
  assert.equal(calls[0].options.body,'{}');
  assert.equal(calls[0].options.referrerPolicy,'no-referrer');
  assert.equal(JSON.parse(calls[1].options.body).type,'share_opened');
  assert.deepEqual(JSON.parse(calls[2].options.body),{type:'edit_started',id:draft});
  const sessions=new Set(calls.map(call=>call.options.headers['x-momevia-journey-session']));
  assert.equal(sessions.size,1);
});

test('browser records the same draft and trial once in each visiting session after inactivity', async t => {
  let time = now;
  const calls = [];
  t.mock.method(Date, 'now', () => time);
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    calls.push({ session: options.headers['x-momevia-journey-session'], type: JSON.parse(options.body).type });
    return { ok: true };
  });
  const { trackVisit, trackDraftEdit, trackTrialEdit } = await import('../../../web/js/features/analytics/journey.js?session-expiry-test');
  const draft = random(), trial = random();
  function editSession() {
    trackVisit();
    trackDraftEdit(draft);
    trackTrialEdit(trial, 'greeting');
    trackDraftEdit(draft);
    trackTrialEdit(trial, 'greeting');
  }
  editSession();
  time += 31 * 60000;
  editSession();
  const sessions = new Set(calls.map(row => row.session));
  assert.equal(sessions.size, 2);
  for (const session of sessions) {
    assert.deepEqual(calls.filter(row => row.session === session).map(row => row.type), ['visit', 'edit_started', 'trial_edited']);
  }
});

test('UTC cutoff, purge while stopped, and failed asynchronous writes', async () => {
  const f = fixture();
  await f.analytics.write('visit',random(),'unspecified',{at:at(-retention-1)});
  assert.equal(f.rows.size,0);
  await f.analytics.write('visit',random(),'unspecified',{at:at(-retention)});
  await f.analytics.write('visit',random(),'unspecified',{at:at(-1)});
  await f.analytics.write('visit',random(),'unspecified',{at:at(0)});
  assert.equal((await f.analytics.report(null,null)).overall.visits,2);
  assert.throws(()=>reportWindow(at(-retention-1),at(0),now), RangeError);
  assert.throws(()=>reportWindow('2026-11-31T00:00:00Z',at(0),now), RangeError);
  f.analytics.enabled=false;
  f.analytics.now=()=>now+1;
  f.analytics.record('visit',random());
  f.analytics.start();
  await f.analytics.close();
  assert.equal(f.rows.size,2);
  f.analytics.enabled=true;
  f.repository.insert=async()=>{throw Error('store unavailable');};
  f.analytics.record('visit',random());
  await f.analytics.close();
  assert.equal(f.analytics.dropped,1);
});

test('Admin report renders configured, stopped, empty, and filtered UTC periods', async () => {
  const {analytics} = fixture(false);
  const report = await analytics.report(null,null,'7');
  assert.equal(report.from,at(-7*86400000));
  assert.equal(report.to,at(0));
  assert.match(journeySummary({storageConfigured:false}),/Chưa cấu hình/);
  const html=journeySummary(report,'invitation');
  assert.match(html,/Chưa có mẫu số/);
  assert.match(html,/Đã dừng thu/);
  assert.match(html,/giờ Việt Nam/);
  // Khung đơn thanh toán của chợ mẫu cũ đã gỡ: báo cáo không còn số liệu thanh toán.
  assert.doesNotMatch(html,/Đơn thanh toán đã xác minh|Giao dịch thử nghiệm/);
  assert.equal('verifiedSettlements' in report.overall,false);
  await assert.rejects(analytics.report(null,null,'31'),RangeError);
  await assert.rejects(analytics.report(at(-5000),null,'1'),RangeError);
});

test('Xem một ngày: trọn ngày theo giờ Việt Nam, hôm nay tính đến lúc xem, ngày cũ nhất cắt ở mốc 30 ngày', async () => {
  const {analytics} = fixture(false);
  // now = 29/11/2026 15:00 giờ Việt Nam.
  const yesterday = await analytics.report(null,null,null,'2026-11-28');
  assert.deepEqual([yesterday.from,yesterday.to],['2026-11-27T17:00:00.000Z','2026-11-28T17:00:00.000Z']);
  const today = await analytics.report(null,null,null,'2026-11-29');
  assert.deepEqual([today.from,today.to],['2026-11-28T17:00:00.000Z',at(0)]);
  // 30/10 giờ Việt Nam chỉ còn phần sau mốc giữ dữ liệu 30 ngày.
  const oldest = await analytics.report(null,null,null,'2026-10-30');
  assert.equal(oldest.from,at(-30*86400000+1000));
  for (const bad of ['2026-10-29','2026-11-30','2026-02-30','29/11/2026','']) await assert.rejects(analytics.report(null,null,null,bad),RangeError,bad);
  await assert.rejects(analytics.report(null,null,'7','2026-11-28'),RangeError);
  await assert.rejects(analytics.report(at(-5000),null,null,'2026-11-28'),RangeError);
});

async function dispatch(router, method, path, body, reqHeaders) {
  const req = Readable.from(body === null ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req,{method,url:path,headers:{'content-type':'application/json',...reqHeaders}});
  let status, result;
  const responseHeaders = {};
  const res={setHeader(name, value){responseHeaders[name.toLowerCase()] = value;},writeHead(code){status=code;},end(bytes){result=JSON.parse(bytes);}};
  await router.handle(req,res);
  return {status,result,responseHeaders};
}

function observationFixture(t) {
  const fixtureData = fixture();
  const designs = { router: new Router() }, gifts = { router: new Router() };
  const routes = registerJourneyRoutes({ analytics: fixtureData.analytics, designs, gifts, resolveUser: async () => null });
  t.after(() => routes.close());
  return { ...fixtureData, visit: session => dispatch(designs.router, 'POST', '/journey', { type: 'visit' }, headers(session)) };
}

test('Journey throttles one session and the overall window with a live Retry-After', async t => {
  let time = now;
  t.mock.method(Date, 'now', () => time);
  const { visit } = observationFixture(t);
  const session = random();
  for (let i = 0; i < 60; i++) assert.equal((await visit(session)).status, 200);
  time += 17123;
  const limited = await visit(session.toUpperCase());
  assert.equal(limited.status, 429);
  assert.equal(limited.responseHeaders['retry-after'], '43');
  assert.equal(limited.result.messageKey, 'errors.rateLimit');
  time = now + 60000;
  for (let i = 0; i < 600; i++) assert.equal((await visit(random())).status, 200);
  time += 50000;
  const exhausted = await visit(random());
  assert.equal(exhausted.status, 429);
  assert.equal(exhausted.responseHeaders['retry-after'], '10');
  time += 10000;
  assert.equal((await visit(random())).status, 200);
});

test('Journey responds to saturation and write failures without losing a retried acknowledgement or exposing data', async t => {
  const { analytics, repository, visit, rows } = observationFixture(t);
  const session = random();
  const blocked = Promise.withResolvers();
  for (let n = 0; n < 128; n++) analytics.run(() => blocked.promise);
  const busy = await visit(session);
  assert.equal(busy.status, 503);
  assert.equal(busy.responseHeaders['retry-after'], '1');
  blocked.resolve();
  await analytics.close();
  const insert = repository.insert;
  repository.insert = async row => {
    await insert(row);
    throw new Error('sensitive failure');
  };
  const failed = await visit(session);
  assert.equal(failed.status, 503);
  assert.doesNotMatch(JSON.stringify(failed), /sensitive failure/);
  repository.insert = insert;
  assert.equal((await visit(session)).status, 200);
  assert.equal(rows.size, 1);
  assert.equal(analytics.dropped, 2);
  analytics.enabled = false;
  assert.equal((await visit(random())).responseHeaders['x-momevia-journey'], 'disabled');
  assert.equal(rows.size, 1);
});

test('background product event retries one transient database error with the original key and time', async () => {
  const { analytics, repository } = fixture();
  const writes = [];
  repository.insert = async row => {
    writes.push(row);
    if (writes.length === 1) throw Object.assign(new Error(), { code: 'ECONNRESET' });
  };
  analytics.record('draft_saved', random(), 'greeting');
  await analytics.close();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1], writes[0]);
  assert.equal(analytics.dropped, 0);
});

test('browser keeps the same event and session through bounded retries, then honors disabled collection', async t => {
  const { trackVisit, trackCardStart } = await import('../../../web/js/features/analytics/journey.js?retry');
  const calls = [], timers = [];
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => timers.push({ fn, ms }));
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push({ path, options });
    if (calls.length === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '8' } });
    if (calls.length === 2) throw new Error('network');
    if (calls.length === 3) return new Response(null, { status: 503 });
    return new Response(null, { headers: { 'x-momevia-journey': 'disabled' } });
  });
  trackVisit();
  await Promise.resolve();
  assert.ok(timers[0].ms >= 8000 && timers[0].ms < 8250);
  timers.shift().fn();
  await Promise.resolve();
  timers.shift().fn();
  await Promise.resolve();
  assert.equal(timers.length, 0);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0], calls[1]);
  assert.deepEqual(calls[1], calls[2]);
  trackVisit();
  trackCardStart(random(), 'greeting');
  await Promise.resolve();
  trackCardStart(random(), 'invitation');
  assert.equal(calls.length, 4);
});

const sessionA = random(), sessionB = random(), trialA = random(), draftB = random();
const visit = (session, time = -8000) => ['visit', session, undefined, { at: at(time) }];
const trialEdit = (time = -4000) => ['trial_edited', trialA, 'greeting', { session: sessionA, at: at(time) }];
const invitationEdit = (session, time = -2000) => ['edit_started', draftB, 'invitation', { session, at: at(time) }];
const noSample = 'Chưa có mẫu số';
const overallOnly = 'Chỉ tính ở mức tổng. Lượt ghé trang chưa ghi loại thiệp.';
const cases = [
  { name: 'greeting trial', events: [visit(sessionA), trialEdit()], n: 1, d: 1, label: '1 / 1 · 100%' },
  { name: 'invitation draft', events: [visit(sessionB), invitationEdit(sessionB)], n: 1, d: 1, label: '1 / 1 · 100%' },
  { name: 'visit then leave', events: [visit(sessionA)], n: 0, d: 1, label: '0 / 1 · 0%' },
  { name: 'switch card type in one session', events: [visit(sessionA), trialEdit(), invitationEdit(sessionA)], n: 1, d: 1, label: '1 / 1 · 100%' },
  { name: 'retry visit and edit', events: [visit(sessionA), visit(sessionA), trialEdit(), trialEdit()], n: 1, d: 1, label: '1 / 1 · 100%' },
  { name: 'one of two visitors leaves', events: [visit(sessionA), visit(sessionB), trialEdit()], n: 1, d: 2, label: '1 / 2 · 50%' },
  { name: 'inclusive UTC start and exclusive end', events: [visit(sessionA, -10000), trialEdit(-1), visit(sessionB), invitationEdit(sessionB, 0)], n: 1, d: 2, label: '1 / 2 · 50%' },
  { name: 'visit before UTC start, edit inside', events: [visit(sessionA, -10001), trialEdit()], n: 0, d: 0, label: noSample },
  { name: 'empty window', events: [], n: 0, d: 0, label: noSample },
];

function displayedMetric(report, kind, label) {
  const section = JSDOM.fragment(journeySummary(report, kind));
  const metric = [...section.querySelectorAll('.finance-metric')].find(el => el.querySelector('span').textContent === label);
  assert.ok(metric, label);
  return metric.querySelector('strong').textContent;
}

for (const { name, events, n, d, label } of cases) {
  test(`Admin API and dashboard: ${name}`, async t => {
    const { analytics } = fixture();
    const designs = { router: new Router() }, gifts = { router: new Router() };
    const routes = registerJourneyRoutes({ analytics, designs, gifts, resolveUser: async () => ({ role: 'admin' }) });
    t.after(() => routes.close());
    for (const event of events) await analytics.write(...event);
    const query = new URLSearchParams({ from: at(-10000), to: at(0) });
    const { status, result } = await dispatch(designs.router, 'GET', '/admin/journey?' + query, null, {});
    assert.equal(status, 200);
    assert.deepEqual(result.overall.visitToEdit, ratio(n, d));
    assert.equal(displayedMetric(result, 'all', 'Phiên truy cập → có chỉnh sửa'), label);
    for (const kind of ['greeting', 'invitation', 'unspecified']) {
      assert.deepEqual(result.byCardType[kind].visitToEdit, { scope: 'overall_only', numerator: null, denominator: null, rate: null });
      assert.equal(displayedMetric(result, kind, 'Phiên truy cập → có chỉnh sửa'), overallOnly);
    }
  });
}
test('real route handlers accept only authorized, classified events, and only Admin reads aggregates', async () => {
  const {analytics, rows} = fixture();
  const owner=random(), session=random(), gift={id:random(),documentSnapshot:{cardStudio:{mode:'invitation'}},userId:owner,
    expiresAt:'2099-01-01T00:00:00Z',recipientMode:'list',recipients:[{id:random(),token:'private-token'}]};
  const designs={router:new Router(),service:{}}, gifts={router:new Router(),service:{validateSlug:async()=>gift}};
  let role='sender', who=owner;
  const routes=registerJourneyRoutes({analytics,designs,gifts,resolveUser:async()=>({role,sub:who})});
  try {
    const h=headers(session), path='/gifts/sample/interactive-open';
    assert.equal((await dispatch(designs.router,'POST','/journey',{type:'visit'},headers('invalid'))).status,400);
    assert.equal((await dispatch(designs.router,'POST','/journey',{type:'trial_edited',id:'invalid',card:'greeting'},h)).status,400);
    assert.equal((await dispatch(gifts.router,'POST',path,{},h)).status,403);
    await dispatch(gifts.router,'POST',path+'?r=private-token',{},h);
    assert.equal(rows.size,0);
    who=random();
    await dispatch(gifts.router,'POST',path+'?r=private-token',{},{});
    assert.equal(rows.size,0);
    assert.equal((await dispatch(gifts.router,'POST',path+'?r=private-token',{},h)).status,200);
    for (const body of [{type:'visit',email:'do-not-collect'},{type:'paid_production',id:random()},{type:'gift_published',id:random()}])
      assert.equal((await dispatch(designs.router,'POST','/journey',body,h)).status,400);
    assert.equal((await dispatch(designs.router,'GET','/admin/journey',null,h)).status,403);
    await analytics.close();
    assert.equal(rows.size,1);
    role='admin';
    const output=await dispatch(designs.router,'GET','/admin/journey',null,h);
    assert.equal(output.status,200);
    assert.doesNotMatch(JSON.stringify(output.result),/private-token|sample|subject_key/);
  } finally { routes.close(); }
});

test('Sale engagement counts once per session and active campaign and excludes Admin', async t => {
  const { analytics, rows, repository } = fixture();
  const id = random(), session = random();
  const designs = { router: new Router(), service: { cardPlans: { publicConfig: async () => ({ sale: { id } }) } } };
  let actor = null;
  const routes = registerJourneyRoutes({ analytics, designs, gifts: { router: new Router() }, resolveUser: async () => actor });
  t.after(() => routes.close());
  const send = (type, saleId = id, visitor = session) => dispatch(designs.router, 'POST', '/journey', { type, id: saleId }, headers(visitor));
  await send('sale_seen', random());
  actor = { role: 'admin' };
  await send('sale_clicked');
  assert.equal(rows.size, 0);
  actor = null;
  for (const type of ['sale_seen', 'sale_seen', 'sale_clicked', 'sale_quote']) assert.equal((await send(type)).status, 200);
  await send('sale_seen', id, random());
  assert.equal(rows.size, 4);
  repository.saleTraffic = async ([key], cutoff) => {
    assert.equal(cutoff, now - retention);
    assert([...rows.values()].every(row => row.subject === key && row.session !== session));
    return [{ subject: key, seen: '2', clicked: '1', quotes: '1' }];
  };
  assert.deepEqual((await analytics.saleTraffic([id])).get(id), { seen: 2, clicked: 1, quotes: 1 });
});
