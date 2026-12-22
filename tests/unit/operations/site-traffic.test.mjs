import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { JSDOM } from 'jsdom';
import { JourneyService } from '../../../src/modules/analytics/service.mjs';
import { trafficReport } from '../../../src/modules/analytics/report.mjs';
import { registerJourneyRoutes } from '../../../src/modules/analytics/routes.mjs';
import { Router } from '../../../src/shared/http.mjs';
import { trafficDevice, trafficLanding, trafficSource, isBotAgent } from '../../../web/js/shared/site-traffic.js';
import { trafficSummary } from '../../../web/js/pages/admin/admin-journey.js';

const now = Date.UTC(2026, 11, 7, 8);
const at = delta => new Date(now + delta).toISOString();
const own = 'momevia.io.vn';
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';

function fixture() {
  const events = new Map(), visits = new Map();
  const repository = {
    insert: async row => { if (!events.has(row.key)) events.set(row.key, row); },
    read: async () => [...events.values()],
    purge: async () => {},
    insertVisit: async row => { if (!visits.has(row.key)) visits.set(row.key, row); },
    readVisits: async () => [...visits.values()],
  };
  const analytics = new JourneyService({ repository, secret: 'in-process-only', enabled: true, now: () => now });
  return { analytics, repository, visits };
}

async function dispatch(router, body, session) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method: 'POST', url: '/journey', headers: { 'content-type': 'application/json',
    origin: 'https://' + own, 'sec-fetch-site': 'same-origin', 'x-momevia-journey-session': session } });
  let status;
  await router.handle(req, { setHeader() {}, writeHead(code) { status = code; }, end() {} });
  return status;
}

test('traffic source: utm, referring site, in-app browser, own site and direct', () => {
  const source = (referrer, extra = {}) => trafficSource({ referrer, href: 'https://momevia.io.vn/', ownHost: own, ...extra });
  assert.deepEqual(source('https://l.facebook.com/'), { source: 'facebook', detail: null });
  assert.deepEqual(source('https://www.google.com.vn/'), { source: 'google', detail: null });
  assert.deepEqual(source('https://mail.google.com/mail/u/0/'), { source: 'email', detail: null });
  assert.deepEqual(source('https://zalo.me/g/abc'), { source: 'zalo', detail: null });
  assert.deepEqual(source('https://blog.example.com/post?id=1'), { source: 'other', detail: 'blog.example.com' });
  assert.deepEqual(source('https://www.momevia.io.vn/design/new'), { source: 'direct', detail: null });
  assert.deepEqual(source(''), { source: 'direct', detail: null });
  assert.deepEqual(source('', { userAgent: iphone + ' Zalo iOS' }), { source: 'zalo', detail: null });
  assert.deepEqual(source('', { userAgent: iphone + ' [FBAN/FBIOS;FBAV/450.0]' }), { source: 'facebook', detail: null });
  assert.deepEqual(source('', { userAgent: iphone + ' [FB_IAB/MESSENGER;FBAV/450.0]' }), { source: 'messenger', detail: null });
  // Mở link trong app: nhận ra app dù trang giới thiệu là trang chuyển hướng của Facebook.
  const android = 'Mozilla/5.0 (Linux; Android 14; SM-A556E) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
  assert.deepEqual(source('https://l.facebook.com/', { userAgent: android + ' [FB_IAB/Orca-Android;FBAV/480.0]' }), { source: 'messenger', detail: null });
  assert.deepEqual(source('https://l.facebook.com/', { userAgent: iphone + ' [FBAN/MessengerForiOS;FBAV/480.0]' }), { source: 'messenger', detail: null });
  assert.deepEqual(source('https://l.facebook.com/', { userAgent: android + ' [FB_IAB/FB4A;FBAV/480.0]' }), { source: 'facebook', detail: null });
  assert.deepEqual(source('', { userAgent: android + ' ZaloTheme/light ZaloLanguage/vn' }), { source: 'zalo', detail: null });
  assert.deepEqual(source('https://l.messenger.com/'), { source: 'messenger', detail: null });
  assert.deepEqual(source('https://chat.zalo.me/'), { source: 'zalo', detail: null });
  // Tham số app tự gắn vào link (Zalo trên máy tính mở bằng trình duyệt thường, không có dấu hiệu khác).
  assert.deepEqual(source('', { href: 'https://momevia.io.vn/g/abc?zarsrc=30' }), { source: 'zalo', detail: null });
  assert.deepEqual(source('', { href: 'https://momevia.io.vn/g/abc?fbclid=IwAR0abc' }), { source: 'facebook', detail: null });
  // utm_source người gửi tự gắn được ưu tiên hơn mọi dấu hiệu khác.
  assert.deepEqual(source('https://l.facebook.com/', { href: 'https://momevia.io.vn/?utm_source=Zalo' }), { source: 'zalo', detail: null });
  assert.deepEqual(source('', { href: 'https://momevia.io.vn/?utm_source=zalo', userAgent: android + ' [FB_IAB/Orca-Android;FBAV/480.0]' }), { source: 'zalo', detail: null });
  assert.deepEqual(source('', { href: 'https://momevia.io.vn/?utm_source=Hội chợ 2026' }), { source: 'other', detail: 'hoi-cho-2026' });
});

