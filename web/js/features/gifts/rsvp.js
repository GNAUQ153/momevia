import { message, setText, text } from '../../core/i18n.js';
import { RSVP_STATUSES, isRsvpStatus } from '../../shared/rsvp.js';

import { escapeHtml } from '../../core/api.js';

// Chỉ dùng mã nhận hiện có trong URL API; không lưu hoặc chia sẻ thông tin khách khác.
// Biểu mẫu gồm tên khách mời (theo lượt nhận), trạng thái tham dự và lời nhắn ngắn.
export function mountRsvp(host, initial, { submit, signal, onClosed, eventAt, recipientName = '' }) {
  let state = initial, saving = false, timer;
  const cutoff = Date.parse(eventAt);
  const closed = () => !state.canRespond || Date.now() >= cutoff;
  host.innerHTML = `<section class="rsvp-panel" aria-labelledby="rsvp-heading">
    <h2 id="rsvp-heading" tabindex="-1">${text('rsvp.title')}</h2>
    <p>${text('rsvp.hint')}</p>
    <p data-rsvp-current role="status"></p>
    <form data-rsvp-form>
      ${recipientName ? `<p class="rsvp-panel__guest">${text('rsvp.guest')} <strong>${escapeHtml(recipientName)}</strong></p>` : ''}
      <label class="field"><span>${text('rsvp.choice')}</span><select name="status" required>
        <option value="">${text('rsvp.choose')}</option>
        ${RSVP_STATUSES.map(status => `<option value="${status}">${text(`rsvp.status.${status}`)}</option>`).join('')}
      </select></label>
      <label class="field"><span>${text('rsvp.note')}</span><textarea name="note" maxlength="140" rows="3"></textarea></label>
      <button class="btn btn--outline" type="submit">${text('rsvp.save')}</button>
      <p data-rsvp-feedback role="status"></p>
    </form>
  </section>`;
  const form = host.querySelector('form');
  const select = form.elements.status;
  const note = form.elements.note;
  const button = form.querySelector('button');
  const current = host.querySelector('[data-rsvp-current]');
  const feedback = host.querySelector('[data-rsvp-feedback]');
  // Dùng key riêng để trạng thái luôn được dịch đúng khi đổi VI/EN.
  function messageStatus(status) { return isRsvpStatus(status) ? status : 'unanswered'; }
  function renderCurrent() {
    setText(current, message(`rsvp.status.${messageStatus(state.status)}`));
    select.disabled = note.disabled = button.disabled = saving || closed();
    if (closed()) {
      setText(feedback, message('rsvp.closed'));
    }
  }
  // Giữ form hiển thị khi đóng để người nhận biết vì sao không còn thao tác được.
  function refresh() {
    select.value = isRsvpStatus(state.status) ? state.status : '';
    if (typeof state.note === 'string' && document.activeElement !== note) note.value = state.note;
    renderCurrent();
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (closed()) return renderCurrent();
    if (saving || !isRsvpStatus(select.value)) return;
    saving = true;
    button.disabled = select.disabled = true;
    setText(feedback, message('rsvp.saving'));
    try {
      state = await submit(select.value, note.value.trim());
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
