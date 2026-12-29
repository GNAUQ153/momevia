export const t = (vi, en) => (document.documentElement.lang === 'en' ? en : vi);
export const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

const names = {
  overview: ['Tổng quan', 'Overview'],
  profile: ['Hồ sơ và kênh', 'Profile & channels'],
  sources: ['Nguồn và lịch dịp', 'Sources & occasions'],
  schedule: ['Lịch và đích', 'Schedule & destination'],
  ai: ['AI và hạn mức', 'AI & limits'],
  delivery: ['Bản tin và đối soát', 'Delivery & reconciliation'],
  audit: ['Quyền và nhật ký', 'Access & history'],
  open: ['Mở', 'Open'],
  status: ['Trạng thái', 'Status'],
  content: ['Nội dung', 'Content'],
  approve: ['Duyệt', 'Approve'],
  industry: ['Ngành hoạt động', 'Industry'],
  brand: ['Thương hiệu', 'Brand'],
  audience: ['Đối tượng', 'Audience'],
  goal: ['Mục tiêu', 'Goal'],
  tone: ['Giọng văn', 'Tone'],
  channels: ['Kênh soạn', 'Writing channels'],
  language: ['Ngôn ngữ nội dung', 'Content language'],
  resources: ['Nguồn lực', 'Resources'],
  templates: ['Mẫu gợi ý', 'Suggested templates'],
  seconds: ['Độ dài video (giây)', 'Video duration (seconds)'],
  people: ['Số người', 'People'],
  face: ['Cho phép lộ mặt', 'Face visibility allowed'],
  budgetVnd: ['Ngân sách sản xuất (VND)', 'Production budget (VND)'],
  deadline: ['Hạn sản xuất', 'Production deadline'],
  weights: ['Trọng số', 'Weights'],
  competitors: ['Đối thủ', 'Competitors'],
  exclude: ['Chủ đề loại trừ', 'Excluded topics'],
  campaign: ['Chiến dịch', 'Campaign'],
  region: ['Vùng', 'Region'],
  keywords: ['Từ khóa', 'Keywords'],
  hashtags: ['Hashtag', 'Hashtags'],
  holidays: ['Lịch dịp', 'Occasions'],
  lookbackHours: ['Khoảng xem lại (giờ)', 'Lookback (hours)'],
  allowStale: ['Hiện dữ liệu cũ', 'Show stale data'],
  dedupHours: ['Tránh trùng (giờ)', 'Deduplication (hours)'],
  limit: ['Số ý tối đa', 'Idea limit'],
  empty: ['Khi kho rỗng', 'Empty results'],
  scanMinutes: ['Chu kỳ quét (phút)', 'Scan interval (minutes)'],
  timezone: ['Múi giờ', 'Time zone'],
  quiet: ['Giờ im lặng', 'Quiet hours'],
  approval: ['Duyệt kỳ', 'Bulletin approval'],
  catchupMinutes: ['Cửa sổ bù (phút)', 'Catch-up window (minutes)'],
  mergeWeekly: ['Gộp kỳ ngày và tuần trùng giờ', 'Merge coinciding daily and weekly runs'],
  alertPercent: ['Ngưỡng cảnh báo AI (%)', 'AI alert threshold (%)'],
  alertsPerDay: ['Cảnh báo mỗi ngày UTC', 'Alerts per UTC day'],
  aiModel: ['Mô hình được duyệt', 'Approved model'],
  aiBudgetMicros: ['Trần AI (micro USD)', 'AI cap (micro USD)'],
  aiCalls: ['Lượt AI mới mỗi tháng UTC', 'New AI calls per UTC month'],
  freeOnly: ['Chỉ dùng miễn phí', 'Free only'],
  product: ['Sản phẩm', 'Product'],
  timing: ['Thời điểm', 'Timing'],
  feasibility: ['Khả thi', 'Feasibility'],
  novelty: ['Tính mới', 'Novelty'],
  default: ['Mặc định', 'Default'],
  group: ['Nhóm', 'Group'],
  once: ['Một lần', 'One-time'],
  mock: ['Mô phỏng', 'Simulated'],
  preview: ['Xem trước', 'Preview'],
  authorized: ['Đã cấp quyền phát', 'Delivery authorized'],
  short: ['Báo ngắn', 'Brief alert'],
  seasonal: ['Giả định mùa vụ', 'Seasonal assumption'],
  silent: ['Im lặng', 'Silent'],
  review: ['Chờ duyệt', 'Review required'],
  auto: ['Tự động', 'Automatic'],
  off: ['Tắt', 'Off'],
  workers: ['Workers AI', 'Workers AI'],
  calendar: ['Lịch dịp', 'Calendar'],
  manual: ['Ghi chú tay', 'Manual notes'],
  design: ['Thiết kế', 'Design'],
  development: ['Phát triển', 'Development'],
  draft: ['Lưu nháp', 'Save draft'],
  apply: ['Áp dụng', 'Apply'],
  propose: ['Đề nghị', 'Request review'],
  pending: ['Đang chờ', 'Pending'],
  retry: ['Chờ thử lại', 'Awaiting retry'],
  leased: ['Đang xử lý', 'Processing'],
  sent: ['Đã gửi', 'Sent'],
  sending: ['Đang gửi', 'Sending'],
  unknown: ['Cần đối soát', 'Needs reconciliation'],
  cancelled: ['Đã hủy', 'Cancelled'],
  failed: ['Thất bại', 'Failed'],
};
const brands = {
  rss: 'Google Trends RSS',
  tiktok: 'TikTok',
  threads: 'Threads',
  facebook: 'Facebook',
  instagram: 'Instagram',
  youtube: 'YouTube',
  reels: 'Reels',
  shorts: 'YouTube Shorts',
};
export const unknown = () => t('Chưa kiểm tra', 'Not checked');
export const label = (key) =>
  Object.hasOwn(names, key) ? t(...names[key]) : Object.hasOwn(brands, key) ? brands[key] : unknown();