test('traffic device, landing page group and automated browsers', () => {
  assert.equal(trafficDevice({ userAgent: iphone }), 'mobile');
  assert.equal(trafficDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36' }), 'mobile');
  assert.equal(trafficDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X710) Safari/537.36' }), 'tablet');
  assert.equal(trafficDevice({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' }), 'tablet');
  assert.equal(trafficDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 }), 'tablet');
  assert.equal(trafficDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }), 'desktop');
  assert.equal(trafficDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }), 'desktop');
  assert.deepEqual(['', 'explore', 'design', 'g', 'login', 'policies', 'unknown', 'admin'].map(trafficLanding),
    ['home', 'explore', 'studio', 'gift', 'account', 'info', 'other', null]);
  assert.ok(isBotAgent('facebookexternalhit/1.1'));
  assert.ok(isBotAgent('Mozilla/5.0 (compatible; Googlebot/2.1)'));
  assert.ok(!isBotAgent(iphone));
});

test('site visits: one row per session, hashed ids, Admin excluded, invalid input rejected', async t => {
  const { analytics, visits } = fixture();
  let actor = null;
  const designs = { router: new Router() }, gifts = { router: new Router() };
  const routes = registerJourneyRoutes({ analytics, designs, gifts, resolveUser: async () => actor });
  t.after(() => routes.close());
  const [session, other, adminSession, visitor] = Array.from({ length: 4 }, randomUUID);
  const body = { type: 'site_visit', visitor, source: 'facebook', detail: null, device: 'mobile', landing: 'gift', returning: false };
  assert.equal(await dispatch(designs.router, body, session), 200);
  assert.equal(await dispatch(designs.router, { ...body, returning: true }, session), 200);
  assert.equal(await dispatch(designs.router, { ...body, source: 'other', detail: 'example.com', returning: true }, other), 200);
  actor = { role: 'admin' };
  assert.equal(await dispatch(designs.router, body, adminSession), 200);
  actor = null;
  for (const bad of [{ ...body, source: 'myspace' }, { ...body, device: 'watch' }, { ...body, landing: 'admin' },
    { ...body, detail: 'example.com' }, { ...body, source: 'other', detail: 'Bad Host!' }, { ...body, visitor: 'x' },
    { ...body, returning: 'no' }, { ...body, extra: 1 }]) {
    assert.equal(await dispatch(designs.router, bad, randomUUID()), 400, JSON.stringify(bad));
  }
  await analytics.close();
  assert.equal(visits.size, 2);
  const raw = JSON.stringify([...visits.values()]);
  for (const privateValue of [session, other, visitor]) assert.ok(!raw.includes(privateValue));
  const rows = [...visits.values()];
  assert.equal(new Set(rows.map(row => row.visitor)).size, 1);
  assert.deepEqual(rows.map(row => [row.source, row.detail, row.returning]), [['facebook', null, false], ['other', 'example.com', true]]);
});

