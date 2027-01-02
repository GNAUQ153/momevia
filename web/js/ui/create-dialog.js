import { attr, text } from '../core/i18n.js';
import { escapeHtml as e } from '../core/api.js';
import { icon } from './icons.js';
import { vi } from '../shared/locale.js';
import { renderPurposeArt } from '../shared/marketing/home-sections.js';

// Popup "Bạn muốn trao gửi điều gì?": mở khi bấm Tạo thiệp ngay, Tạo thiết kế mới hoặc Dùng bộ này,
// thay vì chuyển sang trang chọn loại thiệp. Chọn xong đi thẳng vào Studio với đúng loại (và bộ thiết kế).
// Cùng thứ tự với trang chọn loại thiệp: thiệp chúc (tông hồng) rồi thiệp mời (tông xanh).
const MODES = ['greeting', 'invitation'];
const SET_PATTERN = /^[a-z0-9][a-z0-9_-]{0,79}$/;

// Link vào Studio cần hỏi loại thiệp: /design/new (không có ?type) và "Dùng bộ này" (?selectedSet=).
export function createTarget(link) {
  // Link trong một hộp thoại khác (vd. hộp chọn có xem trước ở trang chủ) giữ nguyên hành vi của hộp đó.
  if (!link?.matches?.('a[href]') || link.closest('dialog')) return null;
  const url = new URL(link.getAttribute('href'), location.origin);
  if (url.origin !== location.origin || url.pathname !== '/design/new' || url.searchParams.has('type')) return null;
  const set = url.searchParams.get('selectedSet');
  if (set !== null && !SET_PATTERN.test(set)) return null;
  return { set };
}

export function createHref(mode, set) {
  const params = new URLSearchParams(set ? { selectedSet: set, type: mode } : { type: mode });
  return '/design/new?' + params;
}

// Admin tạo mẫu: vào Studio mẫu (mã mới) đúng loại thiệp; nút cuối là Xuất bản mẫu, không gửi thiệp.
// set: bộ thiết kế đã chọn ở Khám phá, mẫu mới dựng sẵn từ bộ đó.
export function templateHref(mode, set = null, id = globalThis.crypto.randomUUID()) {
  const params = new URLSearchParams({ kind: 'set', type: mode, ...(set ? { from: set } : {}) });
  return '/admin/studio-catalog/set/' + encodeURIComponent(id) + '/new?' + params;
}

/** Đường dẫn tạo thiệp có sẵn loại (/design/new?type=…) đổi sang Studio mẫu cho admin; thiếu loại thì trả null. */
export function templateRedirect(search) {
  const params = new URLSearchParams(search);
  const mode = params.get('type'), set = params.get('selectedSet');
  return MODES.includes(mode) ? templateHref(mode, SET_PATTERN.test(set ?? '') ? set : null) : null;
}

// Admin được hỏi tạo mẫu nào; người gửi được hỏi gửi thiệp nào. mountCreateDialog gắn cách nhận biết admin.
let templateAudience = () => false;

// Người gửi thấy lời mời gửi thiệp; admin thấy tên loại và gợi ý bắt đầu mẫu trắng (truyền title/hint riêng).
function choiceMarkup(mode, href, action, copy = {}) {
  const kind = mode === 'invitation' ? 'invite' : 'greet';
  const title = copy.title ?? `home.landing.${kind}Title`;
  const hint = copy.hint ?? `home.landing.${kind}Lead`;
  return `<a class="create-choice create-choice--${mode} landing-purpose--${kind}" data-mode="${mode}" href="${e(href)}" data-link>
    ${renderPurposeArt(mode)}
    <strong>${text(title)}</strong>
    <span class="create-choice__hint">${text(hint)}</span>
    <span class="create-choice__go">${text(action)} ${icon('arrow', 18)}</span>
  </a>`;
}

