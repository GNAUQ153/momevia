import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMENTARY_MODEL, checkCommentary, commentaryFacts, createCommentator, numbersIn } from '../../../src/modules/ops-reports/commentary.mjs';
import { createDeliveryStore, createOpsReports, reportPeriod } from '../../../src/modules/ops-reports/index.mjs';

const period = reportPeriod('daily', Date.parse('2026-12-25T01:30:00Z'));
const figures = { revenueVnd: 36000, refundedVnd: 0, orders: 6, newPlans: 6, gifts: 25, senders: 17, creators: 24, accounts: 11,
  visits: 297, visitors: 178 };
const previous = { revenueVnd: 45000, refundedVnd: 0, orders: 5, newPlans: 5, gifts: 14, senders: 10, creators: 19, accounts: 12,
  visits: 283, visitors: 196 };
const admin = { sub: 'boss', role: 'admin' };
const fakeClient = (reply, requests = []) => ({ messages: { async parse(request) {
  requests.push(request);
  if (reply instanceof Error) throw reply;
  return reply;
} } });
const answer = comment => ({ stop_reason: 'end_turn', parsed_output: { comment } });

test('Bảng cho AI: số định dạng như báo cáo, chỉ số suy ra tính sẵn, tập số được phép nhắc', () => {
  const { prompt, allowed } = commentaryFacts(period, figures, previous);
  assert.match(prompt, /^Báo cáo ngày, so với ngày liền trước\./);
  assert.match(prompt, /Doanh thu: 36\.000đ; kỳ trước: 45\.000đ; so sánh: ▼ 20%/);
  assert.match(prompt, /Gói bán được: 6; kỳ trước: 5; so sánh: ▲ 20%/);
  assert.match(prompt, /Tỷ lệ người làm thiệp đã gửi thiệp: 71%/);
  assert.match(prompt, /Doanh thu trung bình mỗi đơn: 6\.000đ/);
  assert.match(prompt, /Tỷ lệ người truy cập tạo tài khoản: 6%/);
  for (const token of ['36.000', '45.000', '20', '71', '6.000', '178', '297']) assert(allowed.has(token), token);
  assert(!allowed.has('9.000'));
  const missing = commentaryFacts(period, { ...figures, visits: null, visitors: null, creators: null }, previous).prompt;
  assert.match(missing, /Lượt truy cập: chưa có số liệu; kỳ trước: 283/);
  assert.doesNotMatch(missing, /Tỷ lệ người làm thiệp/);
});

test('Kiểm nhận xét: chỉ nhận số có trong bảng, không thẻ HTML, độ dài vừa phải', () => {
  const { allowed } = commentaryFacts(period, figures, previous);
  assert.deepEqual(numbersIn('Doanh thu 36.000đ, giảm 20%.'), ['36.000', '20']);
  const good = 'Doanh thu giảm 20% còn 36.000đ dù số gói bán được tăng 20%. Tỷ lệ người làm thiệp đã gửi thiệp đạt 71%.';
  assert.deepEqual(checkCommentary('  ' + good + '\n', allowed), { ok: true, comment: good });
  assert.equal(checkCommentary('Doanh thu giảm 9.000đ so với hôm trước, cần theo dõi thêm.', allowed).reason, 'unknown-number');
  assert.equal(checkCommentary('Doanh thu giảm 20% so với kỳ trước, <b>cần</b> theo dõi.', allowed).reason, 'markup');
  assert.equal(checkCommentary('Ngắn.', allowed).reason, 'empty');
  assert.equal(checkCommentary('Doanh thu giảm. '.repeat(40), allowed).reason, 'too-long');
  assert.equal(checkCommentary(undefined, allowed).reason, 'empty');
});

