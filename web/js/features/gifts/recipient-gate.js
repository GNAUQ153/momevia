import { message, setText, text, t } from '../../core/i18n.js';
import { buttonMarkup, fieldMarkup, inputMarkup } from '../../ui/controls.js';
import { validRecipientName } from '../../shared/recipient-naming.js';
import { forgetSelfReplyContext, readSelfReplyContext } from './reply-author-store.js';

const keyFor = slug => `momevia:recipient:${slug}`;
function read(slug) { try { return JSON.parse(sessionStorage.getItem(keyFor(slug))) || {}; } catch { return {}; } }
function save(slug, value) { sessionStorage.setItem(keyFor(slug), JSON.stringify(value)); }
export function recipientSession(slug) { return read(slug).token || ''; }
export function rememberRecipientToken(slug, token) {
  try { save(slug, { token }); } catch { /* The current page can still use the token. */ }
}
export function newRecipientToken() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
export async function openRecipientGate(main, { slug, endpoint, api, signal, mountOwn, roster }) {
  main.innerHTML = `<section class="recipient-name-page"><div class="recipient-name-card"><form data-recipient-gate>
    <h1>${text('recipient.gate.title')}</h1>
    ${fieldMarkup(text(roster ? 'delivery.openingName' : 'recipient.gate.label'), inputMarkup({ name: 'cardName', maxlength: 60, required: true, autocomplete: 'off',
      'aria-describedby': 'recipient-name-notice recipient-name-error' }))}
    ${roster?.passwordRequired ? fieldMarkup(text('gift.password.label'), inputMarkup({ type: 'password', name: 'giftPassword', maxlength: 128, autocomplete: 'off' })) : ''}
    <p id="recipient-name-notice">${text(roster ? roster.passwordRequired ? 'delivery.passwordHint' : 'delivery.nameHint' : 'recipient.gate.notice')}</p><p id="recipient-name-error" class="recipient-field-error" role="alert"></p>
    ${buttonMarkup({ class: 'btn btn--dark btn--wide', type: 'submit' }, text('recipient.gate.open'))}
  </form></div></section>`;
  const form = main.querySelector('form'), name = form.elements.cardName, error = form.querySelector('[role="alert"]'), submit = form.querySelector('button');
  const previous = read(slug); name.value = previous.name || '';
  const other = addChangeRecipient(main, slug, () => { name.value = ''; setText(error, ''); name.focus(); });
  mountOwn?.(main.querySelector('.recipient-name-card'));
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (!validRecipientName(name.value)) { setText(error, message('recipient.error.name')); name.setAttribute('aria-invalid', 'true'); name.focus(); return; }
      submit.disabled = true; other.disabled = true; name.readOnly = true; setText(error, ''); name.removeAttribute('aria-invalid');
      // Persist the intent before sending. A lost ACK retries the same receipt.
      const value = name.value.trim().normalize('NFC');
      try {
        if (roster) {
          const { token } = await api.post(endpoint, { name: value, password: form.elements.giftPassword?.value }, { signal });
          rememberRecipientToken(slug, token);
          resolve(token);
          return;
        }
        const pending = read(slug);
        const token = pending.token || newRecipientToken();
        save(slug, { token, name: value });
        await api.post(endpoint, { token, name: value }, { signal });
        const authorContext = readSelfReplyContext(slug);
        if (authorContext && authorContext.receiptToken !== token) forgetSelfReplyContext(slug);
        resolve(token);
      } catch (failure) {
        if (signal.aborted) return;
        setText(error, failure.messageKey ? message(failure.messageKey) : failure.message || t('recipient.error.network'));
        submit.disabled = false; other.disabled = false; name.readOnly = false;
      }
    }, { signal });
  });
}
export function addChangeRecipient(main, slug, reload, { roster = false } = {}) {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'btn btn--outline recipient-change-name';
  setText(button, message('recipient.gate.other'));
  button.addEventListener('click', () => {
    if (!roster && !window.confirm(t('recipient.gate.otherNotice'))) return;
    try { sessionStorage.removeItem(keyFor(slug)); } catch { /* Gate will explain storage failure. */ }
    forgetSelfReplyContext(slug);
    reload();
  });
  main.querySelector(roster ? '.recipient-shell' : '.recipient-preferences')?.append(button);
  return button;
}
