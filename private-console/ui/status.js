import { el, label, t, when, yes, unknown } from './fields.js';

function line(parent, text, value) {
  parent.append(el('p', text + ' · ' + (value ?? unknown()), 'value'));
}
function parts(parent, data) {
  line(parent, t('Số kỳ', 'Periods'), data.periods);
  line(parent, t('Số phần tin', 'Message parts'), data.parts);
}

export function impact(parent, data) {
  parts(parent, data);
  line(parent, t('Múi giờ nhóm', 'Group time zone'), data.timezone);
  if (data.next?.length) {
    line(parent, t('Mốc lý thuyết theo giờ nhóm', 'Theoretical times in the group time zone'), data.next.join(' · '));
    parent.append(el('p', t('Chưa trừ giờ im lặng, tạm dừng hay điều kiện đích. Có thể bỏ qua mốc này.',
      'Quiet hours, pauses and destination checks may cause these times to be skipped.')));
  } else parent.append(el('p', t('Chưa có mốc dự kiến.', 'No times scheduled.')));
  if (Number.isFinite(data.scanMinutes)) line(parent, t('Chu kỳ quét (phút)', 'Scan interval (minutes)'), data.scanMinutes);
  if (data.scanChanged && data.scanMinutes > 0) parent.append(el('p', t('Giờ quét mới phụ thuộc lúc áp dụng trên Telegram.',
    'The new scan time depends on when the change is applied in Telegram.')));
  line(parent, t('Phát theo lịch', 'Scheduled delivery'), yes(data.active));
  line(parent, t('Quét nền', 'Background scans'), yes(data.scan));
  line(parent, t('Tạm dừng', 'Paused'), yes(data.paused));
  line(parent, t('Đã chọn đích', 'Destination selected'), yes(data.linked));
  const owner = data.owner === 'self' ? t('Bạn', 'You') : data.owner === 'other' ? t('Quản trị khác', 'Another admin') :
    data.owner === 'none' ? t('Chưa giao', 'Unassigned') : unknown();
  line(parent, t('Phụ trách lịch', 'Schedule owner'), owner);
  if (!data.scanChanged && data.nextScan != null) line(parent, t('Quét tiếp theo (giờ thiết bị)', 'Next scan (device time)'), when(data.nextScan));
  if (data.allDayQuiet) parent.append(el('p', t('Hai mốc bằng nhau. Lịch cũ im lặng cả ngày.', 'Equal times silence the entire day.'), 'warn'));
}

const stateNames = {
  unconfigured: ['Chưa thiết lập', 'Not configured'], restricted: ['Bị hạn chế', 'Restricted'],
  never: ['Chưa quét', 'Not scanned'], empty: ['Đã quét, 0 mục', 'Scanned, 0 items'],
  error: ['Lỗi nguồn', 'Source error'], stale: ['Dữ liệu cũ', 'Stale data'],
  ready: ['Có dữ liệu dùng được', 'Usable data'], quota: ['Hết hạn mức', 'Quota reached'],
  invalid: ['Sai định dạng', 'Invalid data']
};
const sourceState = key => Object.hasOwn(stateNames, key) ? t(...stateNames[key]) : unknown();

function sourceCards(panel, data, inspect) {
  panel.append(el('p', t('Chỉ đọc bản lưu. Bài trên mạng xã hội chỉ xem riêng, không dùng cho bản tin hay AI.',
    'Saved status only. Social posts stay private and are excluded from bulletins and AI.')));
  const grid = el('div', undefined, 'grid');
  for (const source of data.sources ?? []) {
    const card = el('article');
    card.append(el('h3', label(source.key)), el('strong', sourceState(source.state)));
    line(card, t('Đã chọn', 'Selected'), yes(source.selected));
    line(card, t('Đã thiết lập', 'Configured'), yes(source.configured));
    line(card, t('Đủ điều kiện thử', 'Eligible for testing'), yes(source.allowed));
    line(card, t('Số mục', 'Items'), source.count);
    if (source.stale) card.append(el('p', t('Còn bản lưu cũ.', 'An older copy is available.')));
    if (source.checked != null) line(card, t('Đã kiểm', 'Checked'), when(source.checked));
    if (source.retry != null) line(card, t('Thử lại sau', 'Retry after'), when(source.retry));
    if (source.useDefaults) card.append(el('p', t('Dùng thông số kỹ thuật chung.', 'Uses shared technical defaults.')));
    if (source.useApprovedQueries) card.append(el('p', t('Kế thừa truy vấn đã duyệt khi xem tay.', 'Uses approved queries for manual viewing.')));
    if (source.inspectable) {
      const button = el('button', t('Kiểm mô phỏng ', 'Simulate check for ') + label(source.key));
      button.type = 'button';
      button.dataset.inspect = source.key;
      const result = el('p');
      result.setAttribute('role', 'status');
      button.onclick = () => inspect(source.key, response => {
        result.textContent = [t('Mô phỏng', 'Simulation'), sourceState(response.state), response.count ?? unknown(),
          response.retry == null ? '' : t('Thử lại sau ', 'Retry after ') + when(response.retry)].filter(v => v !== '').join(' · ');
      });
      card.append(el('p', t('Dùng cài đặt đã lưu của nhóm này. Chỉ kiểm nguồn này bằng dữ liệu thử, không dùng hạn mức thật hoặc lưu bài.',
        'Uses saved settings for this group. Checks this source with fixtures, without real quota or post storage.')), button, result);
    }
    grid.append(card);
  }
  panel.append(grid);
}

