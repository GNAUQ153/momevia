import { selectMarkup } from '../ui/select.js';
import { buttonMarkup, inputMarkup } from '../ui/controls.js';
import { attr, text } from '../core/i18n.js';
import { escapeHtml } from '../core/api.js';

const copy = (key, params) => text('admin.accounts.' + key, params);
// Chỉ còn hai role; nhãn common.roles.creator vẫn giữ để đọc lịch sử đổi role trước khi gỡ Creator.
const roles = ['sender', 'admin'];
const statuses = ['active', 'pending_verification', 'locked'];
const roleText = role => text('common.roles.' + role);
const date = value => ({ format: 'date', value, options: { dateStyle: 'medium', timeStyle: 'short' } });
const number = value => ({ format: 'number', value });
const accountEndpoint = '/auth/admin/accounts';
const detailsEndpoint = id => accountEndpoint + '/' + encodeURIComponent(id);
const accountIdPattern = /^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,99}$/;

function options(values, label, selected) {
  return values.map(value => `<option value="${escapeHtml(value)}"${value === selected ? ' selected' : ''}>${label(value)}</option>`).join('');
}

function retry(label, type, error = '') {
  return `<div class="admin-accounts__error"><p role="alert">${error || copy(label)}</p>
    <button type="button" class="btn btn--outline" data-account-retry="${type}">${text('common.actions.retry')}</button></div>`;
}

function errorMessage(error, fallback) {
  return error?.messageKey ? text(error.messageKey) : copy(fallback);
}

function accountList({ accounts, page, pageSize, total }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return `<div class="admin-accounts__page" tabindex="-1" data-account-page>
    <p role="status">${copy('page', { page: number(page), pages: number(pages), total: number(total) })}</p>
    ${accounts.length ? `<div class="admin-accounts__column-labels" aria-hidden="true">
      <span>${copy('title')}</span><span>${copy('role')}</span><span>${copy('status')}</span>
    </div><ul class="admin-accounts__list">${accounts.map(account => `<li>
      <button type="button" class="admin-accounts__account" data-account-id="${escapeHtml(account.id)}">
        <span><strong>${escapeHtml(account.name)}</strong>${account.email ? `<small>${escapeHtml(account.email)}</small>` : ''}</span>
        <span>${roleText(account.role)}</span><span class="admin-status" data-status="${escapeHtml(account.status)}">${copy(account.status)}</span>
      </button>
    </li>`).join('')}</ul>` : `<p>${copy('empty')}</p>`}
    ${pages > 1 ? `<div class="admin-accounts__paging">
      <button type="button" class="btn btn--outline" data-account-to-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>${copy('previous')}</button>
      <button type="button" class="btn btn--outline" data-account-to-page="${page + 1}"${page >= pages ? ' disabled' : ''}>${copy('next')}</button>
    </div>` : ''}
  </div>`;
}