test('Gọi AI: tắt mặc định, thiếu khóa thì không gọi; yêu cầu đúng model, effort thấp và định dạng JSON', async () => {
  assert.equal(createCommentator({}).status, 'disabled');
  assert.equal(createCommentator({ ANTHROPIC_API_KEY: 'sk-ant-test' }).status, 'disabled');
  assert.equal(createCommentator({ OPS_REPORT_AI_ENABLED: 'true' }).status, 'unconfigured');
  const requests = [];
  const good = 'Doanh thu giảm 20% còn 36.000đ, trong khi người gửi thiệp tăng lên 17. Tỷ lệ người làm thiệp đã gửi thiệp là 71%.';
  const ai = createCommentator({ OPS_REPORT_AI_ENABLED: 'true' }, { client: fakeClient(answer(good), requests) });
  assert.equal(ai.status, 'ready');
  assert.equal(await ai.comment(period, figures, previous), good);
  assert.equal(requests[0].model, COMMENTARY_MODEL);
  assert.equal(COMMENTARY_MODEL, 'claude-haiku-5-5');
  assert.equal(requests[0].output_config.effort, 'low');
  assert.equal(requests[0].output_config.format.type, 'json_schema');
  assert.deepEqual(requests[0].output_config.format.schema.required, ['comment']);
  assert.match(requests[0].system, /chép nguyên văn từ bảng/);
  assert.match(requests[0].messages[0].content, /Doanh thu: 36\.000đ/);
  assert.equal(ai.lastIssue, null);
});

test('Gọi AI: từ chối, lỗi mạng hay số lạ đều bỏ nhận xét và ghi lý do', async () => {
  const at = Date.parse('2026-12-25T01:05:00Z');
  const refused = createCommentator({ OPS_REPORT_AI_ENABLED: 'true' }, { client: fakeClient({ stop_reason: 'refusal', parsed_output: null }) });
  assert.equal(await refused.comment(period, figures, previous, at), null);
  assert.deepEqual(refused.lastIssue, { reason: 'stop-refusal', at: '2026-12-25T01:05:00.000Z' });
  const offline = createCommentator({ OPS_REPORT_AI_ENABLED: 'true' }, { client: fakeClient(new Error('socket hang up')) });
  assert.equal(await offline.comment(period, figures, previous, at), null);
  assert.equal(offline.lastIssue.reason, 'request');
  const invented = createCommentator({ OPS_REPORT_AI_ENABLED: 'true' },
    { client: fakeClient(answer('Doanh thu giảm khoảng 9.000đ so với hôm trước, cần theo dõi thêm.')) });
  assert.equal(await invented.comment(period, figures, previous, at), null);
  assert.equal(invented.lastIssue.reason, 'unknown-number');
});

test('Báo cáo: gửi vào nhóm thì kèm nhận xét AI đã kiểm; xem trước không gọi AI; AI lỗi vẫn gửi báo cáo', async () => {
  const sent = [];
  let calls = 0;
  let clock = Date.parse('2026-12-25T01:05:00Z');
  const day = { revenueVnd: 19000, refundedVnd: 0, paidOrders: 1, newPlans: 1, gifts: 2, accounts: 1 };
  const build = commentator => createOpsReports({
    periodSeries: async days => ({ rows: Array.from({ length: days }, () => day), senders: 2, creators: 3 }),
    sender: { status: 'ready', async send(html) { sent.push(html); } },
    deliveries: createDeliveryStore('json'), commentator, now: () => clock,
  });
  const reports = build({ status: 'ready', lastIssue: null, async comment() { calls++; return 'Doanh thu giữ nguyên 19.000đ & ổn định so với hôm trước.'; } });
  const view = await reports.adminState(admin, 'daily');
  assert.equal(calls, 0, 'Xem trước không gọi AI');
  assert.doesNotMatch(view.preview, /Nhận xét/);
  assert.deepEqual(view.ai, { status: 'ready', lastIssue: null });
  await reports.tick();
  assert.equal(calls, 1);
  assert.match(sent[0], /\n\n<b>Nhận xét \(AI\):<\/b> Doanh thu giữ nguyên 19\.000đ &amp; ổn định so với hôm trước\.\n\n<i>Giờ Việt Nam/);
  assert.deepEqual(await reports.sendTest(admin, 'daily'), { sent: true, comment: true });
  const broken = build({ status: 'ready', async comment() { throw new Error('boom'); } });
  clock += 60_000;
  assert.deepEqual(await broken.sendTest(admin, 'daily'), { sent: true, comment: false });
  assert.doesNotMatch(sent.at(-1), /Nhận xét/);
});
