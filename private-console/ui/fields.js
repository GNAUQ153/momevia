export const t = (vi, en) => (document.documentElement.lang === 'en' ? en : vi);
export const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

const names = {
  overview: ['Tổng quan', 'Overview'],
  connections: ['Thiết lập kết nối', 'Connection settings'],
  telegramMode: ['Telegram', 'Telegram'],
  rssMode: ['Google Trends RSS', 'Google Trends RSS'],
  aiMode: ['Workers AI', 'Workers AI'],
  trendSummary: ['Thống kê trong bản tin', 'Trend summaries in bulletins'],
  threadsMode: ['Threads', 'Threads'],
  instagramMode: ['Instagram', 'Instagram'],
  tiktokMode: ['TikTok Discovery', 'TikTok Discovery'],
  youtubeMode: ['YouTube', 'YouTube'],
  mastodonMode: ['Mastodon', 'Mastodon'],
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
  scanEnabled: ['Quét nền', 'Background scans'],
  sendEnabled: ['Phát theo lịch', 'Scheduled delivery'],
  dailyRule: ['Kỳ ngày', 'Daily schedule'],
  weeklyRule: ['Kỳ tuần', 'Weekly schedule'],
  onceRule: ['Kỳ một lần', 'One-off schedule'],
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
  carousel: 'Instagram Carousel',
  mastodon: 'Mastodon',
  shorts: 'YouTube Shorts',
};
export const unknown = () => t('Chưa kiểm tra', 'Not checked');
export const label = (key) =>
  Object.hasOwn(names, key) ? t(...names[key]) : Object.hasOwn(brands, key) ? brands[key] : unknown();
export function title(key) {
  const page = /^facebookMode([1-9]\d*)$/.exec(key);
  if (page) return t('Trang Facebook ', 'Facebook Page ') + page[1];
  return key === 'ai' ? t('Chế độ AI', 'AI mode') : key === 'sources' ? t('Nguồn sử dụng', 'Selected sources') : label(key);
}
export const channelLabel = key => key === 'instagram' ? t('Instagram · bài ảnh', 'Instagram photo') :
  key === 'reels' ? 'Instagram Reels' : label(key);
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
    return (key === 'channels' ? value.map(channelLabel) : key === 'sources' ? value.map(label) : value).join(' · ');
  }
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([k, n]) => label(k) + ' ' + n)
      .join(' · ');
  if (['ai', 'approval', 'empty'].includes(key)) return label(value);
  if (['dailyRule', 'weeklyRule', 'onceRule'].includes(key)) {
    if (value === 'off') return label('off');
    if (key === 'onceRule') return value;
    const [times, days] = value.split(' ');
    const names = t(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    const weekdays = days?.split(',').map(day => names[Number(day) - 1]).filter(Boolean);
    return times.split(',').join(', ') + ' · ' + (weekdays?.join(', ') || t('Chưa chọn ngày', 'No days selected'));
  }
  if (key === 'trendSummary' || /Mode\d*$/.test(key)) {
    if (key === 'mastodonMode' && value === 'stats') return t('Thống kê hashtag', 'Hashtag statistics');
    return Object.hasOwn(modes, value) ? t(...modes[value]) : unknown();
  }
  return String(value);
}

const modes = {
  preview: ['Chỉ xem trước', 'Preview only'], authorized: ['Cho phép gửi', 'Allow delivery'],
  off: ['Tắt', 'Off'], read: ['Đọc RSS', 'Read RSS'], workers: ['Dùng Workers AI', 'Use Workers AI'],
  mock: ['Mô phỏng', 'Simulation'], manual: ['Xem theo yêu cầu', 'On demand'],
  auto: ['Quét theo lịch', 'Scheduled scans'], stats: ['Quét và thống kê', 'Scans and statistics'],
  daily: ['Bản tin ngày', 'Daily bulletin'], weekly: ['Bản tin tuần', 'Weekly bulletin'],
  both: ['Bản tin ngày và tuần', 'Daily and weekly bulletins'],
};
const reasons = {
  locked: ['Hạ tầng đang giới hạn kết nối này.', 'Infrastructure limits this connection.'],
  missing: ['Thiếu thông tin kết nối. Nhờ người vận hành kiểm tra.', 'Connection details are missing. Ask the operator to check them.'],
  mock: ['Chỉ chạy mô phỏng.', 'Simulation only.'],
  unselected: ['Chưa chọn trong Nguồn sử dụng.', 'Not enabled under Selected sources.'],
};