export const title = (key) =>
  key === 'ai' ? t('Chế độ AI', 'AI mode') : key === 'sources' ? t('Nguồn sử dụng', 'Selected sources') : label(key);
export const yes = (value) => (value == null ? unknown() : value ? t('Có', 'Yes') : t('Không', 'No'));
export const when = (at) => (Number.isFinite(at) ? new Date(at).toLocaleString(t('vi-VN', 'en-US')) : unknown());

export function format(key, value) {
  if (value === undefined) return unknown();
  if (value === null) return t('Chưa chốt', 'Undecided');
  if (value === '') return t('Để trống', 'Blank');
  if (typeof value === 'boolean') return yes(value);
  if (Array.isArray(value)) {
    if (!value.length) return t('Danh sách trống', 'Empty list');
    if (key === 'holidays')
      return value
        .map((h) =>
          [
            h.date,
            h.title,
            h.remindDays
              ? t('Nhắc trước (ngày) ', 'Reminders (days) ') + (h.remindDays.join(', ') || t('Tắt', 'Off'))
              : '',
          ].join(' '),
        )
        .join('\n');
    return (['channels', 'sources'].includes(key) ? value.map(label) : value).join(' · ');
  }
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([k, n]) => label(k) + ' ' + n)
      .join(' · ');
  if (['ai', 'approval', 'empty'].includes(key)) return label(value);
  return String(value);
}

export function fieldCard(f) {
  const card = el('article');
  card.dataset.field = f.key;
  card.append(
    el('h3', title(f.key)),
    el('small', label(f.source) + ' · v' + f.rev),
    el('p', t('Đang dùng · ', 'Effective · ') + format(f.key, f.effective), 'value'),
  );
  if (f.source === 'campaign' || f.source === 'once' || JSON.stringify(f.value) !== JSON.stringify(f.effective))
    card.append(el('p', t('Giá trị nhóm · ', 'Group value · ') + format(f.key, f.value)));
  if (Object.hasOwn(f, 'draft')) {
    card.append(el('p', t('Nháp riêng · ', 'Personal draft · ') + format(f.key, f.draft)));
    if (!f.draftValid) card.append(el('p', t('Nháp cần sửa.', 'Draft needs corrections.'), 'warn'));
    if (f.draftBase !== f.rev)
      card.append(el('p', t('Nhóm đã thay đổi từ khi lưu nháp.', 'The group changed after this draft.'), 'warn'));
  }
  if (!f.editable) card.append(el('small', t('Chỉ xem', 'Read only')));
  return card;
}
