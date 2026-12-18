// Trang công khai /to/:code: bạn bè mở link hộp thư từ story và bắt đầu viết thiệp ẩn danh.
import { errorCopy } from '../../core/api.js';
import { message, setText, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';

export function mountInboxLanding(main, { api, code, user, requireLogin, navigate }) {
  const lifetime = new AbortController();
  main.innerHTML = `<section class="section inbox-landing"><div class="container inbox-landing__card" aria-busy="true">
    <p class="inbox-landing__status" role="status">${text('inbox.landing.loading')}</p></div></section>`;
  const card = main.querySelector('.inbox-landing__card');
  const ready = (async () => {
    let inbox;
    try {
      inbox = await api.get('/gifts/inboxes/' + encodeURIComponent(code), { signal: lifetime.signal });
    } catch (error) {
      if (lifetime.signal.aborted) return;
      card.removeAttribute('aria-busy');
      card.innerHTML = `<span class="inbox-landing__art" aria-hidden="true">${icon('mail', 34)}</span>
        <h1></h1>
        <a class="btn btn--dark" href="/studio/inbox" data-link>${text('inbox.landing.own')}</a>`;
      // Lỗi từ máy chủ là bản dịch theo khoá: gắn bằng setText để đổi ngôn ngữ vẫn đúng.
      setText(card.querySelector('h1'), errorCopy(error, message('inbox.error.notFound')));
      return;
    }
    if (lifetime.signal.aborted) return;
    const name = inbox.displayName;
    card.removeAttribute('aria-busy');
    card.innerHTML = `<span class="inbox-landing__art" aria-hidden="true">${icon('mail', 34)}</span>
      <p class="inbox-landing__kicker">${text('inbox.landing.kicker')}</p>
      <h1>${text('inbox.landing.title', { name })}</h1>
      ${inbox.open && user()?.role === 'admin' ? `<p class="inbox-landing__lead">${text('errors.admin.sendCard')}</p>`
    : inbox.open ? `<p class="inbox-landing__lead">${text('inbox.landing.lead', { name })}</p>
        <button type="button" class="btn btn--dark inbox-landing__write">${icon('pencil', 18)}
          <span>${text(user() ? 'inbox.landing.write' : 'inbox.landing.login')}</span></button>
        <p class="inbox-landing__privacy">${icon('shield', 16)}<span>${text('inbox.landing.privacy')}</span></p>`
    : `<p class="inbox-landing__lead">${text('inbox.landing.closed', { name })}</p>`}
      <a class="inbox-landing__own" href="/studio/inbox" data-link>${text('inbox.landing.own')} ${icon('arrow', 16)}</a>`;
    card.querySelector('.inbox-landing__write')?.addEventListener('click', () => {
      // Người gửi phải đăng nhập: chặn và báo cáo vi phạm mới có hiệu lực.
      if (!requireLogin('/to/' + code)) return;
      navigate('/design/new?type=greeting', { inboxIntent: { code, displayName: inbox.displayName, ownerId: user().sub || user().id } });
    }, { signal: lifetime.signal });
  })();
  return { ready, dispose: () => lifetime.abort() };
}
