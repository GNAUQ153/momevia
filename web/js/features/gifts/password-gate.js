import { message, setText, text } from '../../core/i18n.js';
import { buttonMarkup, fieldMarkup, inputMarkup } from '../../ui/controls.js';

export function openGiftPasswordGate(main, { unlock, signal }) {
  signal.throwIfAborted();
  main.innerHTML = `<section class="recipient-name-page"><div class="recipient-name-card">
    <form data-gift-password>
      <h1 tabindex="-1">${text('gift.password.required')}</h1>
      ${fieldMarkup(text('gift.password.label'), inputMarkup({ type: 'password', name: 'giftPassword', required: true,
        autocomplete: 'off', 'aria-describedby': 'gift-password-error' }))}
      <p id="gift-password-error" class="recipient-field-error" role="alert"></p>
      ${buttonMarkup({ class: 'btn btn--dark btn--wide', type: 'submit' }, text('gift.password.open'))}
    </form>
  </div></section>`;
  main.querySelector('h1').focus({ preventScroll: true });
  const form = main.querySelector('form');
  const input = form.elements.giftPassword;
  const button = form.querySelector('button');
  const feedback = form.querySelector('[role="alert"]');

  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      input.readOnly = true;
      input.removeAttribute('aria-invalid');
      setText(feedback, '');
      try {
        const gift = await unlock(input.value);
        input.value = '';
        resolve(gift);
      } catch (error) {
        if (signal.aborted) return;
        // Revoked, expired or invalid invitations go back to the route's usual error page.
        if (error.status === 404 || error.status === 410 || error.messageKey === 'errors.gift.permission'
          || error.messageKey === 'recipient.error.receipt') return reject(error);
        const blockedCookie = error.code === 'GIFT_PASSWORD_REQUIRED';
        setText(feedback, blockedCookie ? message('gift.password.cookies') : error.translation || message('errors.requestFailed'));
        button.disabled = false;
        input.readOnly = false;
        if (error.messageKey === 'gift.password.wrong') {
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          input.select();
        }
      }
    }, { signal });
  });
}
