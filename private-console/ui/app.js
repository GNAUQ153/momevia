import { el, fieldCard, label, t, title, when } from './fields.js';
import { editor, outcome } from './editor.js';
import { status } from './status.js';

const $ = id => document.getElementById(id);
const host = document.querySelector('meta[name="parent-origin"]').content;
const root = document.documentElement;
const sections = ['overview', 'profile', 'sources', 'schedule', 'ai', 'delivery', 'audit'];
let edits, idleTimer, absoluteTimer;
function armIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(lock, 15 * 60_000);
}
let groups = [], group, section, data, pending, locked = false;
const message = text => { if (!locked) $('message').textContent = text; };
const notify = state => window.parent.postMessage(state, host);

function clear() {
  pending?.abort();
  pending = edits = data = undefined;
  $('view').replaceChildren();
  message('');
}
function leave(next) {
  if (!edits?.dirty()) return next();
  const dialog = el('dialog');
  dialog.setAttribute('aria-label', t('Thay đổi chưa lưu', 'Unsaved changes'));
  const stay = el('button', t('Ở lại', 'Stay'));
  const discard = el('button', t('Bỏ phần sửa và rời đi', 'Discard and leave'));
  stay.onclick = () => dialog.close();
  discard.onclick = () => { dialog.close(); next(); };
  dialog.onclose = () => dialog.remove();
  dialog.append(el('p', t('Phần chưa lưu trên máy sẽ mất. Kiểm tra nhật ký nếu đã gửi yêu cầu.',
    'Local changes will be lost. Check history for any submitted requests.')), stay, discard);
  document.body.append(dialog);
  dialog.showModal();
}
function lock() {
  if (locked) return;
  clear();
  locked = true;
  clearTimeout(idleTimer);
  clearTimeout(absoluteTimer);
  groups = [];
  group = section = undefined;
  document.body.replaceChildren(el('p', t('Đã khóa. Vui lòng xác thực lại.', 'Locked. Authenticate again.')));
  notify('close');
}
function render() {
  const view = $('view');
  view.replaceChildren();
  if (!data) return;
  view.append(el('h2', group.label + ' · ' + label(section)), el('p', t('Giờ thiết bị · ', 'Device time · ') + when(data.at)));
  status(section, data, view, (key, show) =>
    execute({action:'inspect', group:group.id, section:'sources', key, context:data.context}, show));
  const grid = el('div', undefined, 'grid');
  if (section === 'audit') {
    for (const event of data.events.filter(e => e.items?.length)) {
      const details = el('details');
      details.append(el('summary', when(event.at) + ' · ' + label(event.action) + ' · ' + label(event.section)));
      for (const item of event.items)
        details.append(el('p', title(item.key) + ' · ' + outcome(item) + ' · v' + item.rev));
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
  $('read').disabled = !group || !section || !!pending;
  $('read').textContent = data ? t('Làm mới', 'Refresh') : t('Xem mục', 'View section');
  $('groups-load').disabled = !!pending;
  $('permissions').textContent = group ? t('Quyền · ', 'Access · ') + group.permissions.map(label).join(' · ') : '';
}
function options() {
  $('groups').replaceChildren(new Option(t('Chọn nhóm', 'Choose group'), ''), ...groups.map(g => new Option(g.label, g.id)));
  $('groups').value = group?.id ?? '';
  const allowed = sections.filter(key => key !== 'profile' || group?.permissions.includes('content'));
  $('sections').replaceChildren(new Option(t('Chọn mục', 'Choose section'), ''), ...allowed.map(key => new Option(label(key), key)));
  $('sections').disabled = !group;
  $('sections').value = section ?? '';
  refresh();
}
function translate() {
  $('lang').textContent = t('English', 'Tiếng Việt');
  $('theme').textContent = root.dataset.theme === 'dark' ? t('Sáng', 'Light') : t('Tối', 'Dark');
  $('close').textContent = t('Đóng', 'Close');
  $('scope-title').textContent = t('Chọn phạm vi', 'Choose a workspace');
  $('environment').textContent = t('QUẢN TRỊ · CỤC BỘ', 'ADMIN · LOCAL');
  $('instructions').textContent = t('Chỉ đọc nhóm và mục bạn yêu cầu. Chuyển sang thẻ trình duyệt khác sẽ khóa màn hình.',
    'Only the requested group and section are read. Switching browser tabs locks this screen.');
  $('groups-load').textContent = t('Xem nhóm được cấp quyền', 'View authorized groups');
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
    const response = await fetch('/action', {
      method: 'POST', cache: 'no-store', credentials: 'same-origin', redirect: 'error',
      referrerPolicy: 'no-referrer', headers: {'Content-Type':'application/json','X-Intent':'interact'},
      body: JSON.stringify(body), signal: request.signal
    });
    if (request !== pending) return;
    if ([401, 403, 404].includes(response.status)) return lock();
    if ([400,409,413,415,422,429].includes(response.status)) {
      message(response.status === 409
        ? t('Dữ liệu hoặc tác động đã đổi. Hãy so sánh lại trước khi gửi.', 'Data or impact changed. Compare again before submitting.')
        : response.status === 429 ? t('Đã đến giới hạn. Thử lại sau.', 'Rate limit reached. Try later.')
        : t('Kiểm tra định dạng, độ dài và loại bỏ thông tin bí mật.', 'Check the data format and length. Remove any secrets.'));
      return 'refused';
    }
    if (response.status === 503) return lock();
    if (response.status !== 200) throw new Error();
    const result = await response.json();
    if (request !== pending) return;
    message('');
    armIdle();
    done(result);
    return true;
  } catch {
    if (request === pending) message(t('Không xác minh được kết quả. Kiểm tra nhật ký trước khi thử lại.', 'Could not verify the result. Check history before retrying.'));
  } finally {
    if (request === pending) {
      pending = undefined;
      refresh();
    }
  }
}
$('groups-load').onclick = () => execute({action:'groups'}, result => {
  groups = result.groups;
  if (!groups.length) return message(t('Chưa có nhóm được cấp quyền.', 'No authorized groups.'));
  group = groups.length === 1 ? groups[0] : undefined;
  $('groups-load').hidden = true;
  $('selectors').hidden = false;
  options();
  $(group ? 'sections' : 'groups').focus();
});
$('groups').onchange = event => {
  const next = groups.find(g => g.id === event.target.value);
  $('groups').value = group?.id ?? '';
  leave(() => {
    clear();
    group = next;
    section = undefined;
    options();
  });
};
$('sections').onchange = event => {
  const next = event.target.value;
  $('sections').value = section ?? '';
  leave(() => {
    clear();
    section = next;
    options();
  });
};
$('read').onclick = () => leave(() => {
  clear();
  execute({action:'read',group:group.id,section}, result => {
    data = result;
    edits = editor({group, section, data, execute, message, render});
    render();
  });
});
$('lang').onclick = () => {
  root.lang = t('en', 'vi');
  translate();
  render();
};
$('theme').onclick = () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  translate();
};
$('close').onclick = () => leave(lock);
window.addEventListener('pagehide', lock);
window.addEventListener('pageshow', e => { if (e.persisted) lock(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) lock(); });
if (window.parent === window || document.hidden) lock();
else {
  root.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  translate();
  armIdle();
  absoluteTimer = setTimeout(lock, 8 * 60 * 60_000);
  notify('ready');
}
