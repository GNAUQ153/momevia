import { editSetting, outcome } from './editor.js';
import { channelLabel, connectionIssue, connectionTitle, el, fieldCard, format, label, t, title, when } from './fields.js';
import { impact } from './status.js';

const headings = [null, ['Kết nối Telegram', 'Telegram connection'], ['Nhóm và quyền', 'Group and access'],
  ['Nguồn', 'Sources'], ['Nội dung', 'Content'], ['Lịch', 'Schedule'], ['Kiểm tra và hoàn tất', 'Review and finish']];
const goals = {
  all: { name: ['Thiết lập từng phần', 'Review all settings'], steps: [1, 2, 3, 4, 5, 6] },
  telegram: { name: ['Chỉ trả lời Telegram', 'Telegram replies only'], steps: [1, 2, 6] },
  content: { name: ['Chỉ soạn nội dung', 'Writing only'], steps: [1, 2, 4, 6] },
};
const sections = ['connections', 'sources', 'profile', 'schedule', 'ai'];
const handoffSections = ['sources', 'profile', 'schedule'];
const needed = { 1: ['overview', 'connections'], 2: ['overview'], 3: ['sources', 'connections'],
  4: ['profile'], 5: ['schedule'], 6: [] };
const prominentProfile = ['audience', 'tone', 'goal', 'channels'];
const receiptKey = 'momevia-marketing-operation';
const limit = 12;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const probeStates = {
  ready: ['Kết nối thành công', 'Connection successful'], empty: ['Kết nối thành công, 0 mục', 'Connection successful, 0 items'],
  restricted: ['Nguồn hiện bị hạn chế', 'Source access is restricted'], quota: ['Đã đến hạn mức', 'Quota reached'],
  error: ['Lượt thử gặp lỗi', 'The connection check failed'], stale: ['Cấu hình đã thay đổi', 'Configuration changed'],
};
const examples = {
  threads: ['Ai còn giữ ảnh lớp năm ấy? Hẹn nhau một buổi để kể tiếp những chuyện còn dang dở nhé.',
    'Who still has our old class photo? Let’s get together and finish telling those stories.'],
  facebook: ['Họp lớp lần này, mỗi người mang theo một kỷ niệm. Mở thiệp để xem giờ gặp và xác nhận tham dự nhé.',
    'Bring one memory to this year’s reunion. Open the invitation for details and to RSVP.'],
  instagram: ['Một tấm thiệp, một cuộc hẹn, cả lớp mình. Bạn còn nhớ khoảnh khắc nào nhất?',
    'One invitation, one reunion, the whole class. What moment do you remember best?'],
  carousel: ['Một cuộc hẹn với lớp mình. Vuốt để xem lời mời, giờ gặp và cách xác nhận.',
    'A reunion with the whole class. Swipe for the invitation, the time and how to RSVP.'],
  reels: ['Lớp mình có hẹn! Mở thiệp để xem ngày gặp và rủ thêm bạn cũ nhé.',
    'It’s reunion time! Open the invitation for the date and invite an old classmate.'],
  tiktok: ['Từ tấm ảnh cũ đến một cuộc hẹn mới. Gửi lời mời này cho người bạn muốn gặp lại.',
    'From one old photo to a new reunion. Share this invitation with someone you want to see again.'],
};

function button(id, text, click, style) {
  const node = el('button', text, style);
  if (id) node.id = id;
  node.type = 'button';
  node.onclick = click;
  return node;
}

function choice(text, checked, change) {
  const wrap = el('label', text, 'choice');
  const input = el('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.onchange = () => change(input.checked);
  wrap.append(input);
  return { wrap, input };
}

function readReceipts() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(receiptKey) ?? '[]');
    return Array.isArray(stored) ? stored.filter(row => row && sections.includes(row.section) &&
      /^[\w-]{1,128}$/.test(row.group) && /^[a-f0-9-]{36}$/.test(row.operation)) : [];
  } catch { return []; }
}

function recordReceipt(group, next) {
  try {
    const rows = readReceipts().filter(row => row.group !== group);
    if (next) rows.unshift({ group, section: next.section, operation: next.operation });
    if (rows.length) sessionStorage.setItem(receiptKey, JSON.stringify(rows.slice(0, limit)));
    else sessionStorage.removeItem(receiptKey);
  } catch { /* Result lookup still works in memory when storage is unavailable. */ }
}

const destination = state => state === 'topic' ? t('Chủ đề đã xác nhận', 'Confirmed topic') :
  state === 'general' ? t('Kênh chung đã xác nhận', 'Confirmed general chat') : t('Chưa xác nhận đích', 'Destination unconfirmed');

function guidance(box, heading, text, followup) {
  const note = el('aside', undefined, 'wizard-guidance');
  note.append(el('strong', heading), el('p', text));
  if (followup) note.append(el('p', followup));
  box.append(note);
}

