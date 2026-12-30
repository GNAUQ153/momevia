import { channelLabel, el, format, label, t, title } from './fields.js';
import { impact } from './status.js';

const editableSections = new Set(['connections', 'profile', 'sources', 'schedule', 'ai']);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const limits = { seconds: 86400, people: 10000, budgetVnd: 1e12, lookbackHours: 8760, dedupHours: 8760, limit: 20,
  scanMinutes: 525600, catchupMinutes: 10080, alertPercent: 100, alertsPerDay: 1000,
  aiCalls: 1000000, aiBudgetMicros: 1e9 };
const nullable = new Set(['seconds', 'people', 'budgetVnd']);
const hint = {
  scanMinutes: ['0 tắt quét nền, giữ nguyên lịch phát.', '0 disables scans without changing delivery.'],
  timezone: ['Đổi ngày địa phương có thể đổi dịp và hiệu lực chiến dịch.', 'Local date changes can affect occasions and campaign expiry.'],
  quiet: ['Hai mốc phải khác nhau. Tắt bằng lựa chọn riêng.', 'Times must differ. Choose Off to disable.'],
  approval: ['Tự động không đồng nghĩa bật lịch.', 'Automatic approval does not enable delivery.'],
  catchupMinutes: ['0 chỉ cho phép bắt đầu trong phút dự kiến.', '0 only allows starting in the scheduled minute.'],
  mergeWeekly: ['Kỳ một lần luôn riêng.', 'One-off deliveries stay separate.'],
  alertPercent: ['0 tắt cảnh báo, không đổi trần chi.', '0 disables alerts without changing the spending cap.'],
  alertsPerDay: ['Không đổi số lượt AI.', 'Does not change the AI call limit.'],
  ai: ['Có thể tắt AI tại đây. Chọn chế độ hoạt động theo cấu hình của nhóm.', 'You can turn AI off here. Available operating modes depend on the group configuration.'],
  aiBudgetMicros: ['1 USD bằng 1.000.000 micro USD. Cần duyệt riêng trước khi tăng.', '1 USD equals 1,000,000 micro USD. Increases need independent approval.'],
  aiCalls: ['0 chặn lượt mới. Tắt AI để dừng cả việc dùng lại.', '0 blocks new calls. Turn AI off to stop cache reuse as well.'],
  freeOnly: ['Bỏ giới hạn không cấp quyền chi.', 'Removing the limit does not grant spending permission.'],
  holidays: ['Theo múi giờ nhóm. Lưu không tự quét.', 'Uses group time. Saving does not trigger a scan.'],
  keywords: ['Từ khóa theo quyền của nhóm. Danh sách trống tắt kế thừa.', 'Group-approved keywords only. An empty list disables inheritance.'],
  hashtags: ['Kiểm riêng quyền Instagram và hạn mức.', 'Instagram permissions and quota apply separately.'],
  sources: ['Chỉ nguồn đủ quyền mới được quét ở lượt sau.', 'Only authorized sources can be scanned on the next run.'],
  exclude: ['Đổi lọc và thứ tự RSS, giữ nguyên bằng chứng.', 'Changes RSS filtering and order, retaining evidence.'],
  region: ['Dùng mã vùng hai chữ hoa.', 'Use a two-letter uppercase region code.'],
  allowStale: ['AI không dùng RSS cũ.', 'AI excludes stale RSS.'],
  dedupHours: ['Áp dụng cho các kỳ tự động.', 'Applies to automatic periods.'],
  limit: ['0 không tắt quét hoặc mọi thông báo.', '0 does not stop scans or all notifications.'],
  channels: ['Kênh đầu là mặc định. Bỏ hết để soạn nháp chung.', 'The first channel is the default. Remove all for a general draft.'],
  language: ['Mẫu vẫn viết bằng tiếng Việt. Đổi ngôn ngữ có thể đổi bộ nhớ đệm AI.',
    'Templates remain in Vietnamese. Changing the language may affect the AI cache.'],
  weights: ['Mỗi mục từ 0 đến 100. Tổng 0 vẫn soạn được nhưng chưa đánh giá.',
    'Use 0 to 100 each. A zero total allows drafting without scoring.'],
  budgetVnd: ['Không cấp ngân sách AI. Bỏ trống nếu chưa chốt.', 'Separate from AI limits. Leave blank if undecided.'],
  seconds: ['0 để giữ nháp. Bỏ trống nếu chưa chốt.', 'Use 0 to keep a draft. Leave blank if undecided.'],
  people: ['0 là không có người. Bỏ trống nếu chưa chốt.', '0 means no people. Leave blank if undecided.'],
  competitors: ['Chỉ tìm trong kho nội bộ.', 'Internal search only.'],
};
const statuses = {
  applied: ['Đã áp dụng', 'Applied'], draft: ['Đã lưu nháp', 'Draft saved'],
  invalid: ['Chưa áp dụng. Kiểm tra định dạng và giới hạn.', 'Not applied. Check the format and limits.'],
  unchanged: ['Không đổi', 'Unchanged'], conflict: ['Đã có thay đổi khác. Mở lại để chọn bản cần giữ.', 'Conflict. Reopen to choose which version to keep.'],
  review: ['Chưa áp dụng. Cần xem tác động và xác nhận riêng.', 'Not applied. Preview and separate approval required.'],
  preview: ['Đã xem tác động', 'Impact previewed'], proposed: ['Đã đề nghị. Chưa áp dụng.', 'Requested. Not applied.']
};
export function outcome(row) {
  return Object.hasOwn(statuses, row.status) ? t(...statuses[row.status]) : t('Cần đối soát', 'Check the result');
}
function button(text, fn, id) {
  const b = el('button', text);
  b.type = 'button';
  if (id) b.id = id;
  b.onclick = fn;
  return b;
}
function input(type, value, change, max) {
  const node = el('input');
  node.type = type;
  node.value = value ?? '';
  if (type === 'number') {
    node.min = 0;
    node.max = max;
    node.step = 1;
    node.inputMode = 'numeric';
  }
  node.oninput = () => change(type === 'number' && node.value !== '' ? node.valueAsNumber : node.value);
  return node;
}
function picker(list, value, change) {
  const node = el('select');
  list.forEach(([v, name], i) => node.add(new Option(name, String(i), false, v === value)));
  node.onchange = () => change(list[node.selectedIndex][0]);
  return node;
}
function caption(name, control) {
  const wrap = el('label', name);
  wrap.append(control);
  return wrap;
}
function ordered(parent, list, options, update) {
  const rows = el('div', undefined, 'stack');
  const draw = () => {
    rows.replaceChildren();
    const replace = (items, index) => {
      list = items;
      update(items);
      draw();
      (rows.querySelectorAll('button')[index] ?? rows.querySelector('select'))?.focus();
    };
    list.forEach((key, index) => {
      const line = el('div', undefined, 'row');
      const up = button(t('Lên', 'Up'), () => {
        const temp = [...list];
        temp.splice(index, 1);
        temp.splice(index - 1, 0, key);
        replace(temp, (index - 1) * 2 + 1);
      });
      up.disabled = !index;
      up.setAttribute('aria-label', channelLabel(key) + ' ' + up.textContent);
      const remove = button(t('Bỏ', 'Remove'), () => replace(list.filter((_, i) => index !== i), index * 2 + 1));
      remove.setAttribute('aria-label', remove.textContent + ' ' + channelLabel(key));
      line.append(el('span', (index + 1) + '. ' + channelLabel(key)), up, remove);
      rows.append(line);
    });
    const add = picker([['', t('Thêm kênh', 'Add channel')], ...options.filter(k => !list.includes(k)).map(k => [k, channelLabel(k)])],
      '', key => { if (key) replace([...list, key]); });
    add.setAttribute('aria-label', t('Thêm kênh', 'Add channel'));
    rows.append(add);
  };
  draw();
  parent.append(rows);
}
function occasions(parent, list, update) {
  const rows = el('div', undefined, 'stack');
  const add = button(t('Thêm dịp', 'Add occasion'), () => {
    list = [...list, {date:'', title:''}];
    update(list);
    draw();
    rows.lastElementChild.querySelector('input').focus();
  }, 'occasion-add');
  function draw() {
    rows.replaceChildren();
    add.disabled = list.length >= 100;
    list.forEach((item, index) => {
      const box = el('fieldset', undefined, 'stack');
      const patch = change => {
        const next = {...list[index], ...change};
        if (next.remindDays === undefined) delete next.remindDays;
        list = list.with(index, next);
        update(list);
      };
      const name = input('text', item.title, title => patch({title}));
      name.maxLength = 160;
      name.autocomplete = 'off';
      const numbers = input('text', item.remindDays?.join(', ') ?? '', text => {
        const values = text.split(',').map(v => v.trim()).map(v => /^\d+$/.test(v) ? Number(v) : v);
        patch({remindDays:values});
      });
      numbers.hidden = !item.remindDays?.length;
      const reminders = picker([
        ['auto', t('Theo lịch mặc định', 'Use default reminders')], ['custom', t('Chọn số ngày', 'Specify days')], ['off', t('Tắt nhắc', 'No reminders')]
      ], item.remindDays === undefined ? 'auto' : item.remindDays.length ? 'custom' : 'off', choice => {
        numbers.hidden = choice !== 'custom';
        numbers.value = choice === 'custom' ? '0' : '';
        patch({remindDays:choice === 'auto' ? undefined : choice === 'custom' ? [0] : []});
      });
      numbers.setAttribute('aria-label', t('Số ngày nhắc trước, cách nhau bằng dấu phẩy', 'Reminder days, separated by commas'));
      numbers.placeholder = t('Ví dụ 7, 1, 0', 'Example 7, 1, 0');
      box.append(caption(t('Ngày', 'Date'), input('date', item.date, date => patch({date}))),
        caption(t('Tên dịp', 'Occasion'), name), caption(t('Nhắc trước', 'Reminders'), reminders), numbers,
        button(t('Bỏ dịp', 'Remove occasion'), () => {
          list = list.filter((_, i) => i !== index);
          update(list);
          draw();
          add.focus();
        }));
      rows.append(box);
    });
  }
  draw();
  parent.append(rows, add);
}
function scheduleRule(parent, key, value, change) {
  const once = key === 'onceRule';
  const enabled = value !== 'off';
  const [first = '', second = ''] = enabled ? value.split(' ') : [];
  const select = picker([[false, label('off')], [true, t('Chọn mốc', 'Set times')]], enabled, () => {
    controls.hidden = select.selectedIndex === 0;
    write();
  });
  select.id = key;
  const controls = el('div', undefined, 'stack');
  controls.hidden = !enabled;
  const issue = el('small', undefined, 'warn');
  const date = once ? input('date', first, write) : undefined;
  const slots = el('div', undefined, 'stack');
  const dayInputs = [];
  const days = [t('Thứ Hai', 'Monday'), t('Thứ Ba', 'Tuesday'), t('Thứ Tư', 'Wednesday'),
    t('Thứ Năm', 'Thursday'), t('Thứ Sáu', 'Friday'), t('Thứ Bảy', 'Saturday'), t('Chủ Nhật', 'Sunday')];
  const add = button(t('Thêm giờ', 'Add time'), () => appendTime('', true));
  const numberTimes = () => [...slots.children].forEach((row, index) => {
    const suffix = once ? '' : ' ' + (index + 1);
    row.querySelector('label span').textContent = t('Giờ địa phương', 'Local time') + suffix;
    row.querySelector('button')?.setAttribute('aria-label', t('Bỏ giờ', 'Remove time') + suffix);
  });
  function appendTime(value, focus = false) {
    const time = input('time', value, write);
    const row = el('div', undefined, 'row');
    const label = el('label');
    label.append(el('span'), time);
    row.append(label);
    if (!once) row.append(button(t('Bỏ giờ', 'Remove time'), () => {
      row.remove();
      numberTimes();
      add.disabled = false;
      add.focus();
      write();
    }));
    slots.append(row);
    numberTimes();
    add.disabled = slots.childElementCount >= 12;
    if (focus) time.focus();
  }
  function write() {
    const times = [...slots.querySelectorAll('input')].map(node => node.value);
    const selected = dayInputs.filter(day => day.checked).map(day => day.value);
    const chosen = select.selectedIndex === 1;
    const valid = times.length && times.every(Boolean) && (once ? date.value : selected.length);
    issue.textContent = chosen && !valid ? t('Chọn đủ ngày và giờ để xác nhận.', 'Choose days and times before confirming.') : '';
    // The parser defaults missing days. Keep an explicitly empty selection invalid until days are chosen.
    const rule = once ? [date.value, times[0] ?? ''].join(' ') : [times.join(','), selected.join(',') || '-'].join(' ');
    change(chosen ? rule : 'off');
  }
  if (once) {
    appendTime(second);
    controls.append(caption(t('Ngày nhận tin', 'Delivery date'), date), slots);
  } else {
    for (const time of first.split(',')) appendTime(time);
    const weekly = el('fieldset');
    weekly.append(el('legend', t('Ngày chạy', 'Days to run')));
    days.forEach((name, index) => {
      const day = input('checkbox', String(index + 1), write);
      day.checked = second.split(',').includes(day.value);
      dayInputs.push(day);
      const wrap = caption(name, day);
      wrap.className = 'choice';
      weekly.append(wrap);
    });
    controls.append(slots, add, weekly);
  }
  controls.append(issue);
  parent.append(caption(title(key), select), controls);
}
function control(parent, key, value, change, data) {
  let node;
  if (['dailyRule', 'weeklyRule', 'onceRule'].includes(key)) return scheduleRule(parent, key, value, change);
  if (key === 'quiet') {
    const [from = '', to = ''] = value ? value.split('-') : [];
    const start = input('time', from, readTime);
    const end = input('time', to, readTime);
    const issue = el('p', '', 'warn');
    const mode = picker([[false, label('off')], [true, t('Theo giờ', 'Time range')]], Boolean(value), readTime);
    function readTime() {
      const enabled = mode.selectedIndex === 1;
      start.disabled = end.disabled = !enabled;
      issue.textContent = enabled && (!start.value || !end.value || start.value === end.value)
        ? t('Chọn hai giờ khác nhau. Chỉ lưu được nháp.', 'Choose two different times. Draft only.') : '';
      change(enabled ? start.value + '-' + end.value : '');
    }
    start.disabled = end.disabled = !value;
    parent.append(caption(title(key), mode), caption(t('Bắt đầu', 'From'), start),
      caption(t('Kết thúc', 'To'), end), issue);
    return;
  }
  if (key === 'holidays') return occasions(parent, value, change);
  if (key === 'sources') {
    const names = ['rss','calendar','manual','threads','tiktok','instagram','facebook','youtube','mastodon'];
    for (const name of names) {
      const check = input('checkbox', name, () => {
        value = check.checked ? [...value, name] : value.filter(k => k !== name);
        change(value);
      });
      check.id = 'source-' + name;
      check.checked = value.includes(name);
      const row = caption(label(name), check);
      row.className = 'choice';
      parent.append(row);
    }
    return;
  }
  if (key === 'channels') return ordered(parent, value, ['tiktok','reels','threads','instagram','carousel','facebook','shorts','design','development'], change);
  if (key === 'weights') {
    const row = el('div', undefined, 'weights');
    for (const [k,n] of Object.entries(value)) {
      row.append(caption(label(k), input('number', n, v => change(value = {...value, [k]:v}), 100)));
    }
    return parent.append(row);
  }
  if (key === 'timezone') {
    const zones = Intl.supportedValuesOf?.('timeZone') ?? [];
    node = picker([...new Set([value, 'UTC', 'Asia/Ho_Chi_Minh', ...zones])].map(k => [k,k]), value, change);
  } else if (key === 'approval') node = picker(['review','auto'].map(k => [k,label(k)]), value, change);
  else if (key === 'ai') {
    node = picker([...new Set([value, 'off'].filter(Boolean))].map(k => [k,label(k)]), value, change);
  } else if (key === 'campaign') {
    const options = [['', t('Không dùng chiến dịch', 'No campaign')], ...(data.campaigns ?? []).map(c => [c.name, c.name + ' · ' + c.expires])];
    if (value && !options.some(([name]) => name === value)) options.unshift([value, t('Đã hết hạn hoặc chưa xác minh', 'Expired or unverified')]);
    node = picker(options, value, change);
    if (value && options[0][0] === value) node.options[0].disabled = true;
  } else if (key === 'empty') node = picker(['silent','short','seasonal'].map(k => [k,label(k)]), value, change);
  else if (key === 'region') {
    node = input('text', value, v => { node.value = v.toUpperCase(); change(node.value); });
    node.maxLength = 2;
  } else if (key === 'face' || typeof value === 'boolean') {
    const options = [[true, t('Có', 'Yes')], [false, t('Không', 'No')]];
    if (key === 'face') options.unshift([null, t('Chưa chốt', 'Undecided')]);
    node = picker(options, value, change);
  } else if (key === 'language') {
    const options = [...new Set([value, 'vi','en','en-US','fr','ja','ko','zh','de','es','th'])];
    const names = new Intl.DisplayNames([document.documentElement.lang], {type:'language'});
    node = picker(options.map(k => [k, names.of(k)]), value, change);
  } else if (Object.hasOwn(limits, key)) {
    node = input('number', value, v => change(v === '' && nullable.has(key) ? null : v), limits[key]);
    node.placeholder = nullable.has(key) ? t('Chưa chốt', 'Undecided') : '';
    parent.append(el('small', '0 – ' + limits[key].toLocaleString(document.documentElement.lang)));
  } else if (key === 'deadline') node = input('date', value, change);
  else {
    const list = Array.isArray(value);
    node = el('textarea');
    node.maxLength = list ? 4096 : 3000;
    node.value = list ? value.join('\n') : value;
    if (list) parent.append(el('small', t('Mỗi mục một dòng.', 'One item per line.')));
    node.oninput = () => change(list ? node.value.split('\n').map(v=>v.trim()).filter(Boolean) : node.value);
  }
  node.id = key;
  node.autocomplete = 'off';
  node.spellcheck = false;
  node.setAttribute('aria-label', title(key));
  parent.append(node);
}