const issues = {
  profile: ['Chưa có hồ sơ cho nguồn của nhóm.', 'This group has no profile for the source.'],
  account: ['Thiếu tài khoản hoặc Trang đã duyệt.', 'An approved account or Page is missing.'],
  tokenMissing: ['Chưa cấp khóa kết nối.', 'The connection credential is missing.'],
  tokenFormat: ['Khóa kết nối sai định dạng.', 'The connection credential format is invalid.'],
  version: ['Phiên bản kết nối chưa hợp lệ.', 'The connection version is invalid.'],
  scopes: ['Tài khoản thiếu quyền truy cập cần thiết.', 'The account lacks the required access.'],
  purpose: ['Mục đích truy cập chưa được duyệt.', 'The access purpose has not been approved.'],
  server: ['Thiếu máy chủ HTTPS đã duyệt.', 'An approved HTTPS server is missing.'],
  region: ['Khu vực chưa được phép cho nguồn này.', 'This region is not approved for the source.'],
  queries: ['Thiếu từ khóa hoặc hashtag đã duyệt.', 'Approved keywords or hashtags are missing.'],
  ttl: ['Thời hạn giữ dữ liệu chưa hợp lệ.', 'The data retention period is invalid.'],
  daily: ['Chưa cấp số lượt đọc trong ngày.', 'No daily read quota has been configured.'],
  forwarding: ['Chưa có quyền chuyển tiếp kết quả.', 'Forwarding results is not permitted.'],
  storage: ['Chưa có quyền lưu dữ liệu.', 'Data storage is not permitted.'],
  archive: ['Chưa có quyền lưu và lưu trữ kết quả YouTube.', 'YouTube storage and archival permission is missing.'],
  derived: ['Chưa có quyền tính chỉ số dẫn xuất.', 'Derived metrics are not permitted.'],
  auto: ['Chưa có quyền quét theo lịch.', 'Scheduled scans are not permitted.'],
  aggregate: ['Chưa có quyền tổng hợp thống kê.', 'Aggregated statistics are not permitted.'],
  access: ['Hồ sơ hiện hành giới hạn quyền đọc.', 'The current profile limits read access.'],
  free: ['Chưa xác minh quyền dùng nguồn miễn phí.', 'Free access to the source is unverified.'],
  queryMismatch: ['Từ khóa của nhóm nằm ngoài phạm vi đã duyệt.', 'Group keywords fall outside the approved scope.'],
  savedEmpty: ['Nhóm đã lưu danh sách trống. Bot giữ nguyên lựa chọn này.', 'The group saved an empty list. The bot keeps that choice.'],
  binding: ['Kết nối đã thay đổi và cần được xác nhận lại.', 'The connection changed and needs to be confirmed again.'],
  network: ['Hạ tầng chưa cho phép nguồn kết nối mạng.', 'Infrastructure has not enabled network access for this source.'],
  unselected: reasons.unselected,
  unauthorized: ['Nhà cung cấp từ chối thông tin xác thực.', 'The provider rejected authentication.'],
  forbidden: ['Nhà cung cấp từ chối quyền truy cập.', 'The provider denied access.'],
  timeout: ['Nhà cung cấp chưa phản hồi trong thời hạn.', 'The provider did not respond in time.'],
  malformed: ['Phản hồi không đúng định dạng đã duyệt.', 'The response did not match the approved format.'],
  busy: ['Nguồn đang xử lý một lượt kiểm.', 'A check is already running for this source.'],
  quota: ['Nguồn đã hết hạn mức hoặc yêu cầu chờ.', 'The source reached its quota or requested a cooldown.'],
  aiBinding: ['Hạ tầng chưa kết nối Workers AI.', 'Infrastructure has not connected Workers AI.'],
  aiModel: ['Chưa có mô hình được duyệt.', 'No model has been approved.'],
  aiPrice: ['Biểu giá đã duyệt bị thiếu hoặc hết hạn.', 'The approved pricing is missing or expired.'],
  aiRSS: ['Chưa cho phép AI dùng Google Trends RSS.', 'AI is not permitted to use Google Trends RSS.'],
  aiFreeOnly: ['Mô hình không đáp ứng chính sách chỉ dùng miễn phí.', 'The model does not meet the free-only policy.'],
  aiCalls: ['Hạn mức lượt AI của nhóm bằng 0 hoặc đã hết.', 'The group’s AI call limit is zero or exhausted.'],
  aiBudget: ['Ngân sách AI của nhóm không đủ cho lượt mới.', 'The group has insufficient AI budget for a new call.'],
  aiAccount: ['Tài khoản đã đến giới hạn AI dùng chung.', 'The account has reached its shared AI limit.'],
  aiLocked: ['Chính sách hạ tầng đang khóa AI.', 'Infrastructure policy currently locks AI.'],
};