export function guidedSetup({ group, initial, execute, view, abandon }) {
  const access = new Set(group.permissions);
  const snapshots = new Map(initial ? [['overview', initial]] : []);
  const pendingEdits = new Map();
  const excluded = new Set();
  const skipped = new Set();
  const moreOpen = new Set();
  const ignoredDrafts = new Set();
  const wizard = el('div', undefined, 'wizard');
  wizard.id = 'wizard';
  let step = 1, goal = 'all', busy = false, disposed = false, batch;
  let proof, confirmed, review, result, refreshFailed;
  let probeTarget, probeField, probePrevious, showExamples = false;
  let ticketNotice;
  let receipt = readReceipts().find(row => row.group === group.id);

  const can = section => section === 'overview' || (section === 'connections' ? access.has('content') &&
    ['sources', 'schedule', 'ai'].some(scope => access.has(scope)) : access.has(section));
  const fields = section => snapshots.get(section)?.fields ?? [];
  const fieldId = (section, key) => section + ':' + key;

  function invalidate() {
    proof = confirmed = review = undefined;
  }

  function set(section, field, value, explicit = false) {
    const id = fieldId(section, field.key);
    const previous = pendingEdits.get(id);
    if (same(field.value, value) && !explicit) {
      pendingEdits.delete(id);
      excluded.delete(id);
    } else {
      const { key, rev: base, draftRev } = field;
      pendingEdits.set(id, { id, section, field: previous?.field ?? field,
        change: { key, value, base: previous?.change.base ?? base, draftRev: previous?.change.draftRev ?? draftRev } });
      excluded.delete(id);
    }
    invalidate();
  }

  function withFields(section, parent, orderedFields) {
    for (const field of orderedFields) {
      const card = fieldCard(field);
      if (section === 'connections' && !['telegramMode', 'trendSummary'].includes(field.key)) {
        const issue = connectionIssue(field);
        if (issue) card.append(el('p', issue + ' ' + (['savedEmpty', 'queryMismatch', 'unselected'].includes(field.issue) ?
          t('Kiểm tra lựa chọn nguồn và bộ lọc của nhóm.', 'Review which sources and filters your group uses.') :
          t('Nhờ người vận hành kiểm tra, sau đó chọn Làm mới.', 'Ask the operator to check the setup, then choose Refresh.')), 'wizard-condition'));
        if (field.testCalls > 0 && field.key !== 'aiMode') {
          const test = button('probe-' + field.key, t('Thử kết nối đang lưu', 'Test saved connection'), () => {
            probeTarget = field.key;
            probeField = field;
            render({ control: '#wizard-probe-confirm' });
          });
          test.disabled = busy || Boolean(receipt);
          card.append(test);
        }
      }
      if (field.editable && field.key !== 'aiModel') {
        const id = fieldId(section, field.key);
        const editor = el('fieldset', undefined, 'wizard-editor');
        const pending = el('small', undefined, 'wizard-edited');
        const showPending = () => {
          const entry = pendingEdits.get(id);
          pending.textContent = entry ? t('Đang sửa · ', 'Your change · ') + format(field.key, entry.change.value) : '';
        };
        const update = (value, explicit) => { set(section, field, value, explicit); showPending(); };
        const current = pendingEdits.has(id) ? pendingEdits.get(id).change.value : field.value;
        editor.append(el('legend', title(field.key)));
        if (field.confirmation) editor.append(el('small', t('Cần xác nhận riêng để áp dụng.', 'Requires separate confirmation.')));
        editSetting(editor, section, field, current, update, snapshots.get(section));
        if (!field.rev && ['keywords', 'hashtags'].includes(field.key)) {
          editor.append(button(null, t('Tắt kế thừa bằng danh sách trống', 'Disable inheritance with an empty list'), () => {
            update([], true);
            render({ control: '#' + field.key });
          }));
        }
        if (field.draftValid && Object.hasOwn(field, 'draft')) {
          const use = button(null, field.draftBase === field.rev ? t('Dùng nháp', 'Use draft') :
            t('Xem nháp trên bản nhóm hiện tại', 'Review draft against current settings'), () => {
              update(field.draft, !field.rev && ['keywords', 'hashtags'].includes(field.key));
              render({ control: '#' + field.key });
            });
          use.dataset.use = field.key;
          editor.append(use);
        }
        editor.append(pending);
        showPending();
        editor.disabled = busy || Boolean(receipt);
        card.append(editor);
      }
      parent.append(card);
    }
  }

  function more(box, name, heading) {
    const details = el('details', undefined, 'wizard-more');
    details.dataset.more = name;
    details.open = moreOpen.has(name);
    details.ontoggle = () => { if (details.isConnected) {
      if (details.open) moreOpen.add(name); else moreOpen.delete(name);
    } };
    const content = el('div', undefined, 'wizard-fields');
    details.append(el('summary', heading), content);
    box.append(details);
    return content;
  }

  function telegram(box) {
    const chooser = el('div', undefined, 'wizard-goals');
    chooser.setAttribute('role', 'group');
    chooser.setAttribute('aria-label', t('Mục tiêu thiết lập', 'Setup goal'));
    for (const [key, entry] of Object.entries(goals)) {
      const item = button(null, t(...entry.name), () => { goal = key; render({ control: `[data-goal="${key}"]` }); });
      item.dataset.goal = key;
      item.setAttribute('aria-pressed', String(key === goal));
      item.disabled = busy;
      chooser.append(item);
    }
    box.append(chooser);
    const data = snapshots.get('overview');
    const scope = data?.telegram;
    const connection = fields('connections').filter(field => field.key === 'telegramMode');
    const mode = connection[0]?.effective ?? data?.mode;
    const proofOfReceipt = scope?.receive === 'previewed' ? t('Đã nhận lệnh và lưu bản xem trước', 'Command received and preview recorded') :
      scope?.receive === 'received' ? t('Đã nhận lệnh', 'Command received') : t('Chưa thấy lệnh mới', 'No command observed');
    const summary = el('div', undefined, 'wizard-summary');
    const identity = scope?.username ? '@' + scope.username : t('Chưa xác minh tên bot', 'Bot username unverified');
    summary.append(el('strong', identity), el('p', proofOfReceipt),
      el('p', mode ? format('telegramMode', mode) : t('Chưa kiểm tra chế độ gửi', 'Reply mode unchecked')));
    if (scope?.receivedAt) summary.append(el('small', t('Nhận lệnh · ', 'Received · ') + when(scope.receivedAt)));
    if (scope?.lastCheckAt) summary.append(el('small', t('Kiểm gần nhất · ', 'Last check · ') + when(scope.lastCheckAt)));
    if (scope?.delivery === 'sent') summary.append(el('small', t('Telegram đã xác nhận tiếp nhận tin. Kiểm tra cuộc trò chuyện để xác nhận đã nhận.',
      'Telegram acknowledged the message. Check the conversation to confirm receipt.')));
    if (scope?.delivery === 'unknown') summary.append(el('small', t('Chưa rõ kết quả gửi. Đối soát trong cuộc trò chuyện.',
      'Delivery is unverified. Reconcile in the conversation.')));
    box.append(summary);
    if (goal === 'content') return;
    if (!connection.length && !busy) guidance(box, t('Chỉ xem thiết lập Telegram', 'Telegram settings are read only'),
      t('Tài khoản này chưa được phép thay đổi chế độ gửi của nhóm.', 'This account cannot change the group’s reply mode.'),
      t('Nhờ người vận hành kiểm tra quyền nội dung và lịch của tài khoản rồi làm mới.',
        'Ask the operator to verify your content and schedule access, then refresh.'));
    if (connection[0]?.reason === 'locked' || connection[0]?.reason === 'missing') guidance(box,
      t('Cần người vận hành kiểm tra kết nối', 'The operator needs to check the connection'),
      t('Bot chưa đủ điều kiện gửi đến đích đã chọn. Bạn có thể tiếp tục thiết lập.',
        'The bot cannot send to the selected destination yet. You can continue setup.'),
      t('Kiểm tra đúng bot, nhóm, chủ đề và quyền gửi rồi làm mới.', 'Verify the bot, group, topic and delivery access, then refresh.'));
    if (scope?.receive === 'none') guidance(box, t('Kiểm tra bot nhận lệnh', 'Check that the bot receives commands'),
      t('Quản trị Telegram gửi /start tại nhóm và chủ đề đã liên kết, sau đó chọn Làm mới tại đây.',
        'A Telegram admin can send /start in the linked group and topic, then choose Refresh here.'));
    withFields('connections', box, connection);
  }

  function groupScope(box) {
    const scope = snapshots.get('overview')?.telegram;
    const summary = el('div', undefined, 'wizard-summary');
    summary.append(el('strong', group.label), el('p', destination(scope?.destination)));
    const grants = el('ul', undefined, 'wizard-grants');
    for (const permission of group.permissions) grants.append(el('li', label(permission)));
    summary.append(grants);
    box.append(summary);
    if (!scope || scope.destination === 'unconfirmed') guidance(box, t('Quản trị Telegram xác nhận đích', 'A Telegram admin confirms the destination'),
      t('Dùng /settings target here tại cuộc trò chuyện muốn nhận tin. Người vận hành đối chiếu liên kết, sau đó làm mới tại đây.',
        'Run /settings target here in the conversation that should receive messages. Ask the operator to verify the link, then refresh here.'));
    else box.append(el('p', t('Các thay đổi trong lượt này dùng quyền ở trên cho nhóm đang chọn.',
      'Changes in this session use the permissions above for the selected group.')));
  }

  function sourceSetup(box) {
    const connection = fields('connections');
    const basics = connection.filter(field => ['sources', 'rssMode'].includes(field.key));
    const social = connection.filter(field => /Mode\d*$/.test(field.key) && !['aiMode', 'telegramMode', 'rssMode'].includes(field.key));
    const settings = fields('sources').filter(field => field.key !== 'sources' || !basics.some(row => row.key === 'sources'));
    const core = ['sources', 'holidays', 'region'];
    if (!basics.length && !settings.length) {
      noAccess(box, 'sources');
      return;
    }
    box.append(el('p', t('Có thể bắt đầu bằng ghi chú hoặc lịch dịp. Chọn nguồn sử dụng và quyền đọc riêng cho từng kết nối.',
      'Start with notes or occasions. Choose which sources to use, then set access for each connection.')));
    box.append(el('p', t('Trang đọc trạng thái đã lưu. Chỉ lượt thử bạn xác nhận mới gọi nguồn.',
      'This page reads saved status. A source is contacted only when you confirm a test.')));
    if (probeTarget && probeField) {
      const confirmation = el('aside', undefined, 'wizard-guidance');
      const count = probeField.testCalls;
      const description = probeTarget === 'instagramMode' ? t('Tra hashtag rồi đọc kết quả.', 'Look up the hashtag, then read its results.') :
        probeTarget === 'rssMode' ? t('Đọc RSS đúng vùng đang lưu, có thể có một lần chuyển hướng.',
          'Read the saved RSS region, with one possible redirect.') : t('Chỉ đọc một kết nối đã chọn.', 'Read one selected connection.');
      confirmation.append(el('strong', connectionTitle(probeField)), el('p', description),
        el('p', t('Có thể dùng tối đa ', 'This may use up to ') + count +
          t(' lượt đọc của nguồn. Lượt thử giữ nguyên lịch và bản tin.', ' source reads. Schedules and bulletins stay unchanged.')));
      const actions = el('div', undefined, 'wizard-action-row');
      const check = button('wizard-probe-confirm', t('Xác nhận thử kết nối', 'Confirm connection test'), () => void runProbe(), 'primary');
      check.disabled = busy || Boolean(receipt);
      actions.append(check, button(null, t('Hủy lượt thử', 'Cancel test'), () => {
        probeTarget = probeField = undefined;
        render();
      }));
      confirmation.append(actions);
      box.append(confirmation);
    }
    withFields('connections', box, basics);
    withFields('sources', box, settings.filter(field => core.includes(field.key)));
    const present = social.filter(field => field.reason !== 'missing');
    const missing = social.filter(field => field.reason === 'missing');
    if (present.length) withFields('connections', more(box, 'providers', t('Quyền đọc nguồn đã kết nối', 'Connected source permissions')), present);
    if (missing.length) {
      const details = more(box, 'missing', t('Nguồn chưa kết nối', 'Unconnected sources'));
      guidance(details, t('Cần thông tin kết nối', 'Connection details needed'),
        t('Nhờ người vận hành kiểm tra hồ sơ nguồn của nhóm, sau đó chọn Làm mới.',
          'Ask the operator to check this group’s source configuration, then choose Refresh.'));
      withFields('connections', details, missing);
    }
    const extra = settings.filter(field => !core.includes(field.key));
    if (extra.length) withFields('sources', more(box, 'sources', t('Bộ lọc và nguồn nâng cao', 'Filters and advanced sources')), extra);
    handoffCard(box, 'sources');
    const sourceLabels = snapshots.get('sources')?.sources;
    if (sourceLabels?.length) {
      const summary = more(box, 'source-status', t('Kết quả đọc đã lưu', 'Saved source status'));
      const states = { unconfigured: ['Chưa thiết lập', 'Not configured'], restricted: ['Bị hạn chế', 'Restricted'],
        never: ['Chưa có lượt đọc', 'No reads recorded'], empty: ['Đã đọc, 0 mục', 'Read completed, 0 items'],
        error: ['Nguồn gặp lỗi', 'Source error'], stale: ['Dữ liệu cũ', 'Stale data'],
        ready: ['Có dữ liệu dùng được', 'Usable data'], quota: ['Đã đến hạn mức', 'Quota reached'] };
      for (const source of sourceLabels) {
        const card = el('article');
        card.append(el('h3', label(source.key)));
        if (Object.hasOwn(states, source.state)) card.append(el('p', t(...states[source.state])));
        if (Number.isFinite(source.checked)) card.append(el('small', when(source.checked)));
        if (Number.isFinite(source.retry)) card.append(el('small', t('Thử sau · ', 'Retry after · ') + when(source.retry)));
        summary.append(card);
      }
    }
  }

  function noAccess(box, section) {
    if (busy) return;
    guidance(box, t('Mục này chưa có quyền cấu hình', 'Configuration access is unavailable'),
      t('Kiểm tra quyền ', 'Check access to ') + label(section) + t(' với người vận hành nhóm.', ' with the group operator.'),
      t('Bạn có thể bỏ qua mục này và tiếp tục.', 'You can skip this step and continue.'));
  }

  function contentSetup(box) {
    const profile = fields('profile');
    if (!profile.length) noAccess(box, 'profile');
    else {
      box.append(el('p', t('Giữ kênh đang dùng hoặc chọn kênh cho nháp mới. Danh sách trống dùng nháp chung.',
        'Keep the current channels or choose channels for new drafts. An empty list uses a general draft.')));
      withFields('profile', box, prominentProfile.map(key => profile.find(field => field.key === key)).filter(Boolean));
      const additional = profile.filter(field => !prominentProfile.includes(field.key));
      if (additional.length) withFields('profile', more(box, 'profile', t('Xem thêm trường hồ sơ', 'More profile settings')), additional);
    }
    if (access.has('content')) composeSample(box);
    const ai = fields('connections').filter(field => field.key === 'aiMode');
    if (ai.length) {
      const detail = more(box, 'ai', t('Trạng thái và hạn mức AI', 'AI status and limits'));
      guidance(detail, t('AI là tùy chọn', 'AI is optional'),
        t('Bạn có thể soạn theo mẫu khi AI đang tắt. Người vận hành quản lý mô hình, biểu giá và trần tài khoản.',
          'You can draft from templates with AI off. The operator manages the model, pricing and account limits.'));
      withFields('connections', detail, ai);
    }
    handoffCard(box, 'profile');
  }

  function composeSample(box) {
    const tools = el('section', undefined, 'wizard-sample');
    tools.append(el('h3', t('Thử soạn nội dung', 'Try writing content')),
      el('p', t('Xem ví dụ biên tập có sẵn cho thiệp mời họp lớp. Chưa tạo nháp trên trang và chưa dùng dữ liệu xu hướng.',
        'See prepared editorial examples for a reunion invitation. This page creates no drafts and uses no trend data.')));
    const toggle = button('wizard-show-examples', showExamples ? t('Ẩn ví dụ', 'Hide examples') : t('Xem ví dụ', 'View examples'), () => {
      showExamples = !showExamples;
      render({ control: '#wizard-show-examples' });
    });
    toggle.setAttribute('aria-expanded', String(showExamples));
    tools.append(toggle);
    if (showExamples) {
      tools.append(el('small', t('Yêu cầu mẫu · 15 giây · 2 người · Không lộ mặt · 0 đồng',
        'Example brief · 15 seconds · 2 people · No faces · 0 VND')));
      const cards = el('div', undefined, 'wizard-fields');
      for (const [channel, sample] of Object.entries(examples)) {
        const card = el('article');
        card.dataset.example = channel;
        card.append(el('h4', channelLabel(channel)), el('p', t(...sample)));
        if (['reels', 'tiktok'].includes(channel)) card.append(el('small',
          t('Gợi ý quay riêng · 5 giây lia ảnh lớp, 5 giây mở thiệp, 5 giây hiện ngày hẹn. Chỉ quay bàn tay.',
            'Filming notes · 5 seconds on the class photo, 5 on opening the invitation, 5 on the date. Film hands only.')));
        cards.append(card);
      }
      tools.append(cards);
    }
    const path = more(tools, 'compose', t('Tạo và mở lại nháp trên Telegram', 'Create and reopen drafts in Telegram'));
    path.append(el('p', t('Mở nhóm và chủ đề đã liên kết bằng tài khoản có vai trò Telegram của nhóm. Gửi lệnh sau, xem lại yêu cầu rồi xác nhận tạo nháp.',
      'Open the linked topic with a Telegram account that has a role in the group. Send the command, review the brief and confirm draft creation.')),
    el('code', '/content Thiệp mời họp lớp | cả 4 kênh | 15 giây, 2 người, không lộ mặt, 0 đồng', 'value'),
    el('p', t('Nếu đã có nháp, dùng /ideas mine để mở lại. Nếu thiếu bản ở một kênh, chọn Thử lại kênh còn thiếu giữ phần đã viết.',
      'If you have drafts, run /ideas mine to reopen them. Retry the missing channel to preserve work already written.')));
    box.append(tools);
  }

  function scheduleSetup(box) {
    const schedule = snapshots.get('schedule');
    if (!schedule) return noAccess(box, 'schedule');
    if (schedule.impact) {
      const status = el('div', undefined, 'wizard-summary');
      const modes = el('div', undefined, 'wizard-schedule-modes');
      const { scan, active } = schedule.impact;
      for (const [name, enabled] of [[t('Chỉ khi yêu cầu', 'On demand'), !scan && !active],
        [t('Quét nền', 'Background scans'), scan], [t('Phát theo lịch', 'Scheduled delivery'), active]]) {
        modes.append(el('span', name + (enabled ? t(' · Đang dùng', ' · Active') : ''), enabled ? 'current' : undefined));
      }
      status.append(modes);
      impact(status, schedule.impact);
      box.append(status);
    }
    guidance(box, t('Quét nền và phát theo lịch độc lập', 'Background scanning and delivery are independent'),
      t('Cài theo nhu cầu rồi lưu nháp. Quản trị Telegram xác nhận yêu cầu ở đúng cuộc trò chuyện. Duyệt nội dung là thao tác riêng.',
        'Configure the schedule and save a draft. A Telegram admin confirms the request in the correct conversation. Content approval is separate.'),
      t('Nếu chưa chọn đích, quản trị dùng /settings target here tại cuộc trò chuyện muốn nhận tin.',
        'If the destination is unconfirmed, a Telegram admin can run /settings target here in the intended conversation.'));
    const main = ['scanEnabled', 'scanMinutes', 'sendEnabled', 'approval'];
    const timing = ['dailyRule', 'weeklyRule', 'onceRule'];
    withFields('schedule', box, main.map(key => fields('schedule').find(field => field.key === key)).filter(Boolean));
    const dates = fields('schedule').filter(field => timing.includes(field.key));
    if (dates.length) withFields('schedule', more(box, 'schedule-rules', t('Ngày và giờ phát', 'Delivery days and times')), dates);
    const other = fields('schedule').filter(field => !main.includes(field.key) && !timing.includes(field.key));
    if (other.length) withFields('schedule', more(box, 'schedule', t('Điều kiện lịch', 'Schedule conditions')), other);
    handoffCard(box, 'schedule');
  }

  function availableBatches() {
    return sections.filter(section => [...pendingEdits.values()].some(entry => entry.section === section));
  }

  function selected() {
    return [...pendingEdits.values()].filter(entry => entry.section === batch && !excluded.has(entry.id));
  }

  function reviewSetup(box) {
    const batches = availableBatches();
    if (!batches.includes(batch)) batch = batches[0];
    const selectedEntries = selected();
    const count = selectedEntries.length;
    const blocked = busy || Boolean(receipt) || refreshFailed === batch || count > limit || !count;
    const sensitive = selectedEntries.some(entry => entry.field.confirmation);
    if (batches.length > 1) {
      const wrap = el('label', t('Lô cần xử lý', 'Batch to review'));
      const picker = el('select');
      picker.id = 'wizard-batch';
      for (const section of batches) picker.add(new Option(label(section), section, false, section === batch));
      picker.disabled = busy;
      picker.onchange = () => { batch = picker.value; invalidate(); render({ control: '#wizard-batch' }); };
      wrap.append(picker);
      box.append(wrap);
    }
    if (batch) box.append(el('p', t('Đã chọn ', 'Selected ') + count + ' / ' + limit, count > limit ? 'warn' : 'wizard-count'));
    if (count > limit) box.append(el('p', t('Bỏ chọn bớt mục. Mỗi lần chỉ áp dụng hoặc lưu nháp tối đa 12 thay đổi.',
      'Clear some selections. Apply or save up to 12 changes at a time.'), 'warn'));
    if (!batches.length && !result) box.append(el('p', t('Chưa chọn thay đổi để lưu.', 'No changes selected to save.')));
    const list = el('div', undefined, 'wizard-changes');
    for (const entry of pendingEdits.values()) {
      const { field, section, change, id } = entry;
      const row = el('article');
      const checked = !excluded.has(id);
      const select = choice(connectionTitle(field), checked, checked => {
        if (checked) excluded.delete(id); else excluded.add(id);
        invalidate();
        render({ control: `[data-choice="${id}"]` });
      });
      select.input.dataset.choice = id;
      select.input.disabled = busy || Boolean(receipt);
      const state = !checked ? t('Chưa chọn', 'Excluded') : field.confirmation ?
        t('Nháp cần xác nhận riêng', 'Draft requires separate confirmation') : section !== batch ?
          t('Chờ chọn lô', 'Waiting for batch selection') : t('Áp dụng sau khi xem trước', 'Apply after preview');
      row.append(select.wrap, el('small', label(section) + ' · ' + state),
        el('p', format(field.key, field.value) + ' → ' + format(field.key, change.value), 'value'));
      const issue = review?.items?.find(item => item.key === field.key && section === batch);
      if (issue && !['preview', 'unchanged'].includes(issue.status)) row.append(el('p', outcome(issue), 'warn'));
      list.append(row);
    }
    if (list.childElementCount) box.append(list);
    if (skipped.size) box.append(el('p', t('Đã bỏ qua · ', 'Skipped · ') + [...skipped].map(number => t(...headings[number])).join(' · ')));
    if (review?.impact && batch === 'schedule') {
      const affected = el('div', undefined, 'wizard-summary');
      impact(affected, review.impact);
      box.append(affected);
    }
    const actions = el('div', undefined, 'wizard-action-row');
    const preview = button('wizard-preview', t('Xem thay đổi', 'Preview changes'), () => void submit('preview'));
    const apply = button('wizard-apply', t('Áp dụng mục đã chọn', 'Apply selected'), () => void submit('apply'), 'primary');
    preview.disabled = blocked;
    apply.disabled = blocked || sensitive || !proof || !confirmed;
    actions.append(preview);
    if (batch && batch !== 'connections') {
      const draft = button('wizard-draft', t('Lưu nháp để làm tiếp', 'Save draft to continue later'), () => void submit('draft'));
      draft.disabled = blocked;
      actions.append(draft);
    }
    if (proof && !sensitive) {
      if (selectedEntries.some(entry => entry.change.key === 'telegramMode' && entry.change.value === 'authorized'))
        guidance(box, t('Cho phép gửi tới đích đã xác nhận', 'Allow replies to the confirmed destination'),
          t('Bot có thể gửi tin thật cho lệnh mới. Lịch phát giữ nguyên.',
            'New commands may receive real Telegram replies. Existing schedules stay as configured.'));
      const check = choice(t('Tôi đã xem lại thay đổi và xác nhận áp dụng cho nhóm này.',
        'I reviewed the changes and confirm applying them to this group.'), Boolean(confirmed), value => {
        confirmed = value;
        apply.disabled = blocked || !confirmed;
      });
      check.input.id = 'wizard-confirm';
      check.input.disabled = busy;
      box.append(check.wrap);
    } else if (sensitive) box.append(el('p', t('Các mục cần xác nhận riêng có thể lưu nháp.', 'Save a draft for items requiring separate confirmation.')));
    actions.append(apply);
    box.append(actions);
    for (const section of handoffSections) handoffCard(box, section);
  }

  function selectedDrafts(section) {
    return fields(section).filter(field => field.editable && field.draftValid && field.draftRev &&
      field.draftBase === field.rev && !ignoredDrafts.has(fieldId(section, field.key)));
  }

  function canConfirmInTelegram() {
    const telegramMode = fields('connections').find(field => field.key === 'telegramMode');
    return (telegramMode?.effective ?? snapshots.get('overview')?.mode) === 'authorized';
  }

  function handoffCard(box, section) {
    const snapshot = snapshots.get(section);
    if (!snapshot || !access.has('content') || !can(section)) return;
    const allDrafts = fields(section).filter(field => field.editable && field.draftRev && Object.hasOwn(field, 'draft'));
    const ticket = snapshot.ticket;
    if (!allDrafts.length && !ticket && ticketNotice?.section !== section) return;
    const panel = el('section', undefined, 'wizard-handoff');
    panel.dataset.handoff = section;
    panel.append(el('h3', t('Xác nhận nháp · ', 'Draft confirmation · ') + label(section)));
    const actions = el('div', undefined, 'wizard-action-row');
    const check = button('wizard-handoff-check-' + section, t('Kiểm tra trạng thái', 'Check status'), () => void handleTicket('read', section));
    check.disabled = busy || Boolean(receipt);
    if (ticket) {
      const approved = ticket.state === 'confirmed';
      panel.append(el('p', approved ? t('Đã xác nhận trên Telegram. Xem lại rồi áp dụng trên web.',
        'Confirmed in Telegram. Review the changes and apply on the web.') :
        t('Chờ quản trị xác nhận trong đúng nhóm và chủ đề Telegram.', 'Waiting for the admin in the correct Telegram group and topic.')),
      el('small', t('Hết hạn · ', 'Expires · ') + when(ticket.expires)));
      const matches = ticket.keys.map(key => allDrafts.find(field => field.key === key && field.draftValid && field.draftBase === field.rev));
      for (const field of matches.filter(Boolean)) panel.append(el('p', title(field.key) + ' · ' +
        format(field.key, field.value) + ' → ' + format(field.key, field.draft), 'value'));
      const copyStatus = el('p');
      copyStatus.setAttribute('role', 'status');
      const copy = (kind, description) => button(null, description, async () => {
        const command = '/' + kind + ' ' + ticket.operation;
        try {
          await navigator.clipboard.writeText(command);
          copyStatus.textContent = t('Đã sao chép. Dán vào đúng cuộc trò chuyện Telegram.', 'Copied. Paste in the correct Telegram conversation.');
        } catch {
          const label = el('label', t('Sao chép lệnh sau', 'Copy this command'));
          const value = el('input');
          value.type = 'text';
          value.readOnly = true;
          value.value = command;
          label.append(value);
          copyStatus.replaceChildren(label);
          value.select();
        }
      });
      if (!approved) {
        actions.append(copy('confirm', t('Sao chép lệnh xác nhận', 'Copy confirmation command')),
          copy('reject', t('Sao chép lệnh từ chối', 'Copy rejection command')));
      } else {
        const finalize = button('wizard-finalize-' + section, t('Áp dụng nháp đã xác nhận', 'Apply confirmed draft'),
          () => void handleTicket('finalize', section), 'primary');
        finalize.disabled = busy || Boolean(receipt) || !canConfirmInTelegram() || matches.some(field => !field);
        actions.append(finalize);
      }
      const cancel = button('wizard-handoff-cancel-' + section, t('Hủy yêu cầu, giữ nháp', 'Cancel request and keep draft'),
        () => void handleTicket('cancel', section));
      cancel.disabled = busy || Boolean(receipt);
      actions.append(check, cancel);
      panel.append(actions, copyStatus);
    } else {
      if (allDrafts.length) panel.append(el('p', t('Chọn đúng phần nháp cần chuyển cho quản trị Telegram. Lưu nháp giữ nguyên dữ liệu đang dùng.',
        'Choose the saved draft fields that require Telegram confirmation. Saving drafts preserves the effective settings.')));
      for (const field of allDrafts) {
        const id = fieldId(section, field.key);
        const valid = field.draftValid && field.draftBase === field.rev;
        const select = choice(title(field.key) + ' · ' + format(field.key, field.draft), valid && !ignoredDrafts.has(id), checked => {
          if (checked) ignoredDrafts.delete(id); else ignoredDrafts.add(id);
          render({ control: `[data-handoff-choice="${id}"]` });
        });
        select.input.dataset.handoffChoice = id;
        select.input.disabled = !valid || busy || Boolean(receipt);
        panel.append(select.wrap);
        if (!valid) panel.append(el('small', t('Xem lại và lưu nháp trên bản nhóm hiện tại trước khi chuyển.',
          'Review and resave this draft against the current group version before requesting confirmation.')));
      }
      if (allDrafts.length) {
        const count = selectedDrafts(section).length;
        if (count > limit) panel.append(el('p', t('Chọn tối đa 12 mục cho một yêu cầu.', 'Select up to 12 fields per request.'), 'warn'));
        if (!canConfirmInTelegram()) panel.append(el('p', t('Cho phép bot trả lời ở bước Kết nối Telegram trước khi chuyển yêu cầu.',
          'Allow bot replies in the Telegram connection step before requesting confirmation.')));
        const submit = button('wizard-handoff-' + section, t('Chuyển sang xác nhận', 'Request confirmation'),
          () => void handleTicket('handoff', section), 'primary');
        submit.disabled = busy || Boolean(receipt) || !canConfirmInTelegram() || !count || count > limit;
        actions.append(submit);
      }
      actions.append(check);
      panel.append(actions);
    }
    if (ticketNotice?.section === section) {
      const notice = el('p', t(...ticketNotice.message));
      notice.setAttribute('role', 'status');
      panel.append(notice);
    }
    box.append(panel);
  }

  async function handleTicket(action, section) {
    if (busy || disposed || receipt) return;
    const snapshot = snapshots.get(section);
    const ticket = snapshot?.ticket;
    const body = { action, section, group: group.id };
    const writing = action === 'finalize';
    if (action === 'handoff') {
      const chosen = selectedDrafts(section);
      if (ticket || !snapshot?.context || !canConfirmInTelegram() || !chosen.length || chosen.length > limit) return;
      Object.assign(body, { operation: crypto.randomUUID(), context: snapshot.context,
        changes: chosen.map(({ key, draft: value, rev: base, draftRev }) => ({ key, value, base, draftRev })) });
    } else if (writing || action === 'cancel') {
      if (!ticket || writing && (ticket.state !== 'confirmed' || !canConfirmInTelegram())) return;
      body.operation = ticket.operation;
      if (writing) body.context = snapshot.context;
    }
    ticketNotice = undefined;
    busy = true;
    if (writing) recordReceipt(group.id, { section, operation: body.operation });
    render();
    let reply;
    const success = await execute(body, value => { reply = value; });
    if (disposed) return;
    if (success === true) {
      if (action === 'read') {
        snapshots.set(section, reply);
        if (ticket && !reply.ticket) ticketNotice = { section, message: [
          'Yêu cầu đã kết thúc. Bạn có thể mở lại nháp đã lưu.', 'The request has ended. Your saved draft can be reopened.'] };
      } else if (writing) await finish(reply, section);
      else if (action === 'handoff') {
        snapshots.set(section, { ...snapshot, ticket: reply.ticket });
        await fetchSection(section);
      } else {
        await fetchSection(section);
        ticketNotice = { section, message: ['Đã hủy yêu cầu. Nháp vẫn được giữ.', 'Request cancelled. Your draft is still saved.'] };
      }
    } else if (writing) {
      if (success === 'refused') recordReceipt(group.id);
      else receipt = { section, operation: body.operation };
    } else if (action !== 'read') {
      await fetchSection(section);
      ticketNotice = { section, message: ['Kiểm tra trạng thái hiện tại của yêu cầu và nháp trước khi thử lại.',
        'Check the current request and saved draft before trying again.'] };
    }
    busy = false;
    render({ control: receipt ? '#wizard-result' : writing ? '#wizard-operation h3' : '#wizard-handoff-check-' + section });
  }

  async function fetchSection(section) {
    return await execute({ action: 'read', group: group.id, section }, value => snapshots.set(section, value));
  }

  async function openStep(number, force = false) {
    if (busy || disposed) return;
    if (number !== step || force) probeTarget = probeField = undefined;
    step = number;
    const required = needed[number].filter(section => can(section) && (force || !snapshots.has(section)));
    if (force && number === 6 && batch) required.push(batch);
    if (force) invalidate();
    busy = required.length > 0;
    render({ focus: true });
    for (const section of required) {
      if (disposed) return;
      if (await fetchSection(section) === true) {
        if (refreshFailed === section) refreshFailed = undefined;
      } else if (force) refreshFailed = section;
    }
    busy = false;
    render({ focus: true });
  }

  function next(skip = false) {
    const path = goals[goal].steps;
    if (skip) {
      skipped.add(step);
      for (const entry of pendingEdits.values()) if (needed[step].includes(entry.section) &&
          !(entry.section === 'connections' && entry.change.key === 'telegramMode')) excluded.add(entry.id);
      invalidate();
    } else skipped.delete(step);
    void openStep(path[path.indexOf(step) + 1]);
  }

  async function finish(reply, section, sent) {
    result = { ...reply, section };
    receipt = undefined;
    recordReceipt(group.id);
    for (const item of reply.items ?? []) {
      if (['applied', 'draft', 'unchanged'].includes(item.status)) {
        const id = fieldId(section, item.key);
        pendingEdits.delete(id);
        excluded.delete(id);
      }
    }
    if (section === 'connections') snapshots.delete('overview');
    const fresh = await fetchSection(section);
    if (section === 'connections' && [1, 2].includes(step)) await fetchSection('overview');
    if (reply.probe && can('sources')) await fetchSection('sources');
    refreshFailed = fresh === true ? undefined : section;
    if (fresh === true) for (const entry of pendingEdits.values()) {
      if (entry.section !== section || sent?.some(change => change.key === entry.change.key)) continue;
      const current = fields(section).find(field => field.key === entry.change.key);
      if (!current || !same(current.value, entry.field.value) || current.draftRev !== entry.field.draftRev) continue;
      entry.field = current;
      entry.change.base = current.rev;
    }
  }

  async function submit(action) {
    if (busy || disposed || receipt) return;
    const entries = selected();
    const context = action === 'apply' ? proof : snapshots.get(batch)?.context;
    if (!context || !entries.length || entries.length > limit || refreshFailed === batch) return;
    if (action === 'draft' && batch === 'connections') return;
    if (action === 'apply' && (!confirmed || entries.some(entry => entry.field.confirmation))) return;
    const section = batch;
    const changes = structuredClone(entries.map(entry => entry.change));
    const operation = crypto.randomUUID();
    const writing = action !== 'preview';
    busy = true;
    invalidate();
    if (writing) recordReceipt(group.id, { section, operation });
    render();
    let reply;
    const success = await execute({ action, group: group.id, section, operation, context, changes }, value => { reply = value; });
    if (disposed) return;
    if (success === true) {
      if (writing) await finish(reply, section, changes);
      else {
        review = reply;
        const complete = review.items?.length === changes.length && changes.every(change => review.items.some(
          item => item.key === change.key && ['preview', 'unchanged'].includes(item.status)));
        if (complete && typeof reply.context === 'string' && reply.context &&
            (section !== 'connections' || reply.context !== context)) proof = reply.context;
      }
    } else if (writing && success === 'refused') recordReceipt(group.id);
    else if (writing) receipt = { section, operation };
    busy = false;
    render({ control: action === 'preview' && proof ? '#wizard-confirm' : receipt ? '#wizard-result' : '#wizard-step h2' });
  }

  async function reconcile() {
    if (!receipt || busy || disposed) return;
    busy = true;
    const { section, operation } = receipt;
    render();
    let reply;
    const success = await execute({ action: 'result', group: group.id, section, operation }, value => { reply = value; });
    if (disposed) return;
    if (success === true) await finish(reply, section);
    busy = false;
    render({ control: receipt ? '#wizard-result' : '#wizard-operation h3' });
  }

  async function runProbe() {
    if (!probeTarget || busy || disposed || receipt) return;
    const section = 'connections';
    const current = snapshots.get(section);
    const field = fields(section).find(field => field.key === probeTarget && field.testCalls > 0);
    if (!current?.context || !field) return;
    const operation = crypto.randomUUID();
    const key = probeTarget;
    probePrevious = connectionTitle(field);
    probeTarget = probeField = undefined;
    busy = true;
    invalidate();
    recordReceipt(group.id, { section, operation });
    render();
    let reply;
    const success = await execute({ action: 'probe', section, group: group.id, key, context: current.context, operation,
      confirmed: true }, value => { reply = value; });
    if (disposed) return;
    if (success === true) await finish({ probe: reply.probe ?? reply }, section);
    else if (success === 'refused') recordReceipt(group.id);
    else receipt = { section, operation };
    busy = false;
    render({ control: receipt ? '#wizard-result' : '#wizard-operation h3' });
  }

  function operationStatus(box) {
    if (!receipt && !result && !refreshFailed) return;
    const panel = el('aside', undefined, 'wizard-summary');
    panel.id = 'wizard-operation';
    panel.setAttribute('aria-live', 'polite');
    if (receipt) {
      panel.append(el('h3', t('Chưa rõ kết quả', 'Result unknown')),
        el('p', t('Đối soát yêu cầu trước khi thao tác lại cho nhóm này.', 'Check this request before submitting another change for this group.')));
      const check = button('wizard-result', t('Đối soát kết quả', 'Check result'), () => void reconcile());
      check.disabled = busy;
      panel.append(check);
    }
    if (result) {
      const heading = el('h3', result.probe ? t('Kết quả thử', 'Connection test result') :
        t('Kết quả lưu · ', 'Save result · ') + label(result.section));
      heading.tabIndex = -1;
      panel.append(heading);
      if (result.probe) {
        const { state, count, checked, retry, issue } = result.probe;
        const checkedSource = fields(result.section).find(field => field.key === result.items?.[0]?.key);
        const sourceName = probePrevious || (checkedSource && connectionTitle(checkedSource));
        if (sourceName) panel.append(el('small', sourceName));
        if (Object.hasOwn(probeStates, state)) panel.append(el('p', t(...probeStates[state])));
        if (Number.isFinite(count) && state !== 'empty') panel.append(el('p', t('Số mục · ', 'Items · ') + count));
        if (Number.isFinite(checked)) panel.append(el('small', t('Đã kiểm · ', 'Checked · ') + when(checked)));
        if (Number.isFinite(retry)) panel.append(el('small', t('Thử lại sau · ', 'Retry after · ') + when(retry)));
        const description = connectionIssue({ issue });
        if (description) panel.append(el('p', description));
      } else for (const item of result.items ?? []) panel.append(el('p', title(item.key) + ' · ' + outcome(item)));
    }
    if (refreshFailed) panel.append(el('p', t('Chưa tải được dữ liệu mới. Chọn Làm mới trước khi gửi thay đổi khác.',
      'Current settings could not be loaded. Refresh before submitting more changes.'), 'warn'));
    box.append(panel);
  }

  function render({ focus = false, control } = {}) {
    if (disposed) return;
    if (!wizard.isConnected) view.replaceChildren(wizard);
    wizard.replaceChildren();
    const path = goals[goal].steps;
    const position = path.indexOf(step);
    const sidebar = el('nav', undefined, 'wizard-nav');
    sidebar.setAttribute('aria-label', t('Các bước thiết lập', 'Setup steps'));
    sidebar.append(el('strong', t('Thiết lập cho ', 'Setup for ') + group.label));
    const list = el('ol');
    for (const [index, number] of path.entries()) {
      const row = el('li');
      const item = button(null, t(...headings[number]), () => void openStep(number));
      item.dataset.number = String(index + 1);
      if (number === step) item.setAttribute('aria-current', 'step');
      item.disabled = busy;
      row.append(item);
      list.append(row);
    }
    sidebar.append(list);
    const box = el('section', undefined, 'wizard-step');
    box.id = 'wizard-step';
    box.dataset.step = String(step);
    box.setAttribute('aria-busy', String(busy));
    const heading = el('h2', t(...headings[step]));
    heading.tabIndex = -1;
    box.append(el('p', t('Bước ', 'Step ') + (position + 1) + ' / ' + path.length, 'wizard-position'), heading);
    operationStatus(box);
    if (busy && !snapshots.size) box.append(el('p', t('Đang tải thiết lập của nhóm…', 'Loading group setup…')));
    [null, telegram, groupScope, sourceSetup, contentSetup, scheduleSetup, reviewSetup][step](box);
    const footer = el('div', undefined, 'wizard-action-row wizard-footer');
    const leave = button('wizard-exit', t('Rời hướng dẫn', 'Leave setup'), abandon);
    leave.disabled = busy;
    footer.append(leave);
    if (position) footer.append(button('wizard-back', t('Quay lại', 'Back'), () => void openStep(path[position - 1])));
    if ([3, 4, 5].includes(step)) footer.append(button('wizard-skip', t('Bỏ qua', 'Skip'), () => next(true)));
    if (step !== 6) footer.append(button('wizard-next', t('Tiếp tục', 'Continue'), () => next(), 'primary'));
    for (const element of footer.children) element.disabled = busy;
    box.append(footer, el('small', t('Thay đổi đang nhập được giữ trong phiên này. Chỉ nháp đã lưu mới mở lại được.',
      'Edits stay in this session. Only saved drafts can be reopened.'), 'wizard-session-note'));
    wizard.append(sidebar, box);
    if (control) wizard.querySelector(control)?.focus();
    else if (focus) heading.focus();
  }

  return { open: () => openStep(1), render, reload: () => openStep(step, true),
    dirty: () => pendingEdits.size > 0, dispose: () => { disposed = true; } };
}
