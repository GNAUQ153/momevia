// Báo cáo định kỳ cho nhóm vận hành: tính kỳ báo cáo theo giờ Việt Nam và soạn tin nhắn.
// Chỉ dùng số tổng (không tên, email hay mã thiệp) để có thể gửi vào nhóm chat.
const VN_OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86400_000;
export const REPORT_KINDS = ['daily', 'weekly'];

const vnDate = ms => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);
const vnStart = date => Date.parse(date + 'T00:00:00+07:00');
/** Thứ trong tuần theo giờ Việt Nam: 0 = thứ Hai … 6 = Chủ nhật. */
export const vnWeekday = ms => (new Date(ms + VN_OFFSET_MS).getUTCDay() + 6) % 7;
export const vnHour = ms => new Date(ms + VN_OFFSET_MS).getUTCHours();

/**
 * Kỳ đã trọn gần nhất: ngày = hôm qua; tuần = thứ Hai đến Chủ nhật tuần trước.
 * from/to tính bằng ms UTC, to không thuộc kỳ. previous là kỳ liền trước cùng độ dài để so sánh.
 */
export function reportPeriod(kind, now) {
  if (!REPORT_KINDS.includes(kind)) throw new RangeError('Invalid report kind');
  const today = vnStart(vnDate(now));
  const days = kind === 'weekly' ? 7 : 1;
  const to = kind === 'weekly' ? today - vnWeekday(now) * DAY_MS : today;
  const from = to - days * DAY_MS;
  return { kind, days, from, to, key: kind + ':' + vnDate(from), previous: { from: from - days * DAY_MS, to: from } };
}

const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const number = new Intl.NumberFormat('vi-VN');
const count = value => value === null || value === undefined ? '–' : number.format(value);
const money = value => value === null || value === undefined ? '–' : number.format(value) + 'đ';
const label = ms => {
  const [year, month, day] = vnDate(ms).split('-');
  return { short: `${day}/${month}`, full: `${day}/${month}/${year}` };
};
const span = ({ from, to }, days) => days === 1 ? label(from).full : `${label(from).short} – ${label(to - DAY_MS).full}`;

/** So với kỳ trước: phần trăm khi kỳ trước khác 0, còn không thì ghi rõ số kỳ trước. */
export function change(current, previous) {
  if (current === null || current === undefined || previous === null || previous === undefined) return '';
  if (current === previous) return 'không đổi';
  if (!previous) return 'kỳ trước 0';
  const percent = Math.round((current - previous) / previous * 100);
  if (!percent) return current > previous ? '▲ <1%' : '▼ <1%';
  return (percent > 0 ? '▲ ' : '▼ ') + Math.abs(percent) + '%';
}

/**
 * Soạn tin nhắn HTML cho Telegram (chỉ dùng thẻ b/i) và bản chữ thường để Admin xem trước.
 * figures/previous: { revenueVnd, refundedVnd, orders, newPlans, gifts, senders, creators, accounts, visits, visitors },
 * comment: nhận xét ngắn đã kiểm (hoặc null),
 * giá trị null nghĩa là chưa có số liệu (bảng chưa có hoặc thống kê đang tắt).
 */
export function formatReport(period, figures, previous, { test = false, comment = null } = {}) {
  const days = period.days;
  const title = (days === 1 ? 'Báo cáo ngày ' : 'Báo cáo tuần ') + span(period, days);
  const versus = (days === 1 ? 'So với ngày ' : 'So với tuần ') + span(period.previous, days);
  const line = (name, value, key, extra = '') => {
    const delta = key ? change(figures[key], previous[key]) : '';
    return [`${name}: <b>${escapeHtml(value)}</b>`, extra, delta && `(${delta})`].filter(Boolean).join(' ');
  };
  const plans = figures.orders === null ? '' : `· ${count(figures.newPlans)} gói mới, ${count(figures.orders - figures.newPlans)} lần mua thêm người`;
  const lines = [
    `<b>Momevia · ${escapeHtml(title)}</b>${test ? ' <i>(gửi thử từ Admin)</i>' : ''}`,
    `<i>${escapeHtml(versus)}</i>`,
    '',
    line('Doanh thu', money(figures.revenueVnd), 'revenueVnd'),
    ...(figures.refundedVnd || previous.refundedVnd ? [line('Hoàn tiền', money(figures.refundedVnd), 'refundedVnd')] : []),
    line('Gói bán được', count(figures.orders), 'orders', plans),
    line('Người gửi thiệp', count(figures.senders), 'senders', figures.gifts === null ? '' : `· ${count(figures.gifts)} thiệp`),
    line('Người làm thiệp', count(figures.creators), 'creators'),
    line('Tài khoản mới', count(figures.accounts), 'accounts'),
    line('Lượt truy cập', count(figures.visits), 'visits'),
    line('Người truy cập', count(figures.visitors), 'visitors'),
    // Nhận xét do AI viết (đã kiểm số khớp bảng); ghi rõ nguồn để người đọc phân biệt với số liệu.
    ...(comment ? ['', `<b>Nhận xét (AI):</b> ${escapeHtml(comment)}`] : []),
    '',
    '<i>Giờ Việt Nam. Không gồm đơn thử và gói Admin cấp. "–" là chưa có số liệu.</i>',
  ];
  const html = lines.join('\n');
  const text = html.replace(/<\/?(b|i)>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return { html, text };
}