function templateMarkup(set, localizedName) {
  const choices = MODES.map(mode => choiceMarkup(mode, templateHref(mode, set),
    'admin.studioCatalog.createDialog.start',
    { title: `home.openMe.${mode}`, hint: `admin.studioCatalog.createDialog.${mode}Hint` })).join('');
  return `<div class="create-dialog__heading">
      <div>
        <span class="create-dialog__kicker">${icon('crown', 15)} ${text('admin.studioCatalog.createDialog.kicker')}</span>
        <h2 id="create-dialog-title">${text('admin.studioCatalog.createDialog.title')}</h2>
      </div>
      <button type="button" class="icon-button" data-create-dialog-close ${attr('aria-label', 'common.actions.close')}>${icon('close', 22)}</button>
    </div>
    <p class="create-dialog__lead">${set
    ? text('cardStudio.chooser.set', { set: setLabel(set, localizedName) })
    : text('admin.studioCatalog.createDialog.lead')}</p>
    <div class="create-dialog__choices">${choices}</div>
    <a class="create-dialog__more" href="/admin/studio-catalog?kind=set" data-link>${icon('layers', 18)} ${text('admin.studioCatalog.createDialog.manage')} ${icon('arrow', 16)}</a>`;
}

function setLabel(set, localizedName) {
  const nameKey = 'cardStudio.template.' + set + '.name';
  return localizedName || (Object.hasOwn(vi, nameKey) ? { format: 'message', key: nameKey } : set);
}

function markup(set, localizedName) {
  const choices = MODES.map(mode => choiceMarkup(mode, createHref(mode, set),
    set ? 'designSets.use' : 'home.openMe.start')).join('');
  return `<div class="create-dialog__heading">
      <h2 id="create-dialog-title">${text('home.openMe.choose')}</h2>
      <button type="button" class="icon-button" data-create-dialog-close ${attr('aria-label', 'common.actions.close')}>${icon('close', 22)}</button>
    </div>
    <p class="create-dialog__lead">${set
    ? text('cardStudio.chooser.set', { set: setLabel(set, localizedName) })
    : text('home.openMe.chooseHint')}</p>
    <div class="create-dialog__choices">${choices}</div>
    ${set ? '' : `<a class="create-dialog__more" href="/explore" data-link>${icon('layers', 18)} ${text('home.openMe.blankExplore')} ${icon('arrow', 16)}</a>`}`;
}

let dialog = null;
let opener = null;

/**
 * Mở popup chọn loại thiệp; mọi nút tạo thiệp (kể cả Hero trang chủ) dùng chung hộp này.
 * Admin luôn thấy bản "Tạo mẫu thiệp mới" dẫn vào Studio mẫu, kể cả khi đã chọn một bộ thiết kế.
 */
export function openCreateDialog(source = null, set = null, { template = templateAudience() } = {}) {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'create-dialog';
    dialog.dataset.createDialog = '';
    dialog.setAttribute('aria-labelledby', 'create-dialog-title');
    dialog.addEventListener('click', event => {
      // Bấm ra ngoài hộp (vào nền mờ) hoặc nút đóng để đóng; chọn loại thì đóng rồi để router điều hướng.
      if (event.target === dialog || event.target.closest('[data-create-dialog-close]')) dialog.close();
      else if (event.target.closest('a[data-link]')) dialog.close();
    });
    dialog.addEventListener('close', () => { if (opener?.isConnected) opener.focus(); });
  }
  if (!dialog.isConnected) document.body.append(dialog);
  if (dialog.open) return;
  opener = source;
  dialog.classList.toggle('create-dialog--template', template);
  dialog.innerHTML = (template ? templateMarkup : markup)(set, source?.dataset?.designSetName);
  dialog.showModal();
  dialog.querySelector('.create-choice')?.focus();
}

/** Đóng popup nếu đang mở (vd. khi rời trang chủ). */
export function closeCreateDialog() {
  if (dialog?.open) dialog.close();
}

/** Gắn một lần cho cả ứng dụng; bắt click ở pha capture để chạy trước bộ điều hướng data-link. */
export function mountCreateDialog(root = document, { isAdmin = () => false } = {}) {
  templateAudience = isAdmin;
  root.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    const target = createTarget(link);
    if (!target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openCreateDialog(link, target.set);
  }, true);
}
