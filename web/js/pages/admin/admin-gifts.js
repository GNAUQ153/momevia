// Thiệp đã gửi: tìm theo tiêu đề/email/mã, xem mức dùng gói của từng thiệp và chặn hoặc mở lại đường link.
// Chặn/mở dùng chung luồng kiểm duyệt với báo cáo vi phạm, có lý do và số phiên bản để không ghi đè thao tác khác.
import { escapeHtml as e } from '../../core/api.js';
import { attr, message, setText, text, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { giftRecipientFilters, giftEditFilters, giftSearchText } from '../../shared/admin-gift-search.js';

const STATUSES = ['', 'active', 'expired', 'revoked', 'blocked'];
const REASONS = ['policy_violation', 'requested_by_user', 'security_review', 'operational_correction', 'other'];
const date = value => value ? text('common.values.date', { date: {
  format: 'date', value, options: { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' } } }) : '–';

function planCell(item) {
  if (!item.plan?.paid) return `<span class="admin-gift__plan is-free">${text('admin.gifts.free')}</span>`;
  return `<span class="admin-gift__plan">${icon('crown', 14)} ${text('admin.gifts.planUsage', { used: item.plan.used, capacity: item.plan.capacity })}</span>`;
}

function giftCard(item) {
  const blocked = item.moderation?.status === 'blocked';
  const status = blocked ? 'blocked' : item.status;
  const edit = item.contentEdit;
  const editCount = edit && text('admin.gifts.editCount', { edited: edit.edited, limit: edit.available_edit });
  return `<li class="admin-gift" data-gift="${e(item.id)}">
    <div class="admin-gift__header">
      <div class="admin-gift__identity">
        <div class="admin-gift__title"><strong>${e(item.title || t('admin.gifts.untitled'))}</strong>
          <span class="admin-status admin-status--${e(status)}">${text('admin.gifts.status.' + status)}</span></div>
        <p class="admin-gift__meta">
          <a href="/admin/accounts?id=${encodeURIComponent(item.ownerId)}" data-link>${e(item.ownerName || item.ownerEmail || item.ownerId)}</a>
          ${item.ownerEmail && item.ownerName ? `<small title="${e(item.ownerEmail)}">${e(item.ownerEmail)}</small>` : ''}</p>
      </div>
      <div class="admin-gift__usage">
        ${planCell(item)}
        ${edit ? `<span class="admin-gift__edit-count">${editCount}</span>` : ''}
      </div>
    </div>
    <div class="admin-gift__body">
      <dl class="admin-gift__facts">
        <div><dt>${text('admin.gifts.sent')}</dt><dd>${date(item.createdAt)}</dd></div>
        <div><dt>${text('admin.gifts.expires')}</dt><dd>${date(item.expiresAt)}</dd></div>
        <div><dt>${text('admin.gifts.mode')}</dt><dd>${text('admin.gifts.mode.' + (item.mode || 'manual'))}${item.recipients ? ' · ' + text('admin.gifts.recipients', { count: item.recipients }) : ''}</dd></div>
        <div><dt>${text('admin.gifts.replies')}</dt><dd>${Number(item.replies) || 0}</dd></div>
      </dl>
      <div class="admin-gift__controls">
        ${edit ? `<div class="admin-gift__editing">
          <button type="button" class="btn btn--outline admin-gift__edits" data-limit-toggle aria-expanded="false" aria-controls="edit-limit-${e(item.id)}">
            ${icon('pencil', 14)} ${editCount}</button>
          <form data-edit-limit class="admin-gift__limit" id="edit-limit-${e(item.id)}">
            <label class="field"><span>${text('admin.gifts.availableEdit')}</span>
              <input type="number" name="available_edit" min="${edit.available_edit}" value="${edit.available_edit}" required></label>
            <button class="btn btn--outline" type="submit">${text('admin.gifts.saveEditLimit')}</button>
          </form>
        </div>` : ''}
        ${item.status === 'active' || item.moderation ? `<div class="admin-gift__actions">
          ${item.status === 'active' && !blocked ? `<a class="btn btn--outline" href="/g/${encodeURIComponent(item.slug)}" target="_blank" rel="noopener">${icon('eye', 15)} ${text('admin.gifts.open')}</a>` : ''}
          ${item.moderation ? `<button type="button" class="btn btn--outline${blocked ? '' : ' admin-gift__block'}" data-moderate="${blocked ? 'restore' : 'block'}"
            data-revision="${item.moderation.revision}">${icon(blocked ? 'unlock' : 'ban', 15)} ${text(blocked ? 'admin.gifts.restore' : 'admin.gifts.block')}</button>` : ''}
        </div>` : ''}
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
    q: giftSearchText(params.get('q') || '').slice(0, 160),
    mode: giftRecipientFilters.includes(params.get('mode')) ? params.get('mode') : '',
    edits: giftEditFilters.includes(params.get('edits')) ? params.get('edits') : '',
    page: Math.max(1, Number.parseInt(params.get('page'), 10) || 1),
  };
  let pending, settings;

  host.innerHTML = `<section class="admin-module admin-module-ui admin-gifts">
    <header class="admin-gifts__heading">
      <h1>${text('admin.gifts.title')}</h1>
      <div class="admin-gifts__settings">
        <button type="button" class="admin-gifts__settings-toggle" data-limit-toggle aria-expanded="false" aria-controls="system-edit-panel">
          ${icon('chevron-down', 16)} ${text('admin.gifts.systemEditTitle')} <span data-system-edit-current hidden></span>
        </button>
        <div class="admin-gifts__settings-panel" id="system-edit-panel">
          <form class="admin-gift__limit" data-system-edit-limit>
            <label class="field">
              <span class="admin-gifts__settings-title">${text('admin.gifts.systemEditTitle')}</span>
              <span class="admin-gifts__settings-caption">${text('admin.gifts.systemEditDefault')}</span>
              <input type="number" name="available_edit" min="1" required disabled></label>
            <button class="btn btn--dark" type="submit" disabled>${text('admin.gifts.systemEditSave')}</button>
          </form>
          <p data-system-edit-unavailable hidden>${text('admin.gifts.systemEditUnavailable')}</p>
        </div>
      </div>
    </header>
    <form class="admin-gifts__filters" data-gifts-search role="search" ${attr('aria-label', 'admin.gifts.search')}>
      <label class="field admin-gifts__search"><span>${text('admin.gifts.search')}</span>
        <input type="search" name="q" value="${e(query.q)}" placeholder="${e(t('admin.gifts.searchHint'))}"></label>
      <label class="field admin-gifts__status"><span>${text('admin.gifts.statusFilter')}</span>
        <select name="status">${STATUSES.map(value => `<option value="${value}"${value === query.status ? ' selected' : ''}>${text(value ? 'admin.gifts.status.' + value : 'admin.gifts.all')}</option>`).join('')}</select></label>
      <label class="field admin-gifts__mode"><span>${text('admin.gifts.mode')}</span>
        <select name="mode">${giftRecipientFilters.map(value => `<option value="${value}"${value === query.mode ? ' selected' : ''}>${text(value ? 'admin.gifts.mode.' + value : 'admin.gifts.all')}</option>`).join('')}</select></label>
      <label class="field admin-gifts__edit-filter"><span>${text('admin.gifts.editFilter')}</span>
        <select name="edits">${giftEditFilters.map(value => `<option value="${value}"${value === query.edits ? ' selected' : ''}>${text(value ? 'admin.gifts.editFilter.' + value : 'admin.gifts.all')}</option>`).join('')}</select></label>
      <div class="admin-gifts__filter-actions">
        <button type="submit" class="btn btn--dark">${icon('search', 16)} ${text('admin.planOrders.apply')}</button>
        <button type="button" class="btn btn--outline" data-clear-gift-filters hidden>${text('admin.gifts.clearFilters')}</button>
      </div>
    </form>
    <div class="admin-gifts__results" role="status">
      <p data-gifts-total></p><p data-gifts-feedback></p>
    </div>
    <div data-gifts-list aria-live="polite"></div>
  </section>`;
  const list = host.querySelector('[data-gifts-list]');
  const resultTotal = host.querySelector('[data-gifts-total]');
  const feedback = host.querySelector('[data-gifts-feedback]');
  const searchForm = host.querySelector('[data-gifts-search]');
  const settingsForm = host.querySelector('[data-system-edit-limit]');
  const systemValue = settingsForm.elements.available_edit;
  const systemSubmit = settingsForm.querySelector('button');
  const clearFilters = searchForm.querySelector('[data-clear-gift-filters]');

  function renderSettings(data) {
    if (!data) return;
    const changed = settings?.revision !== data.revision;
    settings = data;
    if (changed) systemValue.value = data.available_edit;
    systemValue.disabled = !data.writable;
    systemSubmit.disabled = !data.writable;
    const current = host.querySelector('[data-system-edit-current]');
    current.textContent = data.available_edit;
    current.hidden = false;
    host.querySelector('[data-system-edit-unavailable]').hidden = data.writable;
  }

  function syncUrl() {
    const next = new URLSearchParams();
    if (query.status) next.set('status', query.status);
    if (query.q) next.set('q', query.q);
    if (query.mode) next.set('mode', query.mode);
    if (query.edits) next.set('edits', query.edits);
    if (query.page > 1) next.set('page', String(query.page));
    const url = location.pathname + (next.size ? '?' + next : '');
    if (url !== location.pathname + location.search) history.replaceState(history.state, '', url);
    clearFilters.hidden = !(query.q || query.status || query.mode || query.edits);
  }

  async function load() {
    pending?.abort();
    pending = new AbortController();
    const requestSignal = AbortSignal.any([signal, pending.signal]);
    syncUrl();
    const search = new URLSearchParams({ page: String(query.page) });
    if (query.status) search.set('status', query.status);
    if (query.q) search.set('q', query.q);
    if (query.mode) search.set('mode', query.mode);
    if (query.edits) search.set('edits', query.edits);
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await api.get('/designs/admin/gifts?' + search, { signal: requestSignal });
      if (requestSignal.aborted) return;
      renderSettings(data.editSettings);
      const { page, totalPages, total } = data.pagination;
      query.page = page;
      syncUrl();
      setText(resultTotal, total ? message('admin.gifts.total', { count: total }) : '');
      list.innerHTML = data.items.length ? `<ul class="admin-gift-list">${data.items.map(giftCard).join('')}</ul>
        ${totalPages > 1 ? `<nav class="admin-pager" aria-label="${e(t('admin.planOrders.pages'))}">
          <button type="button" class="btn btn--outline" data-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>${text('admin.featured.previous')}</button>
          <span>${text('admin.planOrders.page', { page, total: totalPages })}</span>
          <button type="button" class="btn btn--outline" data-page="${page + 1}"${page >= totalPages ? ' disabled' : ''}>${text('admin.featured.next')}</button>
        </nav>` : ''}` : `<p class="admin-empty">${icon('inbox', 22)} ${text('admin.gifts.empty')}</p>`;
    } catch (error) {
      if (!requestSignal.aborted) {
        setText(resultTotal, '');
        list.innerHTML = `<p role="alert">${e(error.translation || error.message)}</p>`;
      }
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
    const page = event.target.closest('[data-page]');
    const moderate = event.target.closest('[data-moderate]');
    const edit = event.target.closest('[data-limit-toggle]');
    if (page && !page.disabled) {
      query.page = Number(page.dataset.page);
      void load();
    } else if (moderate) {
      askReason(moderate.closest('[data-gift]'), moderate.dataset.moderate, Number(moderate.dataset.revision));
    } else if (edit) {
      const expanded = edit.getAttribute('aria-expanded') === 'true';
      edit.setAttribute('aria-expanded', String(!expanded));
      if (!expanded) document.getElementById(edit.getAttribute('aria-controls'))?.querySelector('input')?.focus();
    } else if (event.target.closest('[data-clear-gift-filters]')) {
      Object.assign(query, { status: '', q: '', mode: '', edits: '', page: 1 });
      for (const field of ['q', 'status', 'mode', 'edits']) searchForm.elements[field].value = '';
      feedback.textContent = '';
      void load();
      searchForm.elements.q.focus();
    }
  }, { signal });

  searchForm.addEventListener('submit', event => {
    event.preventDefault();
    const { q, status, mode, edits } = searchForm.elements;
    q.value = query.q = giftSearchText(q.value).slice(0, 160);
    query.status = status.value;
    query.mode = mode.value;
    query.edits = edits.value;
    query.page = 1;
    feedback.textContent = '';
    void load();
  }, { signal });

  settingsForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (systemSubmit.disabled || !settings?.writable) return;
    systemSubmit.disabled = true;
    try {
      const result = await api.post('/designs/admin/gifts/content-edit-settings',
        { available_edit: systemValue.valueAsNumber, expectedRevision: settings.revision }, { signal });
      if (signal.aborted) return;
      renderSettings(result.editSettings);
      feedback.textContent = t('admin.gifts.systemEditSaved');
      void load();
    } catch (error) {
      if (signal.aborted) return;
      feedback.textContent = error.translation || error.message;
      if (error.status === 409) void load();
    } finally { systemSubmit.disabled = !settings?.writable; }
  }, { signal });

  list.addEventListener('submit', async event => {
    const form = event.target.closest('[data-edit-limit]');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const id = form.closest('[data-gift]').dataset.gift;
      await api.post(`/designs/admin/gifts/${encodeURIComponent(id)}/content-edit-limit`,
        { available_edit: form.elements.available_edit.valueAsNumber }, { signal });
      if (signal.aborted) return;
      feedback.textContent = t('admin.gifts.editLimitSaved');
      void load();
    } catch (error) {
      if (signal.aborted) return;
      feedback.textContent = error.translation || error.message;
      if (error.status === 409) void load();
    } finally {
      button.disabled = false;
    }
  }, { signal });

  return { ready: load(), dispose: () => { pending?.abort(); life.abort(); } };
}
