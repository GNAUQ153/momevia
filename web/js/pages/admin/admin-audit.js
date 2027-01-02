import { api as defaultApi, escapeHtml } from '../../core/api.js';
import { currentLocale, priceText, text } from '../../core/i18n.js';
import { buttonMarkup, fieldMarkup, inputMarkup } from '../../ui/controls.js';

const filters = [
  ['actorId', 'admin.audit.actor', 'text'], ['action', 'admin.audit.action', 'text'],
  ['targetType', 'admin.audit.targetType', 'text'], ['targetId', 'admin.audit.target', 'text'],
  ['from', 'admin.audit.from', 'date'], ['to', 'admin.audit.to', 'date'],
];
const stateFields = {
  role: 'admin.accounts.role',
  status: 'admin.accounts.status',
  moderationStatus: 'admin.workflow.moderation.title',
  locked: 'admin.audit.field.locked',
  assigneeId: 'admin.workflow.assignee',
  revision: 'admin.studioCatalog.revision',
  publishedRevision: 'admin.audit.field.publishedRevision',
  priceVnd: 'admin.studioCatalog.priceDraft',
  publishedPriceVnd: 'admin.studioCatalog.pricePublished',
  revokedSessions: 'admin.audit.field.revokedSessions',
};
const statusLabels = {
  active: 'admin.accounts.active', inactive: 'admin.operations.disabled', locked: 'admin.accounts.locked',
  new: 'admin.support.state.new', in_progress: 'admin.support.state.in_progress', resolved: 'admin.support.state.resolved',
  draft: 'admin.studioCatalog.status.draft', published: 'admin.studioCatalog.status.published', hidden: 'admin.studioCatalog.status.hidden',
};
const actionLabels = {
  'account.role_changed': 'admin.accounts.changeRole', 'account.locked': 'admin.accounts.lock',
  'account.unlocked': 'admin.accounts.unlock', 'account.sessions_revoked': 'admin.accounts.revoke',
  'catalog.created': 'admin.studioCatalog.event.created', 'catalog.updated': 'admin.studioCatalog.event.updated',
  'catalog.published': 'admin.studioCatalog.event.published', 'catalog.hidden': 'admin.studioCatalog.event.hidden',
  'catalog.restored': 'admin.studioCatalog.event.restored', 'catalog.reverted': 'admin.studioCatalog.event.reverted',
  'featured.created': 'admin.featured.new', 'featured.updated': 'admin.featured.edit',
  'gift.moderation_blocked': 'admin.workflow.moderation.blockedEvent',
  'gift.moderation_restored': 'admin.workflow.moderation.restoredEvent',
  ...Object.fromEntries(['support', 'privacy'].flatMap(category =>
    ['claimed', 'assigned', 'result_recorded', 'resolved', 'reopened', 'replied',
      'reply_scheduled', 'reply_rescheduled', 'reply_unscheduled'].map(action =>
      [category + '.' + action, 'admin.workflow.event.' + action]))),
};
const targetLabels = {
  account: 'admin.audit.type.account', support_ticket: 'admin.workflow.support', privacy_request: 'admin.workflow.privacy',
  gift: 'admin.audit.type.gift', studio_set: 'admin.studioCatalog.kind.set', studio_sticker: 'admin.studioCatalog.kind.sticker',
  studio_topic: 'admin.studioCatalog.kind.topic', studio_resource: 'admin.studioCatalog.kind.resource',
  studio_featured: 'admin.featured.title',
};
const optionList = (id, entries) => `<datalist id="${id}">${Object.entries(entries).map(([value, key]) =>
  `<option value="${escapeHtml(value)}">${text(key)}</option>`).join('')}</datalist>`;
const dataField = (key, value) => `<div><dt>${text(key)}</dt><dd>${value}</dd></div>`;

function snapshotValue(field, value, targetType) {
  if (field === 'priceVnd' || field === 'publishedPriceVnd')
    return value == null ? text('admin.studioCatalog.priceUnset') : priceText(value);
  if (field === 'assigneeId' && value == null) return text('admin.workflow.unassigned');
  if (value == null) return text('common.values.noData');
  if (field === 'locked') return text(value ? 'admin.audit.value.yes' : 'admin.audit.value.no');
  // 'creator' chỉ còn trong nhật ký cũ, trước khi gỡ role Creator.
  if (field === 'role' && ['sender', 'creator', 'admin'].includes(value)) return text('common.roles.' + value);
  if (field === 'moderationStatus' && ['active', 'blocked'].includes(value))
    return text(value === 'blocked' ? 'admin.workflow.moderation.blocked' : 'admin.workflow.moderation.active');
  if (field === 'status' && value === 'pending' && targetType === 'account') return text('admin.accounts.pending_verification');
  if (field === 'status' && Object.hasOwn(statusLabels, value)) return text(statusLabels[value]);
  if (typeof value === 'number') return new Intl.NumberFormat(currentLocale()).format(value);
  return escapeHtml(String(value));
}

function snapshot(key, data, targetType) {
  if (!data) return '';
  return `<div><strong>${text(key)}</strong><dl class="admin-record-fields">
    ${Object.entries(stateFields).filter(([field]) => Object.hasOwn(data, field))
      .map(([field, label]) => dataField(label, snapshotValue(field, data[field], targetType))).join('')}
  </dl></div>`;
}

