// Hộp thoại xác nhận trước khi lưu hoặc gửi: tóm tắt điều sẽ xảy ra để người dùng xem lại rồi mới bấm đồng ý.
// Trả về true khi xác nhận; Esc, bấm ra ngoài hoặc nút huỷ trả về false.
import { escapeHtml as e } from '../core/api.js';
import { t } from '../core/i18n.js';
import { icon } from './icons.js';

// rows: [[nhãn, giá trị cũ, giá trị mới]] hoặc [[nhãn, giá trị]]; mọi chuỗi là văn bản thường, được escape ở đây.
export function confirmDialog({ title, lead = '', rows = [], note = '', confirmLabel, cancelLabel = t('admin.confirm.cancel'), tone = 'default', iconName = 'check-circle' }) {
  return new Promise(resolve => {
    const dialog = globalThis.document.createElement('dialog');
    dialog.className = `confirm-dialog confirm-dialog--${tone}`;
    dialog.setAttribute('aria-labelledby', 'confirm-dialog-title');
    const list = rows.length ? `<dl class="confirm-dialog__rows">${rows.map(([label, before, after]) => `<div>
        <dt>${e(label)}</dt>
        <dd>${after === undefined ? e(before) : `<s>${e(before)}</s> ${icon('arrow', 14)} <strong>${e(after)}</strong>`}</dd>
      </div>`).join('')}</dl>` : '';
    dialog.innerHTML = `<form method="dialog" class="confirm-dialog__body">
        <span class="confirm-dialog__icon" aria-hidden="true">${icon(iconName, 22)}</span>
        <h2 id="confirm-dialog-title">${e(title)}</h2>
        ${lead ? `<p class="confirm-dialog__lead">${e(lead)}</p>` : ''}
        ${list}
        ${note ? `<p class="confirm-dialog__note">${e(note)}</p>` : ''}
        <div class="confirm-dialog__actions">
          <button type="submit" value="cancel" class="btn btn--outline">${e(cancelLabel)}</button>
          <button type="submit" value="ok" class="btn ${tone === 'danger' ? 'btn--danger' : 'btn--dark'}" data-confirm-ok>${e(confirmLabel)}</button>
        </div>
      </form>`;
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close('cancel'); });
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok');
      dialog.remove();
    });
    globalThis.document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('[data-confirm-ok]').focus();
  });
}