function connectionPicker(box, field, current, change) {
  const { key } = field;
  const select = el('select');
  select.id = key;
  select.autocomplete = 'off';
  select.setAttribute('aria-label', title(key));
  const options = Array.isArray(field.options) ? field.options : [];
  if (!options.includes(current)) {
    const previous = new Option(format(key, current), '', true, true);
    previous.disabled = true;
    select.add(previous);
  }
  for (const value of options) select.add(new Option(format(key, value), value, false, value === current));
  select.disabled = !options.length;
  select.onchange = () => { if (options.includes(select.value)) change(select.value); };
  box.append(select);
}

export function editSetting(box, section, field, value, change, data) {
  if (section === 'connections' && field.key !== 'sources') connectionPicker(box, field, value, change);
  else control(box, field.key, value, change, data);
}

export function editor({ group, section, data, execute, message, render }) {
  const changed = new Map(), excluded = new Set(), cards = new Map();
  const connections = section === 'connections';
  let confirmed = false;
  let state = 'edit', preview, receipt, result, footer, controls, count, report;
  const active = editableSections.has(section) && Boolean(data.context) && data.fields?.some(f => f.editable);
  const selected = () => [...changed.values()].filter(c => !excluded.has(c.key));
  const sensitive = () => selected().some(c => data.fields.find(f => f.key === c.key).confirmation);
  function update() {
    const n = selected().length;
    count.textContent = t('Đã chọn ', 'Selected ') + n + ' / 12';
    const blocked = state !== 'edit' || n === 0 || n > 12;
    controls.preview.disabled = blocked;
    if (controls.draft) controls.draft.disabled = blocked;
    controls.apply.disabled = blocked || sensitive() || !preview || (connections && !confirmed);
    controls.cancel.disabled = state !== 'edit' || !changed.size;
    if (n > 12) message(t('Chọn tối đa 12 mục liên quan mỗi lượt.', 'Choose up to 12 related changes at a time.'));
    for (const [key, parts] of cards) {
      parts.include.hidden = !changed.has(key);
      parts.check.checked = !excluded.has(key);
      parts.box.disabled = state !== 'edit';
      const next = changed.get(key);
      parts.diff.textContent = next ? t('Đang sửa · ', 'Your change · ') + format(key, next.value) : '';
    }
  }
  function drawResult() {
    report.replaceChildren();
    if (state === 'unknown') {
      report.append(el('p', t('Chưa rõ kết quả. Kiểm tra trước khi thao tác lại.', 'Result unknown. Reconcile before trying again.'), 'warn'),
        button(t('Đối soát kết quả', 'Check result'), () => send('result'), 'result'));
      return;
    }
    if (!result) return;
    if (result.impact) {
      report.append(el('h3', group.label + ' · ' + t('Kỳ và phần tin có thể bị ảnh hưởng', 'Potentially affected periods and messages')));
      impact(report, result.impact);
    }
    if (!connections && sensitive()) report.append(el('p', t('Những mục cần xác nhận riêng có thể lưu nháp trên trang này.',
      'Changes that require separate approval can be saved here as drafts.')));
    if (connections && preview) report.append(el('h3', t('Thay đổi cho nhóm ', 'Changes for ') + group.label));
    for (const row of result.items ?? []) {
      const p = el('p', title(row.key) + ' · ' + outcome(row));
      if (connections && preview) {
        const before = data.fields.find(f => f.key === row.key).value;
        p.textContent = title(row.key) + ' · ' + format(row.key, before) + ' → ' + format(row.key, changed.get(row.key).value);
      }
      if (Object.hasOwn(row,'current')) p.append(' · ' + t('Hiện tại ', 'Current ') + format(row.key, row.current));
      if (['invalid','conflict','review'].includes(row.status)) p.className = 'warn';
      report.append(p);
      const card = cards.get(row.key);
      if (card && (!connections || p.className === 'warn')) card.issue.textContent = p.textContent;
    }
    if (connections && state === 'edit' && !preview) report.append(el('p',
      t('Chưa thể xác nhận bộ thay đổi này. Kiểm tra từng mục, làm mới và xem lại.',
        'These changes could not be confirmed. Check each item, refresh and preview again.'), 'warn'));
    if (connections && state === 'edit' && preview) {
      const choices = selected();
      if (choices.some(c => c.key === 'telegramMode' && c.value === 'authorized')) report.append(el('p',
        t('Bot có thể gửi tin thật đến đích đã xác nhận.', 'The bot can send real messages to confirmed destinations.'), 'warn'));
      if (choices.some(c => c.key === 'aiMode' && c.value === 'workers')) report.append(el('p',
        t('Workers AI có thể phát sinh chi phí trong hạn mức hiện tại.', 'Workers AI may incur costs within current limits.'), 'warn'));
      if (choices.some(c => ['manual', 'auto', 'stats'].includes(c.value))) report.append(el('p',
        t('Hãy kiểm tra quyền đọc, lưu, chuyển tới Telegram, sử dụng miễn phí và quyền quét hay tổng hợp đã chọn.',
          'Verify permission to read, store and forward to Telegram, free access and any selected scanning or statistics permissions.')));
      const youtube = choices.find(c => c.key === 'youtubeMode');
      if (youtube && youtube.value !== 'off') report.append(el('p', youtube.value === 'stats' ?
        t('YouTube cần quyền lưu, chuyển tiếp và tính chỉ số dẫn xuất.', 'YouTube requires permission to store, forward and derive metrics.') :
        t('YouTube cần quyền lưu và chuyển tiếp kết quả.', 'YouTube requires permission to store and forward results.')));
      const check = input('checkbox', '', () => { confirmed = check.checked; update(); });
      check.id = 'confirm-connections';
      check.checked = confirmed;
      const confirm = caption(t('Tôi đã kiểm tra và có quyền áp dụng các thay đổi này cho nhóm.',
        'I have reviewed and am authorized to apply these changes to the group.'), check);
      confirm.className = 'choice';
      report.append(confirm);
    }
    if (state === 'done') report.append(el('p', t('Đây là bản trước khi gửi. Bấm Làm mới để xem phiên bản hiện hành.',
      'This is the earlier snapshot. Refresh to view the current version.')));
  }
  function invalidate() {
    preview = result = undefined;
    confirmed = false;
    report.replaceChildren();
    for (const card of cards.values()) card.issue.textContent = '';
    message('');
  }
  function decorate(card, f) {
    if (!active || !f.editable || f.key === 'aiModel') return;
    const key = f.key;
    const box = el('fieldset');
    box.append(el('legend', title(key)));
    if (hint[key] && !connections) box.append(el('small', t(...hint[key])));
    if (f.confirmation) box.append(el('small', t('Cần xác nhận riêng để áp dụng.', 'Requires separate approval before applying.'), 'warn'));
    const check = input('checkbox', '', () => {
      if (check.checked) excluded.delete(key); else excluded.add(key);
      invalidate();
      update();
    });
    const include = caption(t('Chọn thay đổi này', 'Include this change'), check);
    include.className = 'choice include-change';
    const diff = el('p'), issue = el('p', '', 'warn');
    cards.set(key, { box, include, check, diff, issue });
    const change = (value, explicit = false) => {
      invalidate();
      if (same(value, f.value) && !explicit) changed.delete(key);
      else changed.set(key, {key, value, base:f.rev, draftRev:f.draftRev});
      update();
    };
    const current = changed.has(key) ? changed.get(key).value : f.value;
    editSetting(box, section, f, current, change, data);
    if (!f.rev && ['keywords','hashtags'].includes(key)) {
      box.append(button(t('Tắt kế thừa bằng danh sách trống', 'Disable inheritance with an empty list'),
        () => { change([], true); render(); }, key + '-stop'));
    }
    if (!connections && Object.hasOwn(f,'draft') && f.draftValid) {
      const use = button(f.draftBase === f.rev ? t('Dùng nháp', 'Use draft') : t('Chọn nháp thay bản nhóm', 'Choose draft over current value'),
        () => { change(f.draft, !f.rev && ['keywords','hashtags'].includes(key)); render(); });
      use.dataset.use = key;
      box.append(use);
    }
    box.append(diff, issue, include);
    card.append(box);
  }
  async function send(action) {
    if (state === 'sending') return;
    const items = selected();
    if (action !== 'result' && (!items.length || items.length > 12 || state !== 'edit')) return;
    if (connections && action === 'draft') return;
    if (action === 'apply' && (sensitive() || !preview || (connections && !confirmed))) return;
    const lookup = action === 'result';
    const operation = lookup ? receipt : crypto.randomUUID();
    const body = { action, group:group.id, section, operation };
    if (!lookup) Object.assign(body, {context:connections && action === 'apply' ? preview : data.context, changes:items});
    state = 'sending';
    update();
    if (!lookup) invalidate();
    const success = await execute(body, reply => {
      result = reply;
      if (action === 'preview') {
        const valid = reply.items?.length === items.length && reply.items.every(i => ['preview','unchanged'].includes(i.status));
        // Chỉ mã mới từ bản xem trước đủ các mục đã chọn mới được dùng để áp dụng.
        preview = valid;
        if (connections) {
          const complete = valid && items.every(c => reply.items.some(row => row.key === c.key));
          const fresh = typeof reply.context === 'string' && reply.context.trim() && reply.context !== data.context;
          preview = complete && fresh ? reply.context : undefined;
        }
      }
      state = action === 'preview' ? 'edit' : 'done';
    });
    if (!footer.isConnected) return;
    if (success === 'refused' && !lookup) {
      state = 'edit';
      result = undefined;
    } else if (success !== true) {
      if (action === 'preview') state = 'edit';
      else {
        state = 'unknown';
        receipt = operation;
      }
    }
    drawResult();
    update();
    report.focus();
  }
  function mount(view) {
    if (!active) return;
    footer = el('section');
    count = el('h3');
    const row = el('div', undefined, 'row');
    controls = {
      ...(!connections ? { draft: button(t('Lưu nháp', 'Save draft'), () => send('draft'), 'draft') } : {}),
      preview: button(t('Xem thay đổi', 'Preview changes'), () => send('preview'), 'preview'),
      apply: button(t('Áp dụng mục đã chọn', 'Apply selected'), () => send('apply'), 'apply'),
      cancel: button(t('Hủy thay đổi', 'Discard changes'), () => {
        changed.clear();
        excluded.clear();
        invalidate();
        render();
      }, 'cancel')
    };
    controls.apply.className = 'primary';
    if (connections) row.append(controls.preview, controls.cancel);
    else row.append(...Object.values(controls));
    report = el('div', undefined, 'stack');
    report.tabIndex = -1;
    report.setAttribute('aria-live', 'polite');
    if (connections) {
      footer.className = 'connection-review';
      footer.append(count, el('p', t('Xem lại thay đổi rồi xác nhận quyền trước khi áp dụng.',
        'Preview changes and confirm your permissions before applying.')), row, report, controls.apply);
    } else footer.append(count, el('p', t('Chọn mục cần lưu nháp hoặc xem trước. Xem trước các mục đã chọn để áp dụng thay đổi.',
      'Select changes to save a draft or preview them. Preview the selected changes before applying.')), row, report);
    view.append(footer);
    drawResult();
    update();
  }
  return { decorate, mount, dirty: () => changed.size > 0 && (state !== 'done' || selected().length !== changed.size || result?.items?.some(i => i.status === 'conflict')) };
}
