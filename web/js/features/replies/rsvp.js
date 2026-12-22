import { message, setText, text } from '../../core/i18n.js';
import { isRsvpStatus } from '../../shared/delivery/rsvp.js';
import { buttonMarkup, fieldMarkup, inputMarkup, textareaMarkup } from '../../ui/controls.js';
import { validRecipientName } from '../../shared/delivery/recipient-naming.js';

import { icon } from '../../ui/studio-icons.js';
import { decorateReplyCard, replyCopy, showReplySent } from './reply-card.js';
import { escapeHtml } from '../../core/api.js';

// Chỉ dùng mã nhận hiện có trong URL API; không lưu hoặc chia sẻ thông tin khách khác.
const CHOICES = Object.freeze(['attending', 'tentative', 'declined']);
const SYMBOLS = { attending: 'check', tentative: 'question', declined: 'close' };

export function mountRsvp(host, initial, { submit, signal, onClosed, eventAt, recipientName = '', collectName = false, config }) {
  let state = initial, saving = false, timer, selected = initial.status;
  const copy = (key, fallback) => {
    const custom = replyCopy(config, key, '');
    return custom ? escapeHtml(custom) : fallback();
  };
  const cutoff = Date.parse(eventAt);
  const closed = () => !state.canRespond || Date.now() >= cutoff;
  host.innerHTML = `<section class="rsvp-panel" aria-labelledby="rsvp-heading">
    <h2 id="rsvp-heading" tabindex="-1">${copy('title', () => text('gift.reply.title'))}</h2>
    <p>${copy('intro', () => text('cardStudio.replyCard.inviteIntro'))}</p>
    <p data-rsvp-current role="status"></p>
    <form data-rsvp-form>
      ${collectName ? fieldMarkup(copy('name', () => text('gift.reply.name')), inputMarkup({ name: 'guestName', value: recipientName, maxlength: 60, autocomplete: 'name', required: true }))
        : recipientName ? `<p class="rsvp-panel__guest">${text('rsvp.guest')} <strong>${escapeHtml(recipientName)}</strong></p>` : ''}
      <fieldset class="reply-card__attendance">
        <legend>${text('cardStudio.replyCard.attendance')}</legend>
        <div class="rsvp-panel__choices">
        ${CHOICES.map(status => buttonMarkup({ class: 'btn reply-card__choice',
          type: 'button', name: 'status', value: status, 'aria-pressed': 'false' }, copy(status, () => text(`rsvp.answer.${status}`)))).join('')}
        </div>
      </fieldset>
      ${fieldMarkup(copy('note', () => text('rsvp.note')), textareaMarkup({ name: 'note', maxlength: 140, rows: 3 }))}
      ${buttonMarkup({ class: 'btn reply-card__submit', type: 'submit' }, copy('send', () => text('cardStudio.replyCard.sendRsvp')))}
      <p data-rsvp-feedback role="status"></p>
    </form>
  </section>`;
  const form = host.querySelector('form');
  const choices = [...form.querySelectorAll('button[name="status"]')];
  const sendButton = form.querySelector('button[type="submit"]');
  decorateReplyCard(host.querySelector('.rsvp-panel'), config);
  for (const choice of choices) {
    choice.prepend(icon(SYMBOLS[choice.value], 17));
    choice.addEventListener('click', () => {
      selected = choice.value;
      feedback.classList.remove('reply-card__sent');
      feedback.replaceChildren();
      renderCurrent();
    }, { signal });
  }
  const note = form.elements.note;
  const name = form.elements.guestName;
  const current = host.querySelector('[data-rsvp-current]');
  const feedback = host.querySelector('[data-rsvp-feedback]');
  // Dùng key riêng để trạng thái luôn được dịch đúng khi đổi VI/EN.
  function messageStatus(status) { return isRsvpStatus(status) ? status : 'unanswered'; }
  function renderCurrent() {
    const status = messageStatus(state.status);
    current.hidden = status === 'unanswered';
    if (!current.hidden) {
      const saved = { format: 'message', key: `rsvp.status.${status}` };
      setText(current, selected === state.status ? message('rsvp.savedStatus', { saved })
        : message('rsvp.changing', { saved, choice: { format: 'message', key: `rsvp.status.${selected}` } }));
    }
    note.disabled = saving || closed();
    if (name) name.disabled = note.disabled;
    sendButton.disabled = note.disabled || !isRsvpStatus(selected);
    for (const choice of choices) {
      choice.disabled = note.disabled;
      choice.setAttribute('aria-pressed', String(choice.value === selected));
    }
    if (closed()) {
      setText(feedback, message('rsvp.closed'));
    }
  }
  // Giữ form hiển thị khi đóng để người nhận biết vì sao không còn thao tác được.
  function refresh() {
    selected = state.status;
    if (typeof state.note === 'string' && document.activeElement !== note) note.value = state.note;
    renderCurrent();
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (closed()) return renderCurrent();
    const status = selected;
    if (saving || !isRsvpStatus(status)) return;
    if (name && !validRecipientName(name.value)) {
      setText(feedback, message('recipient.error.name'));
      name.focus();
      return;
    }
    saving = true;
    renderCurrent();
    feedback.classList.remove('reply-card__sent');
    setText(feedback, message('rsvp.saving'));
    try {
      state = await submit(status, note.value.trim(), name?.value.trim());
      if (signal.aborted || !host.isConnected) return;
      refresh();
      showReplySent(feedback);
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
