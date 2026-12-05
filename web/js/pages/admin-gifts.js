// Thiệp đã gửi: tìm theo tiêu đề/email/mã, xem mức dùng gói của từng thiệp và chặn hoặc mở lại đường link.
// Chặn/mở dùng chung luồng kiểm duyệt với báo cáo vi phạm, có lý do và số phiên bản để không ghi đè thao tác khác.
import { escapeHtml as e } from '../core/api.js';
import { text, t } from '../core/i18n.js';
import { icon } from '../ui/icons.js';

const STATUSES = ['', 'active', 'expired', 'revoked', 'blocked'];
const REASONS = ['policy_violation', 'requested_by_user', 'security_review', 'operational_correction', 'other'];
const date = value => value ? text('common.values.date', { date: {
  format: 'date', value, options: { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' } } }) : '–';

function planCell(item) {
  if (!item.plan?.paid) return `<span class="admin-gift__plan is-free">${text('admin.gifts.free')}</span>`;
  const ratio = item.plan.capacity ? Math.min(1, item.plan.used / item.plan.capacity) : 0;
  return `<span class="admin-gift__plan">${icon('crown', 14)} ${text('admin.gifts.planUsage', { used: item.plan.used, capacity: item.plan.capacity })}</span>
    <span class="admin-gift__meter" aria-hidden="true"><span data-fill="${ratio.toFixed(3)}"></span></span>`;
}

function giftCard(item) {
  const blocked = item.moderation?.status === 'blocked';
  const status = blocked ? 'blocked' : item.status;
  return `<li class="admin-gift" data-gift="${e(item.id)}">
    <div class="admin-gift__main">
      <div class="admin-gift__title"><strong>${e(item.title || t('admin.gifts.untitled'))}</strong>
        <span class="admin-status admin-status--${e(status)}">${text('admin.gifts.status.' + status)}</span></div>
      <p class="admin-gift__meta">
        <a href="/admin/accounts?id=${encodeURIComponent(item.ownerId)}" data-link>${e(item.ownerName || item.ownerEmail || item.ownerId)}</a>
        ${item.ownerEmail && item.ownerName ? `<small>${e(item.ownerEmail)}</small>` : ''}</p>
      <dl class="admin-gift__facts">
        <div><dt>${text('admin.gifts.sent')}</dt><dd>${date(item.createdAt)}</dd></div>
        <div><dt>${text('admin.gifts.expires')}</dt><dd>${date(item.expiresAt)}</dd></div>
        <div><dt>${text('admin.gifts.mode')}</dt><dd>${text('admin.gifts.mode.' + (item.mode || 'manual'))}${item.recipients ? ' · ' + text('admin.gifts.recipients', { count: item.recipients }) : ''}</dd></div>
        <div><dt>${text('admin.gifts.replies')}</dt><dd>${Number(item.replies) || 0}</dd></div>
      </dl>
    </div>
    <div class="admin-gift__side">
      ${planCell(item)}
      <div class="admin-gift__actions">
        ${item.status === 'active' && !blocked ? `<a class="btn btn--outline" href="/g/${encodeURIComponent(item.slug)}" target="_blank" rel="noopener">${icon('eye', 15)} ${text('admin.gifts.open')}</a>` : ''}
        ${item.moderation ? `<button type="button" class="btn ${blocked ? 'btn--outline' : 'btn--danger'}" data-moderate="${blocked ? 'restore' : 'block'}"
          data-revision="${item.moderation.revision}">${icon(blocked ? 'unlock' : 'ban', 15)} ${text(blocked ? 'admin.gifts.restore' : 'admin.gifts.block')}</button>` : ''}
      </div>
    </div>
  </li>`;
}

export function mountAdminGifts(host, { api }) {
  const life = new AbortController();
  const { signal } = life;
  const params = new URLSearchParams(location.search);
  const query = {
    status: STATUSES.includes(params.get('status')) ? params.get('status') : '',
    q: (params.get('q') || '').slice(0, 100),
    page: Math.max(1, Number.parseInt(params.get('page'), 10) || 1),
  };
  let pending;

  host.innerHTML = `<section class="admin-module admin-module-ui admin-gifts">
    <header class="admin-module-heading"><div><h1>${text('admin.gifts.title')}</h1><p>${text('admin.gifts.lead')}</p></div></header>
    <div class="admin-segmented" role="group" aria-label="${e(t('admin.gifts.statusFilter'))}">
      ${STATUSES.map(status => `<button type="button" data-status="${status}" aria-pressed="${status === query.status}">
        ${text(status ? 'admin.gifts.status.' + status : 'admin.gifts.all')}</button>`).join('')}
    </div>
    <form class="admin-filter-bar" data-gifts-search role="search">
      <label class="field"><span>${text('admin.gifts.search')}</span>
        <input type="search" name="q" maxlength="100" value="${e(query.q)}" placeholder="${e(t('admin.gifts.searchHint'))}"></label>
      <button type="submit" class="btn btn--outline">${icon('search', 16)} ${text('admin.planOrders.apply')}</button>
    </form>
    <p role="status" data-gifts-feedback></p>
    <div data-gifts-list aria-live="polite"></div>
  </section>`;
  const list = host.querySelector('[data-gifts-list]');
  const feedback = host.querySelector('[data-gifts-feedback]');

  function syncUrl() {
    const next = new URLSearchParams();
    if (query.status) next.set('status', query.status);
    if (query.q) next.set('q', query.q);
    if (query.page > 1) next.set('page', String(query.page));
    const url = location.pathname + (next.size ? '?' + next : '');
    if (url !== location.pathname + location.search) history.replaceState(history.state, '', url);
  }

  async function load() {
    pending?.abort();
    pending = new AbortController();
    const requestSignal = AbortSignal.any([signal, pending.signal]);
    syncUrl();
    const search = new URLSearchParams({ page: String(query.page) });
    if (query.status) search.set('status', query.status);
    if (query.q) search.set('q', query.q);
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await api.get('/designs/admin/gifts?' + search, { signal: requestSignal });
      if (requestSignal.aborted) return;
      const { page, totalPages, total } = data.pagination;
      list.innerHTML = data.items.length ? `<p class="admin-plan-orders__total">${text('admin.gifts.total', { count: total })}</p>
        <ul class="admin-gift-list">${data.items.map(giftCard).join('')}</ul>
        <nav class="admin-pager" aria-label="${e(t('admin.planOrders.pages'))}">
          <button type="button" class="btn btn--outline" data-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>${text('admin.featured.previous')}</button>
          <span>${text('admin.planOrders.page', { page, total: totalPages })}</span>
          <button type="button" class="btn btn--outline" data-page="${page + 1}"${page >= totalPages ? ' disabled' : ''}>${text('admin.featured.next')}</button>
        </nav>` : `<p class="admin-empty">${icon('inbox', 22)} ${text('admin.gifts.empty')}</p>`;
      // CSP chặn thuộc tính style: đặt độ dài thanh mức dùng gói qua CSSOM.
      for (const fill of list.querySelectorAll('[data-fill]')) fill.style.setProperty('--fill', fill.dataset.fill);
    } catch (error) {
      if (!requestSignal.aborted) list.innerHTML = `<p role="alert">${e(error.translation || error.message)}</p>`;
    } finally {
      if (!requestSignal.aborted) list.removeAttribute('aria-busy');
    }
  }

  // Hỏi lý do ngay trên thẻ thiệp: chặn là thao tác ảnh hưởng người nhận nên cần xác nhận rõ.
  function askReason(card, action, revision) {
    card.querySelector('.admin-gift__confirm')?.remove();
    const form = document.createElement('form');
    form.className = 'admin-gift__confirm';
    form.innerHTML = `<p>${text(action === 'block' ? 'admin.gifts.confirmBlock' : 'admin.gifts.confirmRestore')}</p>
      <label class="field"><span>${text('admin.audit.reason')}</span><select name="reason" required>
        <option value="">${text('admin.cardPlan.chooseReason')}</option>
        ${REASONS.map(code => `<option value="${code}">${text('admin.audit.reason.' + code)}</option>`).join('')}</select></label>
      <div class="admin-module__toolbar">
        <button type="submit" class="btn ${action === 'block' ? 'btn--danger' : 'btn--dark'}">${text(action === 'block' ? 'admin.gifts.block' : 'admin.gifts.restore')}</button>
        <button type="button" class="btn btn--outline" data-confirm-cancel>${text('common.actions.close')}</button></div>`;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      try {
        await api.post(`/designs/admin/gifts/${encodeURIComponent(card.dataset.gift)}/moderation`,
          { action, expectedRevision: revision, reason: form.elements.reason.value }, { signal });
        feedback.textContent = t(action === 'block' ? 'admin.gifts.blocked' : 'admin.gifts.restored');
        void load();
      } catch (error) {
        if (signal.aborted) return;
        feedback.textContent = error.status === 409 ? t('admin.gifts.stale') : (error.translation || error.message);
        submit.disabled = false;
        if (error.status === 409) void load();
      }
    }, { signal });
    form.querySelector('[data-confirm-cancel]').addEventListener('click', () => form.remove(), { signal });
    card.append(form);
    form.elements.reason.focus();
  }

  host.addEventListener('click', event => {
    const status = event.target.closest('[data-status]');
    const page = event.target.closest('[data-page]');
    const moderate = event.target.closest('[data-moderate]');
    if (status) {
      query.status = status.dataset.status;
      query.page = 1;
      for (const item of host.querySelectorAll('[data-status]')) item.setAttribute('aria-pressed', String(item === status));
      void load();
    } else if (page && !page.disabled) {
      query.page = Number(page.dataset.page);
      void load();
    } else if (moderate) {
      askReason(moderate.closest('[data-gift]'), moderate.dataset.moderate, Number(moderate.dataset.revision));
    }
  }, { signal });

  host.querySelector('[data-gifts-search]').addEventListener('submit', event => {
    event.preventDefault();
    query.q = event.target.elements.q.value.trim().slice(0, 100);
    query.page = 1;
    void load();
  }, { signal });

  return { ready: load(), dispose: () => { pending?.abort(); life.abort(); } };
}
