import { connectionFields, el, fieldCard, label, t, title, when } from './fields.js';
import { editor, outcome } from './editor.js';
import { status } from './status.js';
import { guidedSetup } from './wizard.js';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const endpoint = '/api/auth/admin/marketing/action';
const sections = ['overview', 'connections', 'profile', 'sources', 'schedule', 'ai', 'delivery', 'audit'];
const idleMs = 15 * 60_000;
const absoluteMs = 8 * 60 * 60_000;
let groups = [], group, section, data, edits, pending, idleTimer, absoluteTimer, locked = false;
let leaveDialog, wizard;

const message = text => { if (!locked) $('message').textContent = text; };
const canGuide = () => group?.permissions.includes('content') &&
  ['profile', 'sources', 'schedule', 'ai'].some(scope => group.permissions.includes(scope));
const requestOptions = body => ({
  method: 'POST', cache: 'no-store', credentials: 'same-origin', redirect: 'error',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
});

function armIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(lock, idleMs);
}

function clear() {
  pending?.abort();
  wizard?.dispose();
  wizard = undefined;
  pending = edits = data = undefined;
  $('view').replaceChildren();
  message('');
}

function leave(next) {
  if (!edits?.dirty() && !wizard?.dirty()) return next();
  if (leaveDialog) return;
  const dialog = el('dialog');
  leaveDialog = dialog;
  dialog.setAttribute('aria-label', t('Thay đổi chưa lưu', 'Unsaved changes'));
  const stay = el('button', t('Ở lại', 'Stay'));
  const discard = el('button', t('Bỏ phần sửa và rời đi', 'Discard and leave'));
  const remove = () => {
    if (leaveDialog === dialog) leaveDialog = undefined;
    dialog.remove();
  };
  stay.onclick = () => { dialog.close(); remove(); };
  discard.onclick = () => { dialog.close(); remove(); next(); };
  dialog.onclose = remove;
  dialog.append(el('p', t('Hệ thống sẽ bỏ phần chỉnh sửa chưa lưu. Kiểm tra nhật ký nếu đã gửi yêu cầu.',
    'Unsaved edits will be discarded. Check history for any submitted changes.')), stay, discard);
  document.body.append(dialog);
  dialog.showModal();
}

function lock(reason) {
  if (locked) return;
  clear();
  locked = true;
  clearTimeout(idleTimer);
  clearTimeout(absoluteTimer);
  groups = [];
  group = section = undefined;
  leaveDialog?.remove();
  leaveDialog = undefined;

  const panel = el('section');
  const heading = el('h1', t('Marketing Bot đã khóa', 'Marketing Bot locked'));
  heading.tabIndex = -1;
  const links = el('div', undefined, 'row');
  const reopen = el('a', t('Mở lại Marketing Bot', 'Reopen Marketing Bot'));
  reopen.href = '/admin/marketing';
  const back = el('a', t('Về Quản trị', 'Back to Admin'));
  back.href = '/admin';
  links.append(reopen, back);
  panel.append(heading, el('p', reason || t('Hãy xác thực lại để tiếp tục.', 'Verify your identity again to continue.')), links);
  const main = el('main');
  main.append(panel);
  document.body.replaceChildren(main);
  heading.focus();
  void fetch(endpoint, { ...requestOptions({ action: 'lock' }), keepalive: true }).catch(() => {});
}

