import { api, errorCopy } from '../../core/api.js';
import { message, setText } from '../../core/i18n.js';
import { authErrorField, clearAuthFieldError, showAuthFieldError } from './field-error.js';

export function mountRecovery(root, { verify, pending, account, onComplete }) {
  const request = root.querySelector('#recovery-request-form');
  if (!request) return;
  const confirm = root.querySelector('#recovery-confirm-form');
  const notice = root.querySelector('#recovery-notice');
  const send = request.querySelector('[data-recovery-send]');
  const countdown = request.querySelector('[data-recovery-countdown]');
  const edit = request.querySelector('[data-recovery-edit]');
  const useCode = request.querySelector('[data-recovery-use-code]');
  const email = request.elements.namedItem('email');
  const code = confirm.elements.namedItem('code');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const endpoint = verify ? `/auth/verify-email${pending ? '/pending' : ''}` : '/auth/recover';
  let retryAt = Date.now() + (pending?.retryAfter || 0) * 1000;
  let timer;
  let submitting;

  const active = () => !signal.aborted && request.isConnected;
  const summary = form => form.querySelector('.auth-inline-error');
  function updateSend() {
    clearTimeout(timer);
    const seconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
    send.disabled = Boolean(submitting || seconds);
    countdown.hidden = send.hidden || !seconds;
    if (seconds && !send.hidden) {
      setText(countdown, message('auth.recovery.sendIn', { seconds }));
      timer = setTimeout(updateSend, 1000);
    }
  }

  function enterCode() {
    if (!confirm.hidden) return;
    confirm.elements.email.value = email.value.trim();
    email.readOnly = true;
    useCode.hidden = true;
    edit.hidden = false;
    confirm.hidden = false;
    code.focus();
  }

  function clearErrors(form) {
    summary(form).hidden = true;
    clearAuthFieldError(form);
  }

  for (const form of [request, confirm]) {
    form.addEventListener('input', event => {
      if (event.target.dataset.authApiInvalid) clearAuthFieldError(form);
      summary(form).hidden = true;
    }, { signal });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const requestCode = form === request;
      if (submitting || (requestCode && (send.hidden || send.disabled))) return;
      clearErrors(form);
      const data = Object.fromEntries(new FormData(form));
      if (requestCode && email) data.email = email.value.trim();
      if (pending) data.context = pending.context;
      else if (verify) data.account = account;
      const submit = form.querySelector('button[type="submit"]');
      submitting = form;
      form.setAttribute('aria-busy', 'true');
      submit.disabled = true;
      if (email) email.readOnly = true;
      if (edit) edit.disabled = true;
      if (useCode) useCode.disabled = true;
      updateSend();
      setText(notice, message(requestCode ? 'auth.recovery.requesting' : 'auth.recovery.confirming'));
      try {
        const result = await api.post(`${endpoint}/${requestCode ? 'request' : 'confirm'}`, data, { signal });
        if (!active()) return;
        if (!requestCode) {
          if (!result.user) throw new Error('');
          await onComplete(result.user);
          return;
        }
        retryAt = Date.now() + (verify ? (result.retryAfter || 0) : 60) * 1000;
        setText(send, message('auth.recovery.resend'));
        root.querySelector('.recovery-delivery')?.remove();
        setText(notice, message(result.deliveryFailed ? 'auth.recovery.deliveryIssue'
          : verify ? 'auth.verify.checkMail' : 'auth.recovery.checkMail'));
        if (!verify) enterCode();
      } catch (error) {
        if (!active()) return;
        const copy = errorCopy(error, message('system.error.submit'));
        if (requestCode && confirm.contains(root.ownerDocument.activeElement)) {
          setText(notice, copy);
          return;
        }
        setText(notice, '');
        if (!showAuthFieldError(form, authErrorField(error), copy)) {
          const display = summary(form);
          setText(display, copy);
          display.hidden = false;
          display.focus();
        }
      } finally {
        if (active()) {
          submitting = null;
          form.removeAttribute('aria-busy');
          submit.disabled = false;
          if (email) email.readOnly = !confirm.hidden;
          if (edit) edit.disabled = false;
          if (useCode) useCode.disabled = false;
          updateSend();
        }
      }
    }, { signal });
  }

  useCode?.addEventListener('click', () => {
    if (request.reportValidity()) {
      clearErrors(request);
      setText(notice, '');
      enterCode();
    }
  }, { signal });
  edit?.addEventListener('click', () => {
    confirm.reset();
    clearErrors(confirm);
    clearErrors(request);
    confirm.hidden = true;
    edit.hidden = true;
    useCode.hidden = false;
    email.readOnly = false;
    retryAt = 0;
    setText(send, message('auth.recovery.send'));
    setText(notice, '');
    updateSend();
    email.focus();
  }, { signal });
  if (pending?.codeActive || pending?.retryAfter) setText(send, message('auth.recovery.resend'));
  updateSend();
  return { dispose() { lifetime.abort(); clearTimeout(timer); confirm.reset(); } };
}
