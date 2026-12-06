import { message, setText, text } from '../../core/i18n.js';
import { isRsvpStatus } from '../../shared/rsvp.js';
import { buttonMarkup, fieldMarkup, inputMarkup, textareaMarkup } from '../../ui/controls.js';
import { validRecipientName } from '../../shared/recipient-naming.js';

import { escapeHtml } from '../../core/api.js';

// Chỉ dùng mã nhận hiện có trong URL API; không lưu hoặc chia sẻ thông tin khách khác.
// Biểu mẫu gồm tên khách mời (theo lượt nhận), lời nhắn ngắn và hai nút: Không thể tham dự, Xác nhận tham dự.
// Bấm nút là gửi ngay lựa chọn đó; khách bấm nút còn lại để đổi ý trước giờ sự kiện.
// Thứ tự hai nút trên thiệp; "Chưa quyết định" vẫn hợp lệ ở máy chủ cho phản hồi cũ nhưng không còn nút riêng.
const CHOICES = Object.freeze(['declined', 'attending']);

export function mountRsvp(host, initial, { submit, signal, onClosed, eventAt, recipientName = '', collectName = false }) {
  let state = initial, saving = false, timer;
  const cutoff = Date.parse(eventAt);
  const closed = () => !state.canRespond || Date.now() >= cutoff;
  host.innerHTML = `<section class="rsvp-panel" aria-labelledby="rsvp-heading">
    <h2 id="rsvp-heading" tabindex="-1">${text('rsvp.title')}</h2>
    <p>${text('rsvp.hint')}</p>
    <p data-rsvp-current role="status"></p>
    <form data-rsvp-form>
      ${collectName ? fieldMarkup(text('gift.reply.name'), inputMarkup({ name: 'guestName', value: recipientName, maxlength: 60, autocomplete: 'name', required: true }))
        : recipientName ? `<p class="rsvp-panel__guest">${text('rsvp.guest')} <strong>${escapeHtml(recipientName)}</strong></p>` : ''}
      ${fieldMarkup(text('rsvp.note'), textareaMarkup({ name: 'note', maxlength: 140, rows: 3 }))}
      <div class="rsvp-panel__choices">
        ${CHOICES.map(status => buttonMarkup({ class: status === 'attending' ? 'btn' : 'btn btn--outline',
          type: 'submit', name: 'status', value: status, 'aria-pressed': 'false' }, text(`rsvp.answer.${status}`))).join('')}
      </div>
      <p data-rsvp-feedback role="status"></p>
    </form>
  </section>`;
  const form = host.querySelector('form');
  const choices = [...form.querySelectorAll('button[name="status"]')];
  const note = form.elements.note;
  const name = form.elements.guestName;
  const current = host.querySelector('[data-rsvp-current]');
  const feedback = host.querySelector('[data-rsvp-feedback]');
  // Dùng key riêng để trạng thái luôn được dịch đúng khi đổi VI/EN.
  function messageStatus(status) { return isRsvpStatus(status) ? status : 'unanswered'; }
  function renderCurrent() {
    setText(current, message(`rsvp.status.${messageStatus(state.status)}`));
    note.disabled = saving || closed();
    if (name) name.disabled = note.disabled;
    for (const choice of choices) choice.disabled = note.disabled;
    if (closed()) {
      setText(feedback, message('rsvp.closed'));
    }
  }
  // Giữ form hiển thị khi đóng để người nhận biết vì sao không còn thao tác được.
  function refresh() {
    for (const choice of choices) choice.setAttribute('aria-pressed', String(choice.value === state.status));
    if (typeof state.note === 'string' && document.activeElement !== note) note.value = state.note;
    renderCurrent();
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (closed()) return renderCurrent();
    const status = event.submitter?.value;
    if (saving || !isRsvpStatus(status)) return;
    if (name && !validRecipientName(name.value)) {
      setText(feedback, message('recipient.error.name'));
      name.focus();
      return;
    }
    saving = true;
    for (const choice of choices) choice.disabled = true;
    setText(feedback, message('rsvp.saving'));
    try {
      state = await submit(status, note.value.trim(), name?.value.trim());
      if (signal.aborted || !host.isConnected) return;
      refresh();
      if (!closed()) setText(feedback, message('rsvp.saved'));
    } catch (error) {
      if (signal.aborted || !host.isConnected) return;
      onClosed(error);
      if (error.status === 409 && !signal.aborted) {
        state = { ...state, canRespond: false };
        refresh();
      } else if (!signal.aborted) setText(feedback, error.translation || message('rsvp.error.save'));
    } finally {
      saving = false;
      if (!signal.aborted && host.isConnected) renderCurrent();
    }
  }, { signal });
  const tick = () => {
    renderCurrent();
    const remaining = cutoff - Date.now();
    if (!closed() && remaining > 0) timer = setTimeout(tick, Math.min(remaining, 60000));
  };
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  refresh();
  tick();
}