export function status(section, data, root, inspect) {
  const panel = el('section');
  if (section === 'overview') {
    line(panel, t('Cục bộ', 'Local'), label(data.mode));
    line(panel, t('Đã chọn đích', 'Destination selected'), yes(data.linked));
    for (const name of ['Telegram', t('Dữ liệu nguồn thật', 'Live source data'), t('Bản tin thật', 'Live bulletin')])
      line(panel, name, unknown());
    panel.append(el('h3', t('Đang chờ theo lịch', 'Pending scheduled delivery')));
    parts(panel, data);
  }
  if (section === 'profile') panel.append(el('p', t('Yêu cầu một lần ưu tiên hơn chiến dịch, sau đó đến nhóm và mặc định.',
    'One-off settings take precedence over campaigns, then group settings and defaults.')));
  if (section === 'delivery') {
    for (const row of data.deliveries) {
      panel.append(el('h3', label(row.state) + ' · ' + label(row.mode)));
      parts(panel, row);
    }
    if (!data.deliveries.length) panel.append(el('p', t('Chưa có phần tin ở đích này.', 'No messages for this destination.')));
    panel.append(el('p', t('Đối soát phần chưa rõ trên Telegram trước khi quyết định gửi lại.',
      'Reconcile unknown deliveries in Telegram before considering a retry.'), 'warn'));
  }
  if (section === 'audit') {
    panel.append(el('p', t('Quyền do người vận hành cấp riêng ngoài trang này.', 'Access is granted independently by an operator.')));
    for (const event of data.events)
      line(panel, when(event.at), [label(event.section), label(event.action), event.count].join(' · '));
    if (!data.events.length) panel.append(el('p', t('Chưa có thao tác.', 'No actions recorded.')));
  }
  if (section === 'schedule') {
    if (data.impact) impact(panel, data.impact);
    panel.append(el('p', t('Đổi chu kỳ quét không bật phát. Xác nhận đích, đặt mốc ngày, tuần hoặc một lần trên Telegram.',
      'Changing the scan interval does not enable delivery. Confirm the destination and configure daily, weekly or one-off times in Telegram.')),
      el('p', t('Kiểm đích, gửi thử, tạm dừng, tiếp tục và duyệt phát là các thao tác riêng trên Telegram. Duyệt ý tưởng chưa cho phép phát.',
      'Check the destination, test, pause, resume and approve delivery separately in Telegram. Idea review does not authorize delivery.')));
  }
  if (section === 'sources') sourceCards(panel, data, inspect);
  if (section === 'ai') {
    const ai = data.ai ?? {};
    line(panel, t('Kỳ UTC', 'UTC month'), ai.period);
    line(panel, t('Chế độ', 'Mode'), label(ai.mode));
    line(panel, t('Quyền dùng mạng', 'Network permission'), yes(ai.network));
    line(panel, t('Đủ điều kiện dùng RSS lưu còn mới', 'Eligible for fresh saved RSS'), yes(ai.allowed));
    line(panel, t('Quyền chi của tài khoản', 'Account spending authorized'), yes(ai.accountAllowed));
    line(panel, t('Số lượt đã ghi nhận', 'Recorded calls'), ai.calls);
    line(panel, t('Đã ghi nhận (micro USD, mô phỏng)', 'Recorded amount (micro USD, simulated)'), ai.spentMicros);
    if (ai.cacheOnly) panel.append(el('p', t('Không còn lượt mới. Chỉ dùng lại kết quả còn hạn và đủ quyền.',
      'No new calls available. Only authorized, unexpired cached results can be reused.')));
    if (!ai.allowed) panel.append(el('p', t('Đang tắt hoặc thiếu điều kiện dùng RSS trong môi trường thử. Dùng mẫu nội bộ.',
      'AI is off or saved RSS is ineligible in this test. Use local templates.')));
    panel.append(el('p', t('Xem cấu hình không giữ tiền hay tạo lượt gọi. Giá, trần tài khoản và quyền mô hình do hạ tầng quản lý.',
      'Viewing settings does not reserve funds or start calls. Infrastructure controls pricing, account caps and model permissions.')));
  }
  if (panel.childElementCount) root.append(panel);
}
