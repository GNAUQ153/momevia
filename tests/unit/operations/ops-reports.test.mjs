import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeliveryStore, createOpsReports, createTelegramSender, formatReport, reportPeriod } from '../../../src/modules/ops-reports/index.mjs';
import { change } from '../../../src/modules/ops-reports/report.mjs';
import { createCardPlanAdmin } from '../../../src/modules/card-plans/index.mjs';

const TOKEN = '123456789:AAHfakeTokenForUnitTestsOnly_abcdefghij';
const admin = { sub: 'boss', role: 'admin' };
const iso = ms => new Date(ms).toISOString();

test('Kỳ báo cáo theo giờ Việt Nam: ngày là hôm qua, tuần là thứ Hai đến Chủ nhật tuần trước', () => {
  // 08:30 thứ Sáu 25/12 giờ Việt Nam.
  const daily = reportPeriod('daily', Date.parse('2026-12-25T01:30:00Z'));
  assert.deepEqual([iso(daily.from), iso(daily.to), daily.key], ['2026-12-23T17:00:00.000Z', '2026-12-24T17:00:00.000Z', 'daily:2026-12-24']);
  assert.deepEqual([iso(daily.previous.from), iso(daily.previous.to)], ['2026-12-22T17:00:00.000Z', '2026-12-23T17:00:00.000Z']);
  // 00:30 ngày 25/12 giờ Việt Nam vẫn là 24/12 theo UTC: kỳ ngày vẫn là 24/12.
  assert.equal(reportPeriod('daily', Date.parse('2026-12-24T17:30:00Z')).key, 'daily:2026-12-24');
  // 08:30 thứ Hai 28/12: tuần 21/12–27/12; giữa tuần vẫn lấy tuần đã trọn gần nhất.
  const weekly = reportPeriod('weekly', Date.parse('2026-12-28T01:30:00Z'));
  assert.deepEqual([iso(weekly.from), iso(weekly.to), weekly.key], ['2026-12-20T17:00:00.000Z', '2026-12-27T17:00:00.000Z', 'weekly:2026-12-21']);
  assert.equal(reportPeriod('weekly', Date.parse('2026-12-30T05:00:00Z')).key, 'weekly:2026-12-21');
  assert.equal(iso(weekly.previous.from), '2026-12-13T17:00:00.000Z');
  assert.throws(() => reportPeriod('monthly', Date.now()), RangeError);
});

test('Tin nhắn báo cáo: số định dạng Việt Nam, so với kỳ trước, thiếu số liệu thì ghi "–"', () => {
  assert.deepEqual([change(5, 5), change(5, 0), change(0, 0), change(null, 3), change(132, 100), change(95, 100), change(1001, 1000)],
    ['không đổi', 'kỳ trước 0', 'không đổi', '', '▲ 32%', '▼ 5%', '▲ <1%']);
  const period = reportPeriod('daily', Date.parse('2026-12-25T01:30:00Z'));
  const figures = { revenueVnd: 285000, refundedVnd: 0, orders: 14, newPlans: 12, gifts: 63, senders: 41, creators: 97, accounts: 38,
    visits: 2140, visitors: null };
  const previous = { ...figures, revenueVnd: 216000, orders: 14, accounts: 40, visits: null, visitors: null };
  const { html, text } = formatReport(period, figures, previous);
  assert.match(html, /^<b>Momevia · Báo cáo ngày 24\/12\/2026<\/b>\n<i>So với ngày 23\/12\/2026<\/i>/);
  assert.match(html, /Doanh thu: <b>285\.000đ<\/b> \(▲ 32%\)/);
  assert.match(html, /Gói bán được: <b>14<\/b> · 12 gói mới, 2 lần mua thêm người \(không đổi\)/);
  assert.match(html, /Người gửi thiệp: <b>41<\/b> · 63 thiệp/);
  assert.match(html, /Tài khoản mới: <b>38<\/b> \(▼ 5%\)/);
  assert.match(html, /Lượt truy cập: <b>2\.140<\/b>\n/);
  assert.match(html, /Người truy cập: <b>–<\/b>\n/);
  // Không có hoàn tiền ở cả hai kỳ thì bỏ dòng; bản xem trước không còn thẻ HTML.
  assert.doesNotMatch(html, /Hoàn tiền/);
  assert.doesNotMatch(text, /<\/?[bi]>/);
  assert.match(formatReport(period, { ...figures, refundedVnd: 19000 }, previous, { test: true }).html,
    /\(gửi thử từ Admin\)[\s\S]*Hoàn tiền: <b>19\.000đ<\/b> \(kỳ trước 0\)/);
  const weekly = reportPeriod('weekly', Date.parse('2026-12-28T01:30:00Z'));
  assert.match(formatReport(weekly, figures, previous).text, /^Momevia · Báo cáo tuần 21\/12 – 27\/12\/2026\nSo với tuần 14\/12 – 20\/12\/2026/);
});

