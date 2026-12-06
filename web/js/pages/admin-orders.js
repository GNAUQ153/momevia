import { escapeHtml as e } from '../core/api.js';
import { currentLocale, moneyText, text } from '../core/i18n.js';
import { buttonMarkup, fieldMarkup, inputMarkup } from '../ui/controls.js';

const filters = [
  ['userId', 'admin.orders.account', 'text'], ['order', 'admin.orders.code', 'text'],
  ['provider', 'admin.orders.provider', 'text'], ['from', 'admin.orders.from', 'date'],
  ['to', 'admin.orders.to', 'date'],
];
const states = {
  active: 'admin.orders.entitlement.active', revoked: 'admin.orders.entitlement.revoked',
  inactive: 'admin.orders.entitlement.inactive', none: 'admin.orders.entitlement.none',
};
const providers = { momo: 'MoMo', payos: 'payOS', local_demo_only: 'admin.orders.providerDemo' };
const refunds = {
  submitted: 'refund.status.submitted', in_review: 'refund.status.in_review',
  awaiting_provider: 'refund.status.awaiting_provider', closed_declined: 'refund.status.closed_declined',
};
const orderStatus = {
  paid: 'admin.payments.state.paid', pending_payment: 'admin.payments.state.pending',
  demo_paid: 'admin.orders.demoPaid', refunded: 'admin.orders.refunded',
};
const date = value => value && Number.isFinite(new Date(value).valueOf()) ? text('common.values.date', { date: {
  format: 'date', value, options: { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' },
} }) : text('admin.payments.noData');
const metric = (key, value) => `<div class="finance-metric"><span>${text(key)}</span><strong>${value}</strong></div>`;
const field = (key, value) => `<div><dt>${text(key)}</dt><dd>${value}</dd></div>`;

function refundValue(item, storage) {
  if (item.refund) return text(refunds[item.refund.status] || 'refund.status.unknown');
  return text(storage.refundReviewConfigured ? 'admin.orders.noRefund' : 'admin.payments.storageUnconfigured');
}

function orderItem(item, storage) {
  const provider = item.provider === 'local_demo_only' ? text(providers[item.provider])
    : e(providers[item.provider] || item.provider || '');
  const environment = item.test == null ? 'common.values.noData'
    : item.test ? 'finance.group.sandbox' : 'finance.group.live';
  return `<li class="admin-module__item payment-review-card admin-order-entry">
    <div class="admin-module-heading">
      <div class="admin-record__primary"><strong>${e(item.title || item.templateId || item.orderId)}</strong><small>${e(item.orderId)}</small></div>
      <strong class="payment-review-card__amount">${moneyText(item.grossVnd)}</strong>
    </div>
    <dl class="admin-record-fields">${field('admin.orders.account', item.userId
      ? `<a href="/admin/accounts?id=${encodeURIComponent(item.userId)}" data-link>${e(item.userId)}</a>`
      : text('common.values.noData'))}
      ${item.templateId ? field('admin.orders.template', e(item.templateId)) : ''}
      ${field('admin.orders.provider', provider)}${field('admin.orders.created', date(item.createdAt))}
      ${field('admin.orders.environment', text(environment))}
      ${field('admin.orders.status', orderStatus[item.status] ? text(orderStatus[item.status]) : e(item.status))}
      ${field('admin.orders.entitlement', text(states[item.entitlementState]))}
      ${field('refund.admin.title', refundValue(item, storage))}
    </dl>
    ${item.refund || item.operatorReview ? `<div class="admin-module__toolbar">
      ${item.refund ? `<button class="btn btn--outline" type="button" data-action="admin-refund-history" data-request-id="${e(item.refund.id)}">${text('refund.admin.history')}</button>` : ''}
      ${item.operatorReview ? `<button class="btn btn--outline" type="button" data-action="admin-payment-audit" data-order-id="${e(item.orderId)}">${text('admin.payments.showAudit')}</button>` : ''}
    </div>` : ''}
    ${item.operatorReview ? '<div data-payment-audit hidden aria-live="polite"></div>' : ''}
  </li>`;
}

function report({ items, pagination, storage, summary }) {
  const number = new Intl.NumberFormat(currentLocale());
  return `<div class="finance-panel admin-data-panel"><h2>${text('admin.orders.summary')}</h2><div class="admin-metric-grid">
    ${metric('admin.orders.count', number.format(summary.orders))}
    ${metric('admin.orders.gross', moneyText(summary.grossVnd))}
    ${metric(states.active, number.format(summary.active))}
    ${metric(states.inactive, number.format(summary.inactive))}
    ${metric(states.revoked, number.format(summary.revoked))}
    </div>
    <p>${text(storage.entitlementBasis === 'legacy_orders' ? 'admin.orders.legacyBasis' : 'admin.orders.mysqlBasis')}</p>
  </div>
  ${items.length ? `<ol class="admin-module__list">${items.map(item => orderItem(item, storage)).join('')}</ol>`
    : `<p role="status">${text('admin.orders.empty')}</p>`}
  <p>${text('admin.orders.pages', { page: pagination.page, pages: pagination.totalPages, count: pagination.total })}</p>`;
}

export function mountAdminOrders(host, { api }) {
  const life = new AbortController();
  let pending, current = 1;
  host.innerHTML = `<section class="admin-module admin-module-ui">
    <h1>${text('admin.orders.title')}</h1>
    <form class="admin-filter-panel"><div class="admin-module__filters admin-filter-grid">${filters.map(([name, key, type]) =>
      fieldMarkup(text(key), inputMarkup({ type, name, maxlength: 128, list: name === 'provider' ? 'admin-order-providers' : null }))
    ).join('')}</div>
    <datalist id="admin-order-providers"><option value="momo">MoMo</option><option value="payos">payOS</option>
      <option value="local_demo_only">${text('admin.orders.providerDemo')}</option></datalist>
    <div class="admin-module__toolbar">${buttonMarkup({ class: 'btn btn--dark', type: 'submit' }, text('admin.workflow.filter'))}
      <a href="/admin/payments" data-link>${text('shell.pages.adminPayments')}</a></div></form>
    <div data-orders-results aria-live="polite"></div>
    <div class="admin-module__toolbar">
      <button type="button" class="btn btn--outline" data-orders-page="-1" disabled>${text('admin.workflow.previous')}</button>
      <button type="button" class="btn btn--outline" data-orders-page="1" disabled>${text('admin.workflow.next')}</button>
    </div>
  </section>`;
  const form = host.querySelector('form');
  const results = host.querySelector('[data-orders-results]');
  const [previous, next] = host.querySelectorAll('[data-orders-page]');
  const url = new URLSearchParams(globalThis.location?.search);
  for (const [name] of filters) form.elements[name].value = url.get(name) ?? '';
  let applied = new URLSearchParams(new FormData(form));
  async function load(page) {
    pending?.abort();
    pending = new AbortController();
    const signal = AbortSignal.any([life.signal, pending.signal]);
    const query = new URLSearchParams(applied);
    query.set('page', page);
    previous.disabled = next.disabled = true;
    results.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    try {
      const response = await api.get('/checkout/admin/orders?' + query, { signal });
      if (signal.aborted) return;
      current = response.pagination.page;
      previous.disabled = current <= 1;
      next.disabled = current >= response.pagination.totalPages;
      results.innerHTML = report(response);
    } catch (error) {
      if (!signal.aborted) {
        results.innerHTML = `<p role="alert">${text(error.status === 400 ? 'errors.validation' : 'admin.orders.unavailable')}</p>`;
      }
    }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    applied = new URLSearchParams(new FormData(form));
    void load(1);
  }, { signal: life.signal });
  previous.addEventListener('click', () => void load(current - 1), { signal: life.signal });
  next.addEventListener('click', () => void load(current + 1), { signal: life.signal });
  return { ready: load(1), dispose: () => life.abort() };
}