function accountDetail({ account, roleHistory, reasons }) {
  const action = account.status === 'locked' ? 'unlock' : 'lock';
  const encodedId = encodeURIComponent(account.id);
  return `<section class="admin-accounts__detail" aria-labelledby="admin-account-name">
    <header class="admin-module-heading"><h2 id="admin-account-name" tabindex="-1">${escapeHtml(account.name)}</h2>
      <button type="button" class="btn btn--outline" data-account-close>${text('common.actions.close')}</button></header>
    <dl class="admin-record-fields">
      <div><dt>${text('admin.orders.account')}</dt><dd>${escapeHtml(account.id)}</dd></div>
      <div><dt>${text('auth.fields.email')}</dt><dd>${account.email ? escapeHtml(account.email) : text('common.values.noData')}</dd></div>
      <div><dt>${copy('provider')}</dt><dd>${escapeHtml(account.provider)}</dd></div>
      <div><dt>${copy('created')}</dt><dd>${account.createdAt ? text('common.values.date', { date: date(account.createdAt) }) : text('common.values.noData')}</dd></div>
      <div><dt>${copy('role')}</dt><dd>${roleText(account.role)}</dd></div>
      <div><dt>${copy('status')}</dt><dd>${copy(account.status)}</dd></div>
      ${account.lockedAt ? `<div><dt>${copy('lockedAt')}</dt><dd>${text('common.values.date', { date: date(account.lockedAt) })}</dd></div>` : ''}
    </dl>
    <div class="admin-module__toolbar">
      <a href="/admin/orders?userId=${encodedId}" data-link>${copy('relatedOrders')}</a>
      <a href="/admin/audit?targetType=account&amp;targetId=${encodedId}" data-link>${copy('relatedAudit')}</a>
    </div>
    <form class="admin-accounts__edit admin-filter-bar" data-account-edit>
      <label><span>${copy('action')}</span>${selectMarkup({ name: 'action' }, `
        <option value="role">${copy('changeRole')}</option>
        <option value="${action}">${copy(action)}</option>
        <option value="revoke-sessions">${copy('revoke')}</option>
      `)}</label>
      <label data-account-role><span>${copy('role')}</span>${selectMarkup({ name: 'role' }, options(roles, roleText, account.role))}</label>
      <label><span>${copy('reason')}</span>${selectMarkup({ name: 'reason', required: true }, `
        <option value="">${copy('chooseReason')}</option>
        ${options(reasons, value => text('admin.audit.reason.' + value))}
      `)}</label>
      ${buttonMarkup({ type: 'submit', class: 'btn btn--dark' }, copy('save'))}
      <p role="alert" data-account-action-error></p>
    </form>
    <h3>${copy('history')}</h3>
    ${roleHistory.length ? `<ol>${roleHistory.map(entry => `<li>${copy('historyEntry', {
      from: { format: 'message', key: 'common.roles.' + entry.fromRole },
      to: { format: 'message', key: 'common.roles.' + entry.toRole }, at: date(entry.at), actor: entry.actorId,
    })}${entry.reason ? ` · ${text('admin.audit.reason.' + entry.reason)}` : ''}</li>`).join('')}</ol>`
    : `<p>${copy('historyEmpty')}</p>`}
  </section>`;
}

export function adminAccountsPage() {
  return `<section class="admin-accounts admin-module-ui" data-admin-accounts aria-labelledby="admin-accounts-title">
    <h1 id="admin-accounts-title">${copy('title')}</h1>
    <form class="admin-accounts__filters admin-filter-bar" data-account-filter>
      <label><span>${copy('search')}</span>${inputMarkup({ type: 'search', name: 'q', maxlength: 120 })}</label>
      <label><span>${copy('role')}</span>${selectMarkup({ name: 'role' }, `<option value="">${copy('all')}</option>${options(roles, roleText)}`)}</label>
      <label><span>${copy('status')}</span>${selectMarkup({ name: 'status' }, `<option value="">${copy('all')}</option>${options(statuses, copy)}`)}</label>
      ${buttonMarkup({ type: 'submit', class: 'btn btn--dark' }, copy('applyFilters'))}
    </form>
    <p class="admin-accounts__notice" role="status" data-account-notice></p>
    <div class="admin-accounts__grid">
      <div data-account-list aria-live="polite"></div>
      <div data-account-detail aria-live="polite" ${attr('aria-label', 'admin.accounts.detail')}></div>
    </div>
  </section>`;
}