test('Số liệu theo kỳ: chỉ tính ngày trong kỳ, gói bán được không gồm đơn thử, tách gói mới và mua thêm người', async () => {
  const order = (paidAt, extra = {}) => ({ status: 'paid', provider: 'payos', amountVnd: 19000, isTest: false, base: true, paidAt, ...extra });
  const store = { mode: 'json', available: async () => true, allOrders: async () => [
    order('2026-12-24T02:00:00Z'), order('2026-12-24T03:00:00Z', { base: false, amountVnd: 9000 }),
    order('2026-12-24T04:00:00Z', { isTest: true }), order('2026-12-24T05:00:00Z', { provider: 'grant' }),
    // 17:00 UTC 24/12 là 00:00 ngày 25/12 giờ Việt Nam: thuộc kỳ sau.
    order('2026-12-24T17:00:00Z'),
  ] };
  const reports = createCardPlanAdmin({ service: {}, store, env: {}, designsRepository: { read: () => ({ publications: {} }) },
    users: { all: async () => [] }, now: () => Date.parse('2026-12-25T01:30:00Z') });
  const { rows } = await reports.periodSeries(1, Date.parse('2026-12-24T16:59:59Z'));
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].date, rows[0].revenueVnd, rows[0].testRevenueVnd, rows[0].orders, rows[0].paidOrders, rows[0].newPlans],
    ['2026-12-24', 28000, 19000, 3, 2, 1]);
});

test('Telegram: thiếu hoặc sai cấu hình không làm Backend dừng; lỗi không lộ token', async () => {
  assert.equal(createTelegramSender({}).status, 'unconfigured');
  assert.equal(createTelegramSender({ TELEGRAM_BOT_TOKEN: TOKEN }).status, 'invalid');
  assert.equal(createTelegramSender({ TELEGRAM_BOT_TOKEN: 'abc', TELEGRAM_CHAT_ID: '-100123' }).status, 'invalid');
  const calls = [];
  const reply = (status, body) => async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }); };
  const sender = createTelegramSender({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '-1001234567890' }, { send: reply(200, { ok: true }) });
  assert.equal(sender.status, 'ready');
  await sender.send('<b>Xin chào</b>');
  assert.equal(calls[0].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
  assert.equal(calls[0].init.redirect, 'error');
  assert.deepEqual(JSON.parse(calls[0].init.body), { chat_id: '-1001234567890', text: '<b>Xin chào</b>', parse_mode: 'HTML',
    link_preview_options: { is_disabled: true } });
  const rejected = createTelegramSender({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '@momevia_ops' },
    { send: reply(400, { ok: false, description: 'Bad Request: chat not found ' + TOKEN }) });
  await assert.rejects(rejected.send('x'), error => /chat not found/.test(error.message) && !error.message.includes(TOKEN));
  const offline = createTelegramSender({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '-100123' },
    { send: async () => { throw new Error('connect ' + TOKEN); } });
  await assert.rejects(offline.send('x'), error => !error.message.includes(TOKEN));
  await assert.rejects(sender.send('x'.repeat(4097)));
});

function harness({ fail = 0, deliveries = createDeliveryStore('json'), clock = Date.parse('2026-12-25T01:05:00Z') } = {}) {
  const sent = [];
  const warnings = [];
  const state = { clock, fail };
  const day = { revenueVnd: 19000, refundedVnd: 0, paidOrders: 1, newPlans: 1, gifts: 2, accounts: 1 };
  const reports = createOpsReports({
    periodSeries: async days => ({ rows: Array.from({ length: days }, () => day), senders: 2, creators: 3 }),
    traffic: async () => ({ visits: 10, visitors: 7 }),
    sender: { status: 'ready', async send(html) { if (state.fail-- > 0) throw new Error('Telegram từ chối tin nhắn (500).'); sent.push(html); } },
    deliveries, now: () => state.clock, warn: message => warnings.push(message),
  });
  return { reports, sent, warnings, state };
}