export function connectionIssue(field) {
  const issue = Object.hasOwn(issues, field.issue) ? issues[field.issue] :
    Object.hasOwn(reasons, field.reason) ? reasons[field.reason] : undefined;
  return issue ? t(...issue) : '';
}

export function connectionTitle(field) {
  return field.pageLabel || title(field.key);
}
const notes = {
  telegramMode: ['Cho phép gửi tin thật đến đích đã xác nhận. Lịch phát vẫn giữ nguyên.',
    'Allow actual messages to confirmed destinations. Delivery schedules stay unchanged.'],
  rssMode: ['Cho phép đọc xu hướng tìm kiếm từ Google theo vùng của nhóm.',
    'Allow Google search trends for the group’s selected region.'],
  aiMode: ['Chỉ dùng RSS với mô hình được duyệt trong hạn mức AI hiện tại.',
    'Uses RSS only, with the approved model and current AI limits.'],
  trendSummary: ['Ghép thống kê Google Trends vào lịch phát đã bật.',
    'Include Google Trends statistics in existing active schedules.'],
  youtubeMode: ['Cần quyền lưu và chuyển tiếp kết quả. Thống kê cần thêm quyền tính chỉ số dẫn xuất.',
    'Requires permission to store and forward results. Statistics also require permission to calculate derived metrics.'],
  mastodonMode: ['Chỉ tổng hợp hashtag của máy chủ đã được duyệt.',
    'Aggregates hashtags from the approved server only.'],
};

function accessGuide() {
  const guide = el('dl', undefined, 'access-guide');
  const levels = [
    ['manual', t('Xác nhận được đọc, lưu, chuyển dữ liệu tới Telegram và dùng nguồn miễn phí.',
      'Confirm permission to read, store and forward data to Telegram, and that access is free.')],
    ['auto', t('Thêm quyền quét tự động theo lịch của nhóm.',
      'Also allow automatic scans on the group’s schedule.')],
    ['stats', t('Thêm quyền tổng hợp số liệu từ các lượt quét tự động.',
      'Also allow statistics from scheduled scans.')],
  ];
  for (const [mode, text] of levels) {
    const level = el('div');
    level.append(el('dt', format('threadsMode', mode)), el('dd', text));
    guide.append(level);
  }
  return guide;
}

// Giữ nguyên các điều khiển đã dựng, chỉ chuyển vị trí những nguồn thiếu
// kết nối. Chọn nguồn không đồng nghĩa cấp quyền truy cập nguồn đó.
function arrangeSources(section, rows, intro, sourceCard, saved) {
  const missing = el('details', undefined, 'connection-missing');
  const heading = el('summary');
  missing.append(heading, el('p', t(...reasons.missing)));
  section.append(missing);
  function sync() {
    let hidden = 0;
    for (const { field, card, warning } of rows) {
      const name = field.key.split('Mode')[0];
      const prior = saved.includes(name);
      const selected = sourceCard?.querySelector('#source-' + name)?.checked ?? prior;
      if (field.reason === 'missing' && !selected) {
        missing.append(card);
        hidden++;
        continue;
      }
      section.insertBefore(card, missing);
      if (!field.reason || field.reason === 'unselected') {
        warning.hidden = selected;
        warning.textContent = prior ? t('Sẽ bỏ nguồn này nếu áp dụng lựa chọn mới.', 'Applying the new selection will remove this source.') :
          t(...reasons.unselected);
      }
    }
    intro.hidden = rows.every(({ field }) => !field.editable);
    heading.textContent = t('Nguồn chưa kết nối', 'Unconnected sources') + ' (' + hidden + ')';
    missing.hidden = hidden === 0;
  }
  sourceCard?.addEventListener('input', sync);
  sync();
}

