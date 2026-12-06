import { message, setText, text } from '../../core/i18n.js';
import { buttonMarkup, inputMarkup } from '../../ui/controls.js';
import { icon } from '../../ui/icons.js';
import { authErrorField, clearAuthFieldError, showAuthFieldError } from '../auth/field-error.js';

// Mật khẩu chỉ tồn tại trong form và request; không lưu vào state ứng dụng hoặc storage.
export function mountPasswordChange(host, { api, isCurrent = () => true }) {
  const lifetime = new host.ownerDocument.defaultView.AbortController();
  const { signal } = lifetime;
  const active = () => !signal.aborted && isCurrent();
  let pending = false;
  const login = () => `<a class="btn btn--outline" href="/login">${text('shell.pages.login')}</a>`;
  const field = (name, autocomplete, key, toggle) => `<div class="auth-field">
    <label for="password-change-${name}">${text(key)}</label><div class="privacy-password-input">
    ${inputMarkup({ id: 'password-change-' + name, type: 'password', name, autocomplete, maxlength: 128, required: true })}
    ${buttonMarkup({ class: 'btn btn--outline', 'data-action': 'toggle-password', 'aria-controls': 'password-change-' + name,
      'aria-label': message(toggle), 'aria-pressed': 'false' }, icon('eye', 19))}
  </div></div>`;
  host.innerHTML = `<form class="privacy-password-form" id="privacy-password-form" data-password-form method="post" novalidate>
    ${field('currentPassword', 'current-password', 'passwordChange.current', 'auth.password.showCurrent')}
    ${field('password', 'new-password', 'passwordChange.new', 'auth.password.showNew')}
    <p id="password-change-hint">${text('auth.password.hint')}</p>
    ${field('confirmPassword', 'new-password', 'passwordChange.confirm', 'auth.password.showConfirm')}
    <label class="privacy-password-confirm"><input type="checkbox" name="confirmLogout" required>${text('passwordChange.confirmLogout')}</label>
    <p data-password-error tabindex="-1" hidden></p>
    ${buttonMarkup({ type: 'submit', class: 'btn btn--outline' }, text('passwordChange.action'))}
  </form><p role="status" data-password-progress></p>`;
  const form = host.querySelector('[data-password-form]');
  const error = host.querySelector('[data-password-error]');
  const progress = host.querySelector('[data-password-progress]');
  const submit = form.querySelector('[type="submit"]');
  form.elements.password.setAttribute('aria-describedby', 'password-change-hint');
  function setError(key, name) {
    if (showAuthFieldError(form, name, message(key))) return;
    setText(error, message(key));
    error.hidden = false;
    error.focus();
  }
  form.addEventListener('input', event => {
    if (event.target.dataset.authApiInvalid) clearAuthFieldError(form);
    error.hidden = true;
  }, { signal });
  host.addEventListener('submit', async event => {
    if (event.target !== form) return;
    event.preventDefault();
    if (!active() || pending) return;
    const { currentPassword, password, confirmPassword, confirmLogout } = form.elements;
    error.hidden = true;
    clearAuthFieldError(form);
    let key, invalid;
    if (!currentPassword.value) { key = 'errors.auth.currentPassword'; invalid = currentPassword; }
    else if (password.value.length < 8) { key = 'errors.auth.passwordLength'; invalid = password; }
    else if (password.value.length > 128) { key = 'errors.auth.passwordTooLong'; invalid = password; }
    else if (!/[A-Z]/.test(password.value) || !/[0-9]/.test(password.value)) { key = 'errors.auth.passwordComposition'; invalid = password; }
    else if (password.value !== confirmPassword.value) { key = 'auth.password.mismatch'; invalid = confirmPassword; }
    else if (password.value === currentPassword.value) { key = 'errors.auth.passwordUnchanged'; invalid = password; }
    else if (!confirmLogout.checked) { key = 'passwordChange.confirmRequired'; invalid = confirmLogout; }
    if (key) { setError(key, invalid.name); return; }
    const body = { currentPassword: currentPassword.value, password: password.value, confirmPassword: confirmPassword.value, confirmLogout: true };
    pending = true; submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    for (const input of [currentPassword, password, confirmPassword]) input.readOnly = true;
    confirmLogout.disabled = true;
    setText(progress, message('passwordChange.pending'));
    try {
      const result = await api.post('/auth/password/change', body, { signal, cache: 'no-store' });
      if (result?.ok !== true) throw new Error('Invalid password change response');
      if (active()) {
        form.reset();
        host.innerHTML = `<p tabindex="-1" data-password-result>${text('passwordChange.success')}</p>${login()}`;
        host.querySelector('[data-password-result]').focus();
      }
    } catch (err) {
      if (!active()) return;
      if (err.status === 401 || err.status === 409) {
        form.reset();
        const key = err.status === 401 ? 'privacyCenter.sessionExpired' : 'errors.auth.credentialChanged';
        host.innerHTML = `<p tabindex="-1" data-password-result>${text(key)}</p>${login()}`;
        host.querySelector('[data-password-result]').focus();
      } else if (err.status === 400) setError(authErrorField(err) ? err.messageKey : 'passwordChange.rejected', authErrorField(err));
      else if (err.status === 429) setError('errors.auth.attempts');
      else setError('passwordChange.failure');
    } finally {
      body.currentPassword = body.password = body.confirmPassword = '';
      pending = false;
      if (active() && host.contains(form)) {
        submit.disabled = false; form.removeAttribute('aria-busy');
        for (const input of [currentPassword, password, confirmPassword]) input.readOnly = false;
        confirmLogout.disabled = false;
        setText(progress, '');
      }
    }
  }, { signal });
  return { dispose() { lifetime.abort(); form.reset(); host.replaceChildren(); } };
}
