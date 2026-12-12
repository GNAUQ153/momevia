import { message, setText } from '../../core/i18n.js';
import { api, errorCopy } from '../../core/api.js';
import { registrationConsent } from '../../shared/registration-consent.js';

// Bước cuối khi đăng ký bằng Google/Zalo: hồ sơ đã có trong cookie tạm, người dùng chỉ xác nhận chính sách.
export function mountOAuthPending(root, { onComplete, onCancel }) {
  const form = root.querySelector('#oauth-complete-form');
  if (!form || form.dataset.oauthPendingMounted === 'true') return;
  form.dataset.oauthPendingMounted = 'true';
  const terms = form.querySelector('#auth-terms');
  const privacy = form.querySelector('#auth-privacy');
  const summary = form.querySelector('.auth-inline-error');
  const submit = form.querySelector('[type=submit]');
  const other = form.querySelector('[data-oauth-other]');
  const progress = form.parentElement.querySelector('[data-auth-progress]');
  const show = copy => {
    setText(summary, copy);
    summary.hidden = !copy;
  };
  const setBusy = busy => {
    form.setAttribute('aria-busy', String(busy));
    submit.disabled = busy;
    other.disabled = busy;
    setText(progress, busy ? message('auth.register.pending') : '');
  };
  // Thông báo "cần đồng ý" tự ẩn khi đã tick đủ hai ô.
  form.addEventListener('change', () => {
    if (terms.checked && privacy.checked) show('');
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.getAttribute('aria-busy') === 'true') return;
    if (!terms.checked || !privacy.checked) {
      show(message('auth.oauthPending.consentFirst'));
      (terms.checked ? privacy : terms).focus();
      return;
    }
    show('');
    setBusy(true);
    let finished = false;
    try {
      const { user } = await api.post('/auth/oauth/complete', { consent: registrationConsent(true, true) });
      if (!form.isConnected) return;
      finished = true;
      await onComplete(user);
    } catch (error) {
      if (!form.isConnected) return;
      show(errorCopy(error, message('errors.auth.oauthPendingExpired')));
      summary.focus();
    } finally {
      if (!finished && form.isConnected) setBusy(false);
    }
  });
  other.addEventListener('click', async () => {
    if (form.getAttribute('aria-busy') === 'true') return;
    setBusy(true);
    // Xoá hồ sơ tạm rồi quay về trang Đăng ký đầy đủ; lỗi mạng không chặn việc quay lại.
    await api.post('/auth/oauth/pending/clear', {}).catch(() => null);
    if (form.isConnected) onCancel();
  });
}
