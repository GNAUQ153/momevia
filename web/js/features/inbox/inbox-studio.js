// Trang /studio/inbox: tạo hộp thư ẩn danh, lấy link và ảnh story, đọc thiệp đã nhận, ẩn hoặc chặn người gửi.
import { errorCopy, escapeHtml as e } from '../../core/api.js';
import { attr, message, setText, text, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';

function itemMarkup(item) {
  const date = { format: 'date', value: item.createdAt, options: { dateStyle: 'medium', timeStyle: 'short' } };
  return `<li class="inbox-item${item.unread ? ' inbox-item--unread' : ''}" data-item="${e(item.id)}">
    <span class="inbox-item__icon" aria-hidden="true">${icon('mail', 22)}</span>
    <div class="inbox-item__copy">
      <strong>${text('inbox.studio.from', { name: item.senderLabel })}</strong>
      <span>${text('inbox.studio.received', { date })}${item.unread ? ` <span class="inbox-item__new">${text('inbox.studio.new')}</span>` : ''}</span>
    </div>
    <div class="inbox-item__actions">
      <a class="btn btn--dark" href="${e(item.url)}" data-inbox-open>${text('inbox.studio.openCard')}</a>
      <button type="button" class="btn btn--outline" data-inbox-action="hide">${text('inbox.studio.hide')}</button>
      <button type="button" class="btn btn--outline" data-inbox-action="block">${text('inbox.studio.block')}</button>
      <button type="button" class="btn btn--outline" data-action="report-content" data-kind="gift" data-id="${e(item.slug)}">${icon('flag', 15)} ${text('inbox.studio.report')}</button>
    </div>
  </li>`;
}

export function mountInboxStudio(main, { api, user, toast, openModal, modal, setDisposeModal }) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  main.innerHTML = `<section class="section inbox-studio"><div class="container">
    <a class="inbox-studio__back" href="/studio" data-link>${icon('arrow-left', 16)} ${text('shell.pages.studio')}</a>
    <h1>${text('inbox.studio.title')}</h1>
    <p class="inbox-studio__lead">${text('inbox.studio.lead')}</p>
    <div class="inbox-studio__body" aria-busy="true"><p role="status">${text('inbox.landing.loading')}</p></div>
  </div></section>`;
  const body = main.querySelector('.inbox-studio__body');
  let state = null;

  const busy = async (button, run) => {
    button.disabled = true;
    try { await run(); } catch (error) { if (!signal.aborted) toast(errorCopy(error, message('inbox.studio.loadFailed'))); }
    finally { button.disabled = false; }
  };

  function render() {
    body.removeAttribute('aria-busy');
    if (!state.available) {
      body.innerHTML = `<p class="inbox-studio__notice">${text('inbox.error.unavailable')}</p>`;
      return;
    }
    if (!state.inbox) {
      body.innerHTML = `<form class="inbox-studio__create">
        <label class="field"><span>${text('inbox.studio.nameLabel')}</span>
          <input name="displayName" maxlength="40" required value="${e(user().name || '')}" autocomplete="nickname"/></label>
        <button type="submit" class="btn btn--dark">${icon('inbox', 18)} ${text('inbox.studio.create')}</button>
      </form>`;
      body.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        const form = event.currentTarget;
        void busy(form.querySelector('button'), async () => {
          const result = await api.post('/gifts/inbox', { displayName: form.displayName.value }, { signal });
          state = { ...state, inbox: result.inbox };
          render();
        });
      }, { signal });
      return;
    }
    const { inbox } = state;
    body.innerHTML = `<div class="inbox-studio__panel">
      <p class="inbox-studio__state${inbox.enabled ? '' : ' is-closed'}">${text(inbox.enabled ? 'inbox.studio.openState' : 'inbox.studio.closedState')}</p>
      <label class="field"><span>${text('inbox.studio.link')}</span>
        <input readonly value="${e(inbox.url)}" data-inbox-link/></label>
      <div class="inbox-studio__actions">
        <button type="button" class="btn btn--dark" data-inbox-share>${icon('send', 17)} ${text('inbox.studio.share')}</button>
        <button type="button" class="btn btn--outline" data-inbox-copy>${icon('copy', 17)} ${text('inbox.studio.copy')}</button>
        <button type="button" class="btn btn--outline" data-inbox-toggle>${text(inbox.enabled ? 'inbox.studio.close' : 'inbox.studio.open')}</button>
      </div>
      <form class="inbox-studio__rename">
        <label class="field"><span>${text('inbox.studio.nameLabel')}</span>
          <input name="displayName" maxlength="40" required value="${e(inbox.displayName)}"/></label>
        <button type="submit" class="btn btn--outline">${text('inbox.studio.saveName')}</button>
      </form>
    </div>
    <h2 class="inbox-studio__heading">${text('inbox.studio.cards')}</h2>
    ${state.items.length ? `<ul class="inbox-studio__list" ${attr('aria-label', 'inbox.studio.cards')}>${state.items.map(itemMarkup).join('')}</ul>`
    : `<p class="inbox-studio__empty">${text('inbox.studio.empty')}</p>`}`;
  }

  async function save(patch, button) {
    await busy(button, async () => {
      const result = await api.post('/gifts/inbox', patch, { signal });
      state = { ...state, inbox: result.inbox };
      render();
      toast(t('inbox.studio.saved'));
    });
  }

  body.addEventListener('click', event => {
    const target = event.target.closest('button, a');
    if (!target || signal.aborted) return;
    if (target.matches('[data-inbox-copy]')) {
      void busy(target, async () => {
        await navigator.clipboard.writeText(state.inbox.url);
        toast(t('inbox.studio.copied'));
      });
    } else if (target.matches('[data-inbox-share]')) {
      void busy(target, async () => {
        const { openInboxPoster } = await import('./inbox-poster.js');
        if (!signal.aborted) setDisposeModal(openInboxPoster({ openModal, modal, url: state.inbox.url, displayName: state.inbox.displayName }));
      });
    } else if (target.matches('[data-inbox-toggle]')) {
      void save({ enabled: !state.inbox.enabled }, target);
    } else if (target.matches('[data-inbox-open]')) {
      // Đánh dấu đã đọc trước khi rời trang; lỗi không chặn việc mở thiệp.
      const id = target.closest('[data-item]').dataset.item;
      void api.post(`/gifts/inbox/items/${encodeURIComponent(id)}/read`, {}, { keepalive: true }).catch(() => {});
    } else if (target.matches('[data-inbox-action]')) {
      const action = target.dataset.inboxAction;
      if (action === 'block' && !globalThis.confirm(t('inbox.studio.blockConfirm'))) return;
      const row = target.closest('[data-item]');
      void busy(target, async () => {
        await api.post(`/gifts/inbox/items/${encodeURIComponent(row.dataset.item)}/${action}`, {}, { signal });
        const fresh = await api.get('/gifts/inbox', { signal, cache: 'no-store' });
        state = fresh;
        render();
        toast(t(action === 'block' ? 'inbox.studio.blocked' : 'inbox.studio.hidden'));
      });
    }
  }, { signal });
  body.addEventListener('submit', event => {
    if (!event.target.matches('.inbox-studio__rename')) return;
    event.preventDefault();
    void save({ displayName: event.target.displayName.value }, event.target.querySelector('button'));
  }, { signal });

  const ready = (async () => {
    try {
      state = await api.get('/gifts/inbox', { signal, cache: 'no-store' });
      if (!signal.aborted) render();
    } catch (error) {
      if (signal.aborted) return;
      body.removeAttribute('aria-busy');
      body.innerHTML = '<p class="inbox-studio__notice" role="alert"></p>';
      setText(body.firstElementChild, errorCopy(error, message('inbox.studio.loadFailed')));
    }
  })();
  return { ready, dispose: () => lifetime.abort() };
}