export function connectionFields(view, fields, decorate) {
  const general = ['telegramMode', 'rssMode', 'aiMode', 'trendSummary'];
  const sources = fields.find(f => f.key === 'sources');
  const social = fields.filter(f => /^(?:(?:threads|instagram|youtube|tiktok|mastodon)Mode|facebookMode[1-9]\d*)$/.test(f.key));
  let sourceCard;
  const draw = (name, list, intro) => {
    if (!list.length) return;
    const section = el('section', undefined, 'connections');
    section.append(el('h3', name), intro);
    const rows = [];
    for (const f of list) {
      const card = el('article', undefined, 'connection');
      card.dataset.field = f.key;
      const summary = el('div', undefined, 'connection-info');
      const header = el('div', undefined, 'connection-heading');
      header.append(el('h4', connectionTitle(f)));
      summary.append(header);
      const simulated = ['telegramMode', 'aiMode'].includes(f.key) && (f.reason === 'mock' || f.effective === 'mock');
      if (simulated && f.key === 'telegramMode') summary.append(el('p',
        t('Tin thử chỉ vào hộp mô phỏng.', 'Test messages go to the simulated inbox only.')));
      else if (Object.hasOwn(notes, f.key)) summary.append(el('p', t(...notes[f.key])));
      header.append(el('small', t('Đang dùng · ', 'Effective · ') + format(f.key, simulated ? 'mock' : f.effective) +
        (f.rev ? ' · ' + label(f.source) + ' v' + f.rev : ''), 'value'));
      if (!simulated && f.value !== f.effective) summary.append(el('small', t('Đã chọn · ', 'Selected · ') + format(f.key, f.value)));
      const warning = el('p', undefined, 'warn');
      if (!simulated) warning.textContent = connectionIssue(f);
      if (list === social || warning.textContent) summary.append(warning);
      if (!f.editable) header.append(el('small', t('Chỉ xem', 'Read only')));
      card.append(summary);
      decorate(card, f);
      section.append(card);
      rows.push({ field:f, card, warning });
    }
    if (list === social) arrangeSources(section, rows, intro, sourceCard, sources?.value ?? []);
    view.append(section);
  };
  draw(t('Hoạt động của nhóm', 'Group operation'), general.map(k => fields.find(f => f.key === k)).filter(Boolean),
    el('p', t('Quản lý chế độ hoạt động trong phạm vi đã cấp. Khóa kết nối và ngân sách được quản lý riêng.',
      'Choose modes within your granted access. Connection keys and spending limits are managed separately.')));
  if (sources) {
    sourceCard = fieldCard(sources, true);
    sourceCard.className = 'connection-sources';
    sourceCard.append(el('p', t('Cấp quyền truy cập bên dưới không tự chọn nguồn.',
      'Granting access below does not select a source.')));
    decorate(sourceCard, sources);
    view.append(sourceCard);
  }
  draw(t('Quyền truy cập nguồn', 'Source permissions'), social, social.some(f => f.key !== 'mastodonMode') ?
    accessGuide() : el('p', t('Chỉ bật khi được phép thu thập và chia sẻ số liệu.', 'Enable only when authorized to collect and share statistics.')));
  if (!fields.length) view.append(el('p', t('Nhóm này chưa có kết nối để thiết lập.', 'No connections are available for this group.')));
}

export function fieldCard(f, compact = false) {
  const card = el('article');
  card.dataset.field = f.key;
  card.append(
    el('h3', connectionTitle(f)),
    ...(!compact || f.rev ? [el('small', label(f.source) + ' · v' + f.rev)] : []),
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