export function mountAdminAccounts(host, { api, isCurrent = () => true, userId, onIdentityChanged } = {}) {
  const lifetime = new AbortController(), { signal } = lifetime;
  const list = host.querySelector('[data-account-list]');
  const detail = host.querySelector('[data-account-detail]');
  const notice = host.querySelector('[data-account-notice]');
  const filter = host.querySelector('[data-account-filter]');
  let query = new URLSearchParams(), page = 1, selectedId, listGeneration = 0, detailGeneration = 0, saving = false;
  const active = () => !signal.aborted && isCurrent();
  const loading = () => `<p role="status">${copy('loading')}</p>`;

  async function loadList(focus = false) {
    const generation = ++listGeneration;
    query.set('page', page);
    list.innerHTML = loading();
    list.setAttribute('aria-busy', 'true');
    try {
      const result = await api.get(accountEndpoint + '?' + query, { signal });
      if (!active() || generation !== listGeneration) return;
      const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
      if (result.page > pages) {
        page = pages;
        return loadList(focus);
      }
      list.innerHTML = accountList(result);
      if (focus) list.querySelector('[data-account-page]')?.focus();
    } catch (error) {
      if (active() && generation === listGeneration) list.innerHTML = retry('listError', 'list', errorMessage(error, 'listError'));
    } finally {
      if (active() && generation === listGeneration) list.removeAttribute('aria-busy');
    }
  }

  async function loadDetail(id, focus = true) {
    selectedId = id;
    const generation = ++detailGeneration;
    detail.innerHTML = loading();
    detail.setAttribute('aria-busy', 'true');
    try {
      const data = await api.get(detailsEndpoint(id), { signal });
      if (!active() || generation !== detailGeneration) return;
      detail.innerHTML = accountDetail(data);
      if (focus) detail.querySelector('h2')?.focus();
    } catch (error) {
      if (active() && generation === detailGeneration) detail.innerHTML = retry('detailError', 'detail', errorMessage(error, 'detailError'));
    } finally {
      if (active() && generation === detailGeneration) detail.removeAttribute('aria-busy');
    }
  }

  function closeDetail(restoreFocus = false) {
    const previousId = selectedId;
    selectedId = null;
    detailGeneration++;
    detail.replaceChildren();
    detail.removeAttribute('aria-busy');
    if (restoreFocus) {
      const trigger = [...list.querySelectorAll('[data-account-id]')].find(button => button.dataset.accountId === previousId);
      (trigger ?? filter.elements.q)?.focus();
    }
  }

  async function changeAccount(form) {
    if (saving || !selectedId) return;
    const id = selectedId;
    const choice = form.elements.action.value;
    const action = ['lock', 'unlock'].includes(choice) ? 'status' : choice;
    if (!['role', 'status', 'revoke-sessions'].includes(action)) return;
    const data = { reason: form.elements.reason.value };
    if (action === 'role') data.role = form.elements.role.value;
    if (action === 'status') data.locked = choice === 'lock';
    if (!data.reason) { form.reportValidity(); return; }
    const button = form.querySelector('button[type="submit"]');
    const feedback = form.querySelector('[data-account-action-error]');
    saving = true;
    button.disabled = true;
    feedback.replaceChildren();
    notice.replaceChildren();
    try {
      const result = await api.post(detailsEndpoint(id) + '/' + action, data, { signal });
      if (!active()) return;
      notice.innerHTML = copy(result.changed ? 'saved' : 'unchanged');
      if (result.changed && id === userId && (action === 'revoke-sessions' ||
        result.account.role !== 'admin' || result.account.status === 'locked')) {
        await onIdentityChanged?.(action);
        if (!active()) return;
      }
      const refresh = [loadList()];
      if (selectedId === id) refresh.push(loadDetail(id));
      await Promise.all(refresh);
    } catch (error) {
      if (active()) (feedback.isConnected ? feedback : notice).innerHTML = error?.messageKey ? text(error.messageKey) : text('errors.requestFailed');
    } finally {
      saving = false;
      if (active()) button.disabled = false;
    }
  }

  host.addEventListener('submit', event => {
    if (!active()) return;
    if (event.target === filter) {
      event.preventDefault();
      query = new URLSearchParams(new FormData(filter));
      page = 1;
      closeDetail();
      void loadList();
    } else if (event.target.matches('[data-account-edit]')) {
      event.preventDefault();
      void changeAccount(event.target);
    }
  }, { signal });
  host.addEventListener('change', event => {
    const form = event.target.closest('[data-account-edit]');
    if (form && event.target.name === 'action') form.querySelector('[data-account-role]').hidden = event.target.value !== 'role';
  }, { signal });
  host.addEventListener('click', event => {
    if (!active()) return;
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.accountId) void loadDetail(button.dataset.accountId);
    else if (button.dataset.accountToPage && !button.disabled) {
      page = Number(button.dataset.accountToPage);
      closeDetail();
      void loadList(true);
    } else if (button.dataset.accountRetry === 'list') void loadList(true);
    else if (button.dataset.accountRetry === 'detail' && selectedId) void loadDetail(selectedId);
    else if (button.hasAttribute('data-account-close')) closeDetail(true);
  }, { signal });

  const requestedId = new URLSearchParams(globalThis.location?.search).get('id');
  const ready = accountIdPattern.test(requestedId ?? '')
    ? Promise.all([loadList(), loadDetail(requestedId, false)]).then(() => {
      if (active() && selectedId === requestedId) detail.querySelector('h2')?.focus();
    })
    : loadList();
  return { ready, dispose: () => lifetime.abort() };
}