function render() {
  const view = $('view');
  if (wizard) return wizard.render();
  view.replaceChildren();
  if (!data) return;
  view.append(el('h2', group.label + ' · ' + label(section)), el('p', t('Cập nhật · ', 'Updated · ') + when(data.at)));
  if (section === 'overview' && canGuide()) {
    const setup = el('section', undefined, 'setup-entry');
    const configured = ['authorized', 'mock'].includes(data.mode) || (data.telegram?.destination && data.telegram.destination !== 'unconfirmed');
    const open = el('button', configured ? t('Kiểm tra thiết lập', 'Review setup') : t('Thiết lập lần đầu', 'First-time setup'), 'primary');
    open.id = 'wizard-open';
    open.type = 'button';
    open.onclick = openWizard;
    const heading = el('div', undefined, 'stack');
    heading.append(el('h3', t('Thiết lập kết nối', 'Connection setup')),
      el('p', t('Chọn mục tiêu của nhóm. Bạn có thể dùng Telegram, soạn nội dung hoặc đi qua từng phần thiết lập.',
        'Choose what your group needs. Set up Telegram replies, writing, or review all settings.')));
    setup.append(heading, open);
    view.append(setup);
  }
  if (section === 'connections') {
    connectionFields(view, data.fields ?? [], edits.decorate);
    edits.mount(view);
    return;
  }
  status(section, data, view);
  const grid = el('div', undefined, 'grid');
  if (section === 'audit') {
    for (const event of (data.events ?? []).filter(e => e.items?.length)) {
      const details = el('details');
      details.append(el('summary', when(event.at) + ' · ' + label(event.action) + ' · ' + label(event.section)));
      for (const item of event.items) details.append(el('p', title(item.key) + ' · ' + outcome(item) + ' · v' + item.rev));
      view.append(details);
    }
  }
  for (const f of data.fields || []) {
    const card = fieldCard(f);
    edits.decorate(card, f);
    grid.append(card);
  }
  if (grid.childElementCount) view.append(grid);
  edits.mount(view);
}

function refresh() {
  if (locked) return;
  $('groups').disabled = !!pending || groups.length === 1;
  $('sections').disabled = !group || !!pending;
  $('read').disabled = !group || !section || !!pending;
  $('read').textContent = data || wizard ? t('Làm mới', 'Refresh') : t('Xem mục', 'View section');
  $('groups-load').disabled = !!pending;
  $('permissions').textContent = group ? t('Quyền · ', 'Access · ') + group.permissions.map(label).join(' · ') : '';
}

function options() {
  $('groups').replaceChildren(new Option(t('Chọn nhóm', 'Choose group'), ''), ...groups.map(g => new Option(g.label, g.id)));
  $('groups').value = group?.id ?? '';
  const allowed = sections.filter(key => {
    const permissions = group?.permissions ?? [];
    if (key === 'connections') return permissions.includes('content') &&
      ['sources', 'schedule', 'ai'].some(scope => permissions.includes(scope));
    return ['overview', 'delivery', 'audit'].includes(key) ||
      (permissions.includes(key) && (key !== 'profile' || permissions.includes('content')));
  });
  $('sections').replaceChildren(new Option(t('Chọn mục', 'Choose section'), ''), ...allowed.map(key => new Option(label(key), key)));
  $('sections').value = wizard ? '' : section ?? '';
  refresh();
}

function translate() {
  document.title = t('Marketing Bot · Quản trị Momevia', 'Marketing Bot · Momevia Admin');
  $('lang').textContent = t('English', 'Tiếng Việt');
  $('theme').textContent = root.dataset.theme === 'dark' ? t('Sáng', 'Light') : t('Tối', 'Dark');
  $('close').textContent = t('Về Quản trị', 'Back to Admin');
  $('scope-title').textContent = t('Nhóm Marketing', 'Marketing groups');
  $('groups-load').textContent = t('Tải lại danh sách nhóm', 'Reload groups');
  $('group-label').textContent = label('group');
  $('section-label').textContent = t('Mục', 'Section');
  options();
}

