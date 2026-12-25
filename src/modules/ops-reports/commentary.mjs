// Nhận xét ngắn do AI viết cho báo cáo định kỳ. AI chỉ đọc bảng số đã tính sẵn và không được tạo số mới:
// mọi con số trong nhận xét phải trùng với một giá trị trong bảng, nếu không thì bỏ nhận xét (báo cáo vẫn gửi).
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { change } from './report.mjs';

export const COMMENTARY_MODEL = 'claude-haiku-5-5';
const MAX_LENGTH = 420;
const number = new Intl.NumberFormat('vi-VN');

const SYSTEM = `Bạn viết phần nhận xét ngắn cho báo cáo kinh doanh nội bộ của Momevia, một ứng dụng thiệp điện tử ở Việt Nam. Người đọc là nhóm sáng lập, xem báo cáo trên điện thoại.

Viết 2 đến 3 câu tiếng Việt có dấu, giọng trung tính và chuyên nghiệp. Không chào hỏi, không emoji, không markdown, không xuống dòng. Nêu thay đổi đáng chú ý nhất so với kỳ trước, rồi một liên hệ giữa các chỉ số nếu bảng cho thấy điều đó (ví dụ tỷ lệ người làm thiệp đã gửi thiệp, giá trị trung bình mỗi đơn).

Chỉ dựa vào bảng được cung cấp. Mọi con số bạn nhắc phải chép nguyên văn từ bảng, đúng định dạng (dấu chấm ngăn cách hàng nghìn, ký hiệu đ, %). Không tự tính con số mới, không làm tròn lại, không nhắc ngày tháng. Chỉ số ghi "chưa có số liệu" hoặc kỳ trước bằng 0 thì không so sánh phần trăm. Không đoán nguyên nhân bên ngoài bảng và không đưa lời khuyên.`;

const formatValue = (value, unit) => value === null || value === undefined ? null : number.format(value) + (unit === 'vnd' ? 'đ' : '');
const percent = value => Math.round(value) + '%';

/** Bảng số cho AI và tập con số được phép xuất hiện trong nhận xét. */
export function commentaryFacts(period, figures, previous) {
  const metrics = [
    ['Doanh thu', 'revenueVnd', 'vnd'], ['Hoàn tiền', 'refundedVnd', 'vnd'], ['Gói bán được', 'orders'], ['Gói mới', 'newPlans'],
    ['Người gửi thiệp', 'senders'], ['Thiệp đã gửi', 'gifts'], ['Người làm thiệp', 'creators'], ['Tài khoản mới', 'accounts'],
    ['Lượt truy cập', 'visits'], ['Người truy cập', 'visitors'],
  ];
  const allowed = new Set();
  const keep = text => { for (const token of numbersIn(text)) allowed.add(token); return text; };
  const lines = metrics.map(([name, key, unit]) => {
    const current = formatValue(figures[key], unit);
    const before = formatValue(previous[key], unit);
    const delta = change(figures[key], previous[key]);
    return keep(`${name}: ${current ?? 'chưa có số liệu'}; kỳ trước: ${before ?? 'chưa có số liệu'}${delta ? '; so sánh: ' + delta : ''}`);
  });
  // Chỉ số suy ra được tính sẵn ở đây để AI không phải tự tính.
  const derived = [];
  if (figures.creators && figures.senders !== null) derived.push(`Tỷ lệ người làm thiệp đã gửi thiệp: ${percent(figures.senders / figures.creators * 100)}`);
  if (figures.orders) derived.push(`Doanh thu trung bình mỗi đơn: ${formatValue(Math.round(figures.revenueVnd / figures.orders), 'vnd')}`);
  if (figures.visitors && figures.accounts !== null) derived.push(`Tỷ lệ người truy cập tạo tài khoản: ${percent(figures.accounts / figures.visitors * 100)}`);
  derived.forEach(keep);
  const kind = period.days === 1 ? 'ngày' : 'tuần';
  return { allowed, prompt: `Báo cáo ${kind}, so với ${kind} liền trước.\n\n${lines.join('\n')}${derived.length ? '\n\n' + derived.join('\n') : ''}` };
}

/** Mọi cụm số trong một đoạn chữ, bỏ dấu câu ở cuối ("36.000," → "36.000"). */
export function numbersIn(text) {
  return (String(text).match(/\d[\d.,]*/g) ?? []).map(token => token.replace(/[.,]+$/, ''));
}

/** Kiểm nhận xét trước khi gửi: độ dài, không thẻ HTML, mọi con số đều có trong bảng. Trả lý do khi bị loại. */
export function checkCommentary(text, allowed) {
  if (typeof text !== 'string') return { ok: false, reason: 'empty' };
  const comment = text.replace(/\s+/g, ' ').trim();
  if (comment.length < 20) return { ok: false, reason: 'empty' };
  if (comment.length > MAX_LENGTH) return { ok: false, reason: 'too-long' };
  if (/[<>]/.test(comment)) return { ok: false, reason: 'markup' };
  const unknown = numbersIn(comment).filter(token => !allowed.has(token));
  if (unknown.length) return { ok: false, reason: 'unknown-number' };
  return { ok: true, comment };
}

/**
 * Bật bằng OPS_REPORT_AI_ENABLED=true và ANTHROPIC_API_KEY. Lỗi, hết giờ hay nhận xét bị loại đều trả null:
 * báo cáo vẫn gửi, chỉ không có phần nhận xét. Không ghi khóa API hay nội dung trả về vào log.
 */
export function createCommentator(env, { client } = {}) {
  if (env.OPS_REPORT_AI_ENABLED !== 'true') return { status: 'disabled' };
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (!client && !key) return { status: 'unconfigured' };
  // Gửi thử từ Admin đi qua relay Hostinger (tối đa 45 giây): 12 giây mỗi lần, thử lại tối đa 1 lần.
  const api = client ?? new Anthropic({ apiKey: key, timeout: 12_000, maxRetries: 1 });
  let lastIssue = null;
  const fail = (reason, at) => { lastIssue = { reason, at: new Date(at).toISOString() }; return null; };
  return {
    status: 'ready',
    get lastIssue() { return lastIssue; },
    async comment(period, figures, previous, at = Date.now()) {
      const facts = commentaryFacts(period, figures, previous);
      let response;
      try {
        response = await api.messages.parse({
          model: COMMENTARY_MODEL,
          max_tokens: 2000,
          system: SYSTEM,
          messages: [{ role: 'user', content: facts.prompt }],
          output_config: {
            effort: 'low',
            format: jsonSchemaOutputFormat({
              type: 'object', properties: { comment: { type: 'string' } }, required: ['comment'], additionalProperties: false,
            }),
          },
        });
      } catch (error) {
        return fail(error instanceof Anthropic.APIError ? 'api-' + (error.status ?? 'connection') : 'request', at);
      }
      // refusal, max_tokens hay schema_enforcement_failed: không dùng nội dung trả về.
      if (response.stop_reason !== 'end_turn') return fail('stop-' + response.stop_reason, at);
      const checked = checkCommentary(response.parsed_output?.comment, facts.allowed);
      if (!checked.ok) return fail(checked.reason, at);
      lastIssue = null;
      return checked.comment;
    },
  };
}