test('Lịch gửi: từ 08:00 đến trước 12:00 giờ Việt Nam, mỗi kỳ một lần, thứ Hai gửi thêm báo cáo tuần', async () => {
  const { reports, sent, state } = harness({ clock: Date.parse('2026-12-25T00:59:00Z') });
  await reports.tick();
  assert.equal(sent.length, 0, '07:59 chưa gửi');
  state.clock = Date.parse('2026-12-25T01:05:00Z');
  await reports.tick();
  await reports.tick();
  assert.equal(sent.length, 1, 'Gửi đúng một lần cho ngày 24/12');
  assert.match(sent[0], /Báo cáo ngày 24\/12\/2026[\s\S]*Doanh thu: <b>19\.000đ<\/b> \(không đổi\)[\s\S]*Người truy cập: <b>7<\/b>/);
  state.clock = Date.parse('2026-12-25T05:00:00Z');
  await reports.tick();
  assert.equal(sent.length, 1, '12:00 trở đi không gửi');
  state.clock = Date.parse('2026-12-28T02:00:00Z');
  await reports.tick();
  assert.equal(sent.length, 3);
  assert.match(sent[2], /Báo cáo tuần 21\/12 – 27\/12\/2026[\s\S]*Doanh thu: <b>133\.000đ<\/b>/);
});

test('Lịch gửi: gửi lỗi thì thử lại tối đa 3 lần; thiếu bảng 054 thì không gửi và chỉ báo một lần', async () => {
  const flaky = harness({ fail: 5 });
  for (let index = 0; index < 5; index++) await flaky.reports.tick();
  assert.equal(flaky.sent.length, 0, 'Dừng sau 3 lần lỗi trong một tiến trình');
  assert.equal((await flaky.reports.adminState(admin, 'daily')).lastError.key, 'daily:2026-12-24');
  const recovering = harness({ fail: 1 });
  await recovering.reports.tick();
  await recovering.reports.tick();
  assert.equal(recovering.sent.length, 1);
  assert.equal((await recovering.reports.adminState(admin, 'daily')).lastError, null);

  const missing = Object.assign(new Error("Table 'ops_report_deliveries' doesn't exist"), { code: 'ER_NO_SUCH_TABLE' });
  const broken = harness({ deliveries: { mode: 'mysql', claim: async () => { throw missing; }, recent: async () => { throw missing; } } });
  await broken.reports.tick();
  await broken.reports.tick();
  assert.equal(broken.sent.length, 0);
  assert.deepEqual(broken.warnings, ['Momevia ops report: delivery table unavailable (ER_NO_SUCH_TABLE).']);
  assert.equal((await broken.reports.adminState(admin, 'daily')).store, 'missing');
});

test('Kho MySQL: hai tiến trình cùng nhận một kỳ thì chỉ một bên gửi', async () => {
  const keys = new Set();
  const statements = [];
  const mysqlClient = { async execute(sql, params) {
    statements.push(sql.split(' ')[0]);
    if (sql.startsWith('INSERT IGNORE')) {
      const fresh = !keys.has(params[0]);
      keys.add(params[0]);
      return [{ affectedRows: fresh ? 1 : 0 }];
    }
    return [{ affectedRows: 1 }];
  } };
  const deliveries = createDeliveryStore('mysql', mysqlClient);
  const first = harness({ deliveries });
  const second = harness({ deliveries });
  await Promise.all([first.reports.tick(), second.reports.tick()]);
  assert.equal(first.sent.length + second.sent.length, 1);
  assert.deepEqual(statements, ['INSERT', 'INSERT', 'UPDATE']);
});

test('Admin: chỉ Admin vận hành xem trước và gửi thử; gửi thử cách nhau 30 giây', async () => {
  const { reports, sent, state } = harness();
  await assert.rejects(reports.adminState({ sub: 'u1', role: 'sender' }, 'daily'), error => error.status === 403);
  await assert.rejects(reports.adminState(admin, 'monthly'), error => error.status === 400);
  const view = await reports.adminState(admin, 'weekly');
  assert.equal(view.telegram, 'ready');
  assert.match(view.preview, /^Momevia · Báo cáo tuần/);
  await assert.rejects(reports.sendTest({ sub: 'u1', role: 'sender' }, 'daily'), error => error.status === 403);
  assert.deepEqual(await reports.sendTest(admin, 'daily'), { sent: true, comment: false });
  assert.match(sent[0], /gửi thử từ Admin/);
  await assert.rejects(reports.sendTest(admin, 'daily'), error => error.status === 429);
  state.clock += 31_000;
  await reports.sendTest(admin, 'daily');
  assert.equal(sent.length, 2);
  // Gửi thử không đánh dấu kỳ: lịch 08:00 vẫn gửi báo cáo thật.
  await reports.tick();
  assert.equal(sent.length, 3);
  const unconfigured = createOpsReports({ periodSeries: async () => ({ rows: [], senders: 0, creators: 0 }),
    sender: { status: 'unconfigured' }, deliveries: createDeliveryStore('json') });
  await assert.rejects(unconfigured.sendTest(admin, 'daily'), error => error.status === 409);
});