function auditItem(item) {
  const date = text('common.values.date', { date: { format: 'date', value: item.at,
    options: { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' } } });
  const target = item.targetType === 'account'
    ? `<a href="/admin/accounts?id=${encodeURIComponent(item.targetId)}" data-link>${escapeHtml(item.targetId)}</a>`
    : escapeHtml(item.targetId);
  const actionLabel = Object.hasOwn(actionLabels, item.action) ? actionLabels[item.action] : null;
  const targetLabel = Object.hasOwn(targetLabels, item.targetType) ? targetLabels[item.targetType] : null;
  const action = actionLabel ? `<strong>${text(actionLabel)}</strong> <small>${escapeHtml(item.action)}</small>`
    : `<strong>${escapeHtml(item.action)}</strong>`;
  return `<li class="admin-module__item admin-audit-record">${action}<dl class="admin-record-fields">
    ${dataField('admin.audit.timeUtc', date)}${dataField('admin.audit.actor', escapeHtml(item.actorId))}
    ${dataField('admin.audit.targetType', targetLabel ? text(targetLabel) : escapeHtml(item.targetType))}${dataField('admin.audit.target', target)}
    ${item.reason ? dataField('admin.audit.reason', text('admin.audit.reason.' + item.reason)) : ''}
  </dl>${item.before || item.after ? `<details class="admin-audit-record__changes">
    <summary>${text('admin.audit.changes')}</summary><div class="admin-record-fields">
    ${snapshot('admin.audit.before', item.before, item.targetType)}${snapshot('admin.audit.after', item.after, item.targetType)}
  </div></details>` : ''}
  <div class="admin-module__toolbar"><button type="button" class="btn btn--outline" data-audit-target-type="${escapeHtml(item.targetType)}"
    data-audit-target-id="${escapeHtml(item.targetId)}">${text('admin.audit.sameTarget')}</button></div></li>`;
}

export function mountAdminAudit(host, { api = defaultApi } = {}) {
  const lifetime = new AbortController();
  let request;
  let currentPage = 1;
  host.innerHTML = `<section class="admin-module admin-module-ui">
    <h1>${text('admin.audit.title')}</h1>
    <form class="admin-filter-panel admin-filter-panel--audit">
      <div class="admin-module__filters admin-filter-grid">${filters.map(([name, key, type]) => fieldMarkup(text(key), inputMarkup({
        name, type, maxlength: 100, list: ['action', 'targetType'].includes(name) ? 'admin-audit-' + name : null
      }))).join('')}</div>
      ${optionList('admin-audit-action', actionLabels)}${optionList('admin-audit-targetType', targetLabels)}
      <div class="admin-module__toolbar">${buttonMarkup({ class: 'btn btn--dark', type: 'submit' }, text('admin.audit.filter'))}</div>
    </form>
    <div data-audit-results aria-live="polite"></div>
    <div class="admin-module__toolbar">
      <button class="btn btn--outline" type="button" data-audit-page="-1" disabled>${text('admin.audit.previous')}</button>
      <button class="btn btn--outline" type="button" data-audit-page="1" disabled>${text('admin.audit.next')}</button>
    </div>
  </section>`;
  const form = host.querySelector('form');
  const results = host.querySelector('[data-audit-results]');
  const [previous, next] = host.querySelectorAll('[data-audit-page]');
  const url = new URLSearchParams(globalThis.location?.search);
  for (const [name] of filters) form.elements[name].value = url.get(name) ?? '';
  let applied = new URLSearchParams(new FormData(form));
  async function load(page) {
    request?.abort();
    const pending = request = new AbortController();
    const signal = AbortSignal.any([lifetime.signal, pending.signal]);
    const query = new URLSearchParams({ page: String(page) });
    for (const [key, value] of applied) if (value.trim()) query.set(key, value.trim());
    previous.disabled = next.disabled = true;
    results.innerHTML = `<p>${text('admin.workspace.metricLoading')}</p>`;
    try {
      const { items, pagination, storage } = await api.get(`/auth/admin/audit?${query}`, { signal });
      if (signal.aborted) return;
      currentPage = pagination.page;
      previous.disabled = currentPage <= 1;
      next.disabled = currentPage >= pagination.totalPages;
      if (!storage.available) results.innerHTML = `<p role="status">${text('admin.audit.storage')}</p>`;
      else if (!items.length) results.innerHTML = `<p>${text('admin.audit.empty')}</p>`;
      else results.innerHTML = `<p>${text('admin.audit.page', { page: currentPage, total: pagination.totalPages })}</p><ol class="admin-module__list">${items.map(auditItem).join('')}</ol>`;
    } catch {
      if (!signal.aborted) results.innerHTML = `<p role="alert">${text('admin.audit.loadError')}</p>`;
    }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    applied = new URLSearchParams(new FormData(form));
    void load(1);
  }, { signal: lifetime.signal });
  results.addEventListener('click', event => {
    const trigger = event.target.closest('[data-audit-target-type]');
    if (!trigger) return;
    form.elements.targetType.value = trigger.dataset.auditTargetType;
    form.elements.targetId.value = trigger.dataset.auditTargetId;
    form.requestSubmit();
    form.elements.targetId.focus();
  }, { signal: lifetime.signal });
  previous.addEventListener('click', () => { void load(currentPage - 1); }, { signal: lifetime.signal });
  next.addEventListener('click', () => { void load(currentPage + 1); }, { signal: lifetime.signal });
  return { ready: load(1), dispose: () => lifetime.abort() };
}
