// Module báo cáo định kỳ: gom số liệu đã tính sẵn (doanh thu, gói, thiệp, tài khoản, truy cập) rồi gửi vào nhóm Telegram.
// Số liệu do code tính từ cơ sở dữ liệu; không có bước nào để AI hay người nhập tay con số.
import { localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { REPORT_KINDS, formatReport, reportPeriod, vnHour, vnWeekday } from './report.mjs';
import { createTelegramSender } from './telegram.mjs';
import { createCommentator } from './commentary.mjs';

export { formatReport, reportPeriod } from './report.mjs';
export { createTelegramSender } from './telegram.mjs';
export { createCommentator } from './commentary.mjs';

// Gửi từ 08:00 đến trước 12:00 giờ Việt Nam; Backend khởi động lại trong khung này vẫn gửi bù đúng một lần.
const SEND_FROM_HOUR = 8;
const SEND_UNTIL_HOUR = 12;
const TICK_MS = 5 * 60_000;
const MAX_FAILURES = 3;
const TEST_COOLDOWN_MS = 30_000;

/** Kho đánh dấu kỳ đã gửi. MySQL dùng khóa chính để hai tiến trình không cùng gửi; JSON chỉ giữ trong bộ nhớ (chạy local). */
export function createDeliveryStore(mode, mysqlClient) {
  if (mode !== 'mysql') {
    const rows = new Map();
    return {
      mode: 'memory',
      async claim(key, at) { if (rows.has(key)) return false; rows.set(key, { key, status: 'sending', claimedAt: at, sentAt: null }); return true; },
      async sent(key, at) { const row = rows.get(key); if (row) Object.assign(row, { status: 'sent', sentAt: at }); },
      async release(key) { rows.delete(key); },
      async recent() { return [...rows.values()].sort((a, b) => b.claimedAt.localeCompare(a.claimedAt)).slice(0, 10); },
    };
  }
  return {
    mode: 'mysql',
    async claim(key, at) {
      const [result] = await mysqlClient.execute(
        "INSERT IGNORE INTO ops_report_deliveries(report_key,status,claimed_at) VALUES (?,'sending',?)", [key, mysqlDate(at)]);
      return result.affectedRows === 1;
    },
    async sent(key, at) {
      await mysqlClient.execute("UPDATE ops_report_deliveries SET status='sent',sent_at=? WHERE report_key=?", [mysqlDate(at), key]);
    },
    async release(key) {
      await mysqlClient.execute("DELETE FROM ops_report_deliveries WHERE report_key=? AND status='sending'", [key]);
    },
    async recent() {
      const [rows] = await mysqlClient.execute(
        'SELECT report_key,status,claimed_at,sent_at FROM ops_report_deliveries ORDER BY claimed_at DESC LIMIT 10');
      return rows.map(row => ({ key: row.report_key, status: row.status, claimedAt: mysqlTimestampToIso(row.claimed_at),
        sentAt: row.sent_at ? mysqlTimestampToIso(row.sent_at) : null }));
    },
  };
}

/**
 * @param {{ periodSeries: (days:number, at:number) => Promise<any>, traffic?: ((from:string,to:string) => Promise<any>) | null,
 *   sender: any, deliveries: any, now?: () => number, warn?: (message:string) => void }} options
 */
export function createOpsReports({ periodSeries, traffic = null, sender, deliveries, commentator = { status: 'disabled' }, now = Date.now,
  warn = console.warn }) {
  const failures = new Map();
  let timer = null;
  let running = null;
  let lastError = null;
  let lastTest = 0;
  let storeMissing = false;

  async function figures({ from, to }, days) {
    const { rows, senders, creators } = await periodSeries(days, to - 1);
    const sum = key => rows.reduce((total, row) => total + row[key], 0);
    // Thống kê truy cập giữ 30 ngày và có thể đang tắt: thiếu thì để null ("–"), không chặn báo cáo.
    const visits = traffic ? await traffic(new Date(from).toISOString(), new Date(to).toISOString()).catch(() => null) : null;
    return { revenueVnd: sum('revenueVnd'), refundedVnd: sum('refundedVnd'), orders: sum('paidOrders'), newPlans: sum('newPlans'),
      gifts: sum('gifts'), senders, creators, accounts: sum('accounts'), visits: visits?.visits ?? null, visitors: visits?.visitors ?? null };
  }
  // withComment: chỉ khi gửi vào nhóm (lịch hoặc gửi thử) mới gọi AI; xem trước trong Admin không tốn lượt gọi.
  async function compose(kind, at, { test = false, withComment = false } = {}) {
    const period = reportPeriod(kind, at);
    const [current, previous] = await Promise.all([figures(period, period.days), figures(period.previous, period.days)]);
    const comment = withComment && commentator.status === 'ready'
      ? await commentator.comment(period, current, previous, now()).catch(() => null) : null;
    return { period, figures: current, comment, ...formatReport(period, current, previous, { test, comment }) };
  }
  async function deliver(kind, at) {
    const period = reportPeriod(kind, at);
    if ((failures.get(period.key) ?? 0) >= MAX_FAILURES) return;
    let claimed;
    try { claimed = await deliveries.claim(period.key, new Date(at).toISOString()); }
    catch (error) {
      // Chưa chạy migration 054: không gửi để tránh gửi trùng; báo một lần trong log.
      if (!storeMissing) warn('Momevia ops report: delivery table unavailable (' + (error?.code ?? 'error') + ').');
      storeMissing = true;
      return;
    }
    storeMissing = false;
    if (!claimed) return;
    try {
      const report = await compose(kind, at, { withComment: true });
      await sender.send(report.html);
      await deliveries.sent(period.key, new Date(now()).toISOString());
      failures.delete(period.key);
      lastError = null;
    } catch (error) {
      failures.set(period.key, (failures.get(period.key) ?? 0) + 1);
      lastError = { key: period.key, at: new Date(now()).toISOString(), message: String(error?.message ?? 'error').slice(0, 200) };
      warn('Momevia ops report delivery failed.');
      // Trả lại kỳ để lần kiểm tra sau gửi lại (tối đa 3 lần mỗi tiến trình).
      await deliveries.release(period.key).catch(() => {});
    }
  }
  async function tick() {
    if (sender.status !== 'ready' || running) return;
    const at = now();
    const hour = vnHour(at);
    if (hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR) return;
    running = (async () => {
      await deliver('daily', at);
      if (vnWeekday(at) === 0) await deliver('weekly', at);
    })().finally(() => { running = null; });
    await running;
  }

  return {
    tick,
    compose,
    start() {
      // Chỉ tự gửi khi kho đánh dấu là MySQL: máy local (JSON) có cấu hình Telegram cũng không gửi lặp mỗi lần khởi động.
      if (sender.status !== 'ready' || deliveries.mode !== 'mysql' || timer) return;
      timer = setInterval(() => { void tick(); }, TICK_MS);
      timer.unref?.();
      // Kiểm tra lần đầu sau khi Backend đã khởi động xong.
      setTimeout(() => { void tick(); }, 30_000).unref?.();
    },
    async close() {
      clearInterval(timer);
      timer = null;
      await running?.catch(() => {});
    },
    async adminState(actor, kind) {
      requireAdminPermission(actor, 'operations');
      if (!REPORT_KINDS.includes(kind)) throw localizedError(400, 'errors.validation');
      const recent = await deliveries.recent().then(rows => ({ rows, ok: true }), () => ({ rows: [], ok: false }));
      const preview = await compose(kind, now()).then(report => report.text, () => null);
      return { telegram: sender.status, schedule: { fromHour: SEND_FROM_HOUR, untilHour: SEND_UNTIL_HOUR, weeklyOn: 'monday' },
        store: recent.ok ? deliveries.mode : 'missing', deliveries: recent.rows, lastError, preview,
        ai: { status: commentator.status, lastIssue: commentator.lastIssue ?? null } };
    },
    async sendTest(actor, kind) {
      requireAdminPermission(actor, 'operations');
      if (!REPORT_KINDS.includes(kind)) throw localizedError(400, 'errors.validation');
      if (sender.status !== 'ready') throw localizedError(409, 'errors.unavailable');
      const at = now();
      if (at - lastTest < TEST_COOLDOWN_MS) throw localizedError(429, 'errors.rateLimit');
      lastTest = at;
      const report = await compose(kind, at, { test: true, withComment: true });
      try { await sender.send(report.html); }
      catch (error) {
        lastError = { key: 'test:' + kind, at: new Date(now()).toISOString(), message: String(error?.message ?? 'error').slice(0, 200) };
        throw localizedError(502, 'errors.unavailable');
      }
      return { sent: true, comment: Boolean(report.comment) };
    },
  };
}

export function createOpsReportModule({ env = process.env, mode, mysqlClient, periodSeries, traffic, send, now, aiClient }) {
  return createOpsReports({ periodSeries, traffic, sender: createTelegramSender(env, { send }), deliveries: createDeliveryStore(mode, mysqlClient),
    commentator: createCommentator(env, { client: aiClient }), now });
}

export function registerOpsReportRoutes(router, { reports, resolveUser }) {
  router.on('GET', '/admin/ops-report', async ({ req, res, url }) =>
    sendJson(res, 200, await reports.adminState(await resolveUser(req), url.searchParams.get('kind') || 'daily'), { 'cache-control': 'private, no-store' }));
  router.on('POST', '/admin/ops-report/test', async ({ req, res }) => {
    const actor = await resolveUser(req);
    const body = await parseJson(req, 256);
    sendJson(res, 200, await reports.sendTest(actor, body?.kind));
  });
}