async function execute(body, done) {
  if (locked || pending) return 'refused';
  const request = new AbortController();
  pending = request;
  refresh();
  message(t('Đang xử lý…', 'Working…'));
  try {
    const response = await fetch(endpoint, { ...requestOptions(body), signal: request.signal });
    if (request !== pending) return;
    if (response.status === 401) return lock();
    if ([403, 404].includes(response.status)) {
      const write = ['draft', 'apply', 'result', 'probe', 'handoff', 'finalize', 'cancel'].includes(body.action);
      return lock(write
        ? t('Quyền truy cập đã thay đổi. Hãy kiểm tra nhật ký nhóm trước khi gửi lại thay đổi.',
          'Access changed. Check group history before resubmitting changes.')
        : t('Tài khoản hiện không có quyền Marketing cho mục này. Quay về Quản trị hoặc thử mở lại nếu quyền vừa thay đổi.',
          'This account currently lacks Marketing access for this section. Return to Admin or reopen it if your access has changed.'));
    }
    if (response.status === 503) {
      message(t('Marketing Bot chưa được cấu hình hoặc hiện chưa kết nối được.',
        'Marketing Bot is unconfigured or currently unreachable.'));
      if (['groups', 'read', 'preview'].includes(body.action)) return 'refused';
      return;
    }
    if ([400, 409, 413, 415, 422, 429].includes(response.status)) {
      message(response.status === 409
        ? body.action === 'result' ? t('Chưa xác minh được thao tác. Kiểm tra nhật ký trước khi gửi lại.', 'The change is still unverified. Check history before retrying.')
          : t('Dữ liệu đã đổi. Hãy tải lại và xem trước thay đổi trước khi gửi.', 'Data changed. Refresh and preview the changes before submitting.')
        : response.status === 429 ? t('Đã đến giới hạn. Thử lại sau.', 'Rate limit reached. Try later.')
        : t('Kiểm tra định dạng và độ dài của dữ liệu.', 'Check the format and length of the data.'));
      return 'refused';
    }
    if (response.status !== 200) throw new Error();
    const result = await response.json();
    if (request !== pending) return;
    message('');
    armIdle();
    done(result);
    return true;
  } catch {
    if (request === pending) message(t('Không xác minh được kết quả. Kiểm tra nhật ký trước khi thử lại.',
      'Could not verify the result. Check history before retrying.'));
  } finally {
    if (request === pending) {
      pending = undefined;
      refresh();
    }
  }
}

function readSection() {
  if (!group || !section) return;
  clear();
  void execute({ action: 'read', group: group.id, section }, result => {
    data = result;
    edits = editor({ group, section, data, execute, message, render });
    render();
  });
}

function openWizard() {
  if (!canGuide() || locked || pending) return;
  const initial = section === 'overview' ? data : undefined;
  clear();
  wizard = guidedSetup({ group, initial, execute, view: $('view'), abandon: () => leave(() => {
    section = 'overview';
    readSection();
    options();
  }) });
  options();
  void wizard.open();
}

async function loadGroups() {
  const result = await execute({ action: 'groups' }, output => {
    if (!Array.isArray(output.groups)) throw new Error();
    groups = output.groups;
    group = groups.length === 1 ? groups[0] : undefined;
    section = group ? 'overview' : undefined;
    $('selectors').hidden = !groups.length;
    options();
    if (!groups.length) message(t('Tài khoản này chưa có nhóm Marketing được cấp quyền.',
      'This account has no authorized Marketing groups.'));
  });
  if (locked) return;
  $('groups-load').hidden = result === true && groups.length > 0;
  if (result === true && group) readSection();
}

$('groups-load').onclick = () => void loadGroups();
$('groups').onchange = event => {
  const next = groups.find(g => g.id === event.target.value);
  $('groups').value = group?.id ?? '';
  leave(() => {
    const stayInWizard = Boolean(wizard);
    clear();
    group = next;
    section = group ? 'overview' : undefined;
    options();
    if (stayInWizard && canGuide()) openWizard(); else readSection();
  });
};
$('sections').onchange = event => {
  const next = event.target.value;
  $('sections').value = wizard ? '' : section ?? '';
  leave(() => {
    clear();
    section = next;
    options();
    readSection();
  });
};
$('read').onclick = () => wizard ? void wizard.reload() : leave(readSection);
$('lang').onclick = () => {
  root.lang = t('en', 'vi');
  translate();
  render();
};
$('theme').onclick = () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  translate();
};
$('close').onclick = event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  leave(() => { lock(); location.assign('/admin'); });
};
window.addEventListener('pagehide', () => lock());
window.addEventListener('pageshow', event => { if (event.persisted) lock(); });

root.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
translate();
armIdle();
absoluteTimer = setTimeout(lock, absoluteMs);
void loadGroups();