test('traffic report counts people, visits, new and returning visitors, groups and Vietnam days', async () => {
  const { analytics } = fixture();
  const [a, b, c] = Array.from({ length: 3 }, randomUUID);
  const visit = (visitor, extra, delta) => analytics.writeSiteVisit({ session: randomUUID(), visitor, source: 'direct', detail: null,
    device: 'mobile', landing: 'home', returning: true, at: at(delta), ...extra });
  await visit(a, { source: 'facebook', landing: 'gift', returning: false }, -3 * 3600000);
  await visit(a, {}, -3600000);
  await visit(b, { device: 'desktop', source: 'other', detail: 'example.com' }, -2 * 86400000);
  await visit(c, { source: 'zalo', returning: false }, -1000);
  const report = await analytics.report(null, null, '7');
  const { traffic } = report;
  assert.deepEqual([traffic.visitors, traffic.visits, traffic.newVisitors, traffic.returningVisitors], [3, 4, 2, 1]);
  assert.deepEqual(traffic.devices, [{ key: 'mobile', visitors: 2, visits: 3 }, { key: 'desktop', visitors: 1, visits: 1 }]);
  assert.deepEqual(traffic.otherSources, [{ key: 'example.com', visitors: 1, visits: 1 }]);
  assert.equal(traffic.daily.length, 8);
  assert.equal(traffic.daily.at(-1).date, '2026-12-07');
  assert.deepEqual(traffic.daily.at(-1), { date: '2026-12-07', visitors: 2, visits: 3 });
  assert.equal(traffic.daily.reduce((sum, day) => sum + day.visits, 0), 4);
  assert.doesNotMatch(JSON.stringify(traffic), /[0-9a-f]{64}/);

  const page = JSDOM.fragment(trafficSummary(traffic));
  const metric = label => [...page.querySelectorAll('.finance-metric')].find(node => node.querySelector('span').textContent === label)
    ?.querySelector('strong').textContent;
  assert.equal(metric('Người truy cập'), '3');
  assert.equal(metric('Lượt truy cập'), '4');
  assert.equal(metric('Khách mới'), '2');
  assert.equal(metric('Khách quay lại'), '1');
  assert.ok(page.textContent.includes('Facebook'));
  assert.ok(page.textContent.includes('example.com'));
  assert.ok(page.textContent.includes('Mở thiệp được gửi'));
  // Chỉ người A mở thiệp (từ Facebook): bảng riêng cho người nhận.
  assert.deepEqual(traffic.giftSources, [{ key: 'facebook', visitors: 1, visits: 1 }]);
  assert.equal(traffic.giftVisitors, 1);
  const giftTable = [...page.querySelectorAll('.admin-traffic__group')].find(node => node.querySelector('h3').textContent === 'Người nhận mở thiệp đến từ đâu');
  assert.match(giftTable.textContent, /Facebook\s*1\s*1\s*100%/);
});

test('missing visits table keeps the journey report and shows a migration hint', async () => {
  const { analytics, repository } = fixture();
  repository.readVisits = async () => { throw Object.assign(new Error('missing'), { code: 'ER_NO_SUCH_TABLE' }); };
  const report = await analytics.report(null, null, '1');
  assert.equal(report.traffic, null);
  assert.equal(report.overall.visits, 0);
  assert.match(JSDOM.fragment(trafficSummary(null)).textContent, /migration 039/);
  const empty = trafficReport([], { from: at(-86400000), to: at(0) });
  assert.match(JSDOM.fragment(trafficSummary(empty)).textContent, /Chưa có lượt truy cập/);
});

test('browser sends one site visit per session with a lasting visitor code', async t => {
  const calls = [];
  const store = new Map();
  t.mock.method(globalThis, 'fetch', async (_, options) => { calls.push(JSON.parse(options.body)); return { ok: true }; });
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)) };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  t.after(() => { delete globalThis.localStorage; });
  const { trackSiteVisit } = await import('../../../web/js/features/analytics/journey.js?site-visit-test');
  trackSiteVisit('admin');
  trackSiteVisit('');
  trackSiteVisit('explore');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].type, 'site_visit');
  assert.equal(calls[0].landing, 'home');
  assert.equal(calls[0].returning, false);
  assert.equal(calls[0].source, 'direct');
  assert.match(calls[0].visitor, /^[0-9a-f-]{36}$/);
  assert.equal([...store.values()].filter(value => value === calls[0].visitor).length, 1);
});
