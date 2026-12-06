import { attr, text } from '../core/i18n.js';
import { escapeHtml as e } from '../core/api.js';
import { icon } from './icons.js';
import { vi } from '../shared/locale.js';

// Popup "Bạn muốn trao gửi điều gì?": mở khi bấm Tạo thiệp ngay, Tạo thiết kế mới hoặc Dùng bộ này,
// thay vì chuyển sang trang chọn loại thiệp. Chọn xong đi thẳng vào Studio với đúng loại (và bộ thiết kế).
// Cùng thứ tự với trang chọn loại thiệp: thiệp chúc (tông hồng) rồi thiệp mời (tông xanh).
const MODES = ['greeting', 'invitation'];
// Minh họa phong thư của từng loại (cùng ảnh với menu Thiệp chúc/Thiệp mời trên thanh điều hướng).
const ART = { greeting: 'cherry-post', invitation: 'editorial-noir' };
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

function markup(set, localizedName) {
  const nameKey = 'cardStudio.template.' + set + '.name';
  const name = localizedName || (Object.hasOwn(vi, nameKey) ? { format: 'message', key: nameKey } : set);
  // Ô minh họa: phong thư đang mở để thấy tấm thiệp bên trong; rê chuột/focus thì phong thư nhấc lên, nghiêng nhẹ.
  const art = mode => `<span class="create-choice__stage" aria-hidden="true">
        <img class="create-choice__art" src="/assets/card-studio/occasion-art/${ART[mode]}-open.webp" alt="" width="550" height="510" decoding="async" />
        <span class="create-choice__icon">${icon(mode === 'invitation' ? 'calendar' : 'heart', 20)}</span>
      </span>`;
  const choices = MODES.map(mode => `<a class="create-choice create-choice--${mode}" data-mode="${mode}" href="${e(createHref(mode, set))}" data-link>
      ${art(mode)}
      <strong>${text(`home.openMe.${mode}`)}</strong>
      <span class="create-choice__hint">${text(`home.openMe.${mode}Hint`)}</span>
      <span class="create-choice__go">${text(set ? 'designSets.use' : 'home.openMe.start')} ${icon('arrow', 18)}</span>
    </a>`).join('');
  return `<div class="create-dialog__heading">
      <h2 id="create-dialog-title">${text('home.openMe.choose')}</h2>
      <button type="button" class="icon-button" data-create-dialog-close ${attr('aria-label', 'common.actions.close')}>${icon('close', 22)}</button>
    </div>
    <p class="create-dialog__lead">${set
    ? text('cardStudio.chooser.set', { set: name })
    : text('home.openMe.chooseHint')}</p>
    <div class="create-dialog__choices">${choices}</div>
    ${set ? '' : `<a class="create-dialog__more" href="/explore" data-link>${icon('layers', 18)} ${text('home.openMe.blankExplore')} ${icon('arrow', 16)}</a>`}`;
}

let dialog = null;
let opener = null;

/** Mở popup chọn loại thiệp; mọi nút tạo thiệp (kể cả Hero trang chủ) dùng chung hộp này. */
export function openCreateDialog(source = null, set = null) {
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
  dialog.innerHTML = markup(set, source?.dataset?.designSetName);
  dialog.showModal();
  dialog.querySelector('.create-choice')?.focus();
}

/** Đóng popup nếu đang mở (vd. khi rời trang chủ). */
export function closeCreateDialog() {
  if (dialog?.open) dialog.close();
}

/** Gắn một lần cho cả ứng dụng; bắt click ở pha capture để chạy trước bộ điều hướng data-link. */
export function mountCreateDialog(root = document) {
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
