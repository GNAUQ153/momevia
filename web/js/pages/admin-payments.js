import { selectMarkup } from '../ui/select.js';
import { inputMarkup } from '../ui/controls.js';
import { message, moneyText, text } from "../core/i18n.js";
import { escapeHtml as e } from '../core/api.js';
import { refundAdminPanel } from './refund-review.js';

function dateValue(value) {
  const mysqlUtc = typeof value === 'string' && /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:\.\d{1,3})?$/.test(value);
  const instant = mysqlUtc ? value.replace(' ', 'T') + 'Z' : value;
  return instant && Number.isFinite(new Date(instant).getTime())
    ? { format: 'date', value: instant, options: { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' } }
    : { format: 'message', key: 'admin.payments.noData' };
}
export const reviewStates = ['pending', 'paid', 'terminal_review', 'provider_error', 'invalid_response', 'mismatch', 'settlement_error'];
const stateValue = (state, fallback) => reviewStates.includes(state)
  ? { format: 'message', key: `admin.payments.state.${state}` }
  : state || { format: 'message', key: fallback };
const providerLabels = { momo: 'MoMo', payos: 'payOS / VietQR' };

export function filterPendingReviews(orders, { search = '', provider = 'all', outcome = 'all' } = {}) {
  const q = String(search).trim().toLowerCase();
  return (Array.isArray(orders) ? orders : []).filter(order =>
    (provider === 'all' || order.provider === provider) &&
    (outcome === 'all' || (outcome === 'needs-review'
      ? ![null, undefined, '', 'pending', 'paid'].includes(order.lastInquiryOutcome)
      : order.lastInquiryOutcome === outcome)) &&
    (!q || String(order.orderId || '').toLowerCase().includes(q)));
}

export function paymentReviewRows(orders, filters = {}) {
  const matches = filterPendingReviews(orders, filters);
  if (!matches.length) return `<div class="empty-state empty-state--panel" role="status">
    <h3>${text("admin.payments.empty")}</h3><p>${text("admin.payments.emptyHint")}</p>
  </div>`;
  return matches.map(order => `<article class="payment-review-card admin-record admin-record--payment" data-payment-order="${e(order.orderId)}">
    <div class="payment-review-card__main">
      <div><span class="payment-review-card__label">${text("admin.payments.orderId")}</span>
        <strong class="payment-review-card__id">${e(order.orderId)}</strong></div>
      <strong class="payment-review-card__amount">${moneyText(order.amountVnd)}</strong>
    </div>
    <div class="payment-review-card__meta">
      <span>${order.provider ? e(providerLabels[order.provider] || order.provider) : text('admin.payments.methodUnknown')}</span>
      <span>${text(order.sandbox ? 'admin.payments.env.sandbox' : 'admin.payments.env.live')}</span>
      <span>${text('admin.payments.pendingSince', { date: dateValue(order.pendingSince) })}</span>
      <span>${text('admin.payments.reconciliation', { state: stateValue(order.lastInquiryOutcome, 'admin.payments.noAttempt') })}</span>
      ${order.lastInquiryAt ? `<span>${text('admin.payments.lastAttempt', { date: dateValue(order.lastInquiryAt) })}</span>` : ''}
    </div>
    <div class="payment-review-card__actions">
      <button class="btn btn--outline" type="button" data-action="admin-payment-audit" data-order-id="${e(order.orderId)}">${text("admin.payments.showAudit")}</button>
    </div>
    <div class="payment-review-card__audit" data-payment-audit hidden aria-live="polite"></div>
  </article>`).join('');
}

export function paymentAuditRows(attempts) {
  if (!Array.isArray(attempts) || !attempts.length)
    return `<p class="helper-text">${text("admin.payments.auditEmpty")}</p>`;
  return `<h3>${text("admin.payments.auditTitle")}</h3>
    <p>${text('admin.payments.auditScope', { count: attempts.length })}</p>
    <ol class="payment-audit-list">${attempts.map(item => `<li>
    <span>${text('common.values.date', { date: dateValue(item.checkedAt) })}</span><strong>${text('admin.payments.outcomeValue', { outcome: stateValue(item.outcome, 'admin.payments.unknownState') })}</strong>
  </li>`).join('')}</ol>`;
}

export function adminFinancePanel(finance) {
  if (!finance) return `<p role="status">${text('finance.unavailable')}</p>`;
  return `<section class="finance-panel admin-data-panel" aria-labelledby="admin-payment-finance-title">
    <h2 id="admin-payment-finance-title">${text('finance.admin.title')}</h2>
    <div class="finance-panel__groups">${['live', 'sandbox'].map(group => {
    const data = finance.summary?.[group];
    return `<article class="finance-panel__group"><h3>${text('finance.group.' + group)}</h3>
        <p>${Number.isSafeInteger(data?.orders) ? text('finance.orders', { count: data.orders }) : text('common.values.noData')}</p>
        <div class="finance-metric"><span>${text('finance.gross')}</span><strong>${moneyText(data?.grossVnd)}</strong></div>
        <div class="finance-metric"><span>${text('finance.platform')}</span><strong>${moneyText(data?.platformFeeVnd)}</strong></div>
        <div class="finance-metric"><span>${text('finance.creatorShare')}</span><strong>${moneyText(data?.creatorVnd)}</strong></div>
      </article>`;
  }).join('')}</div>
    ${finance.missingSaleEntries ? `<p role="status">${text('finance.admin.missing', { count: finance.missingSaleEntries })}</p>` : ''}
    <p class="finance-panel__notice" role="note">${text('finance.disclaimer')}</p>
  </section>`;
}


// Danh sách đối soát ngoại lệ: chỉ hiển thị các cờ sai lệch đã xác định ở máy chủ.
const auditIssueKeys = new Set(['intent', 'receipt', 'entitlement', 'creatorSale', 'split']);
export function adminReconciliationPanel(audit) {
  const intro = `<div><h2 id="admin-payment-exceptions-title">${text('finance.audit.title')}</h2><p>${text('finance.audit.intro')}</p></div>`;
  if (!audit) return `<section id="admin-payment-exceptions" class="finance-audit" aria-labelledby="admin-payment-exceptions-title">
    <div class="finance-audit__heading">${intro}</div><p role="status">${text('finance.audit.unavailable')}</p></section>`;
  const records = Array.isArray(audit.records) ? audit.records : [];
  return `<section id="admin-payment-exceptions" class="finance-audit" aria-labelledby="admin-payment-exceptions-title">
    <div class="finance-audit__heading">${intro}
      ${records.length ? `<button class="btn btn--outline" type="button" data-action="admin-finance-export">${text('finance.export.csv')}</button>` : ''}
    </div>
    <p class="finance-audit__limit" role="status">${text('finance.audit.scanned', { count: records.length, limit: Number(audit.scanLimit) })}</p>
    ${records.length ? `<div class="finance-audit__list">${records.map(row => `<article class="finance-audit__item payment-review-card">
      <div class="finance-audit__top"><strong>${text('finance.audit.order')} <code class="payment-review-card__id">${e(row.orderId)}</code></strong>
        <span>${text(row.sandbox ? 'finance.group.sandbox' : 'finance.group.live')}</span></div>
      <div class="finance-audit__meta"><span>${providerLabels[row.provider] ? e(providerLabels[row.provider]) : text('admin.payments.methodUnknown')}</span>
        <span>${moneyText(row.amountVnd)}</span>
        <span>${text('common.values.date', { date: dateValue(row.createdAt) })}</span></div>
      <ul class="finance-audit__issues">${(Array.isArray(row.issues) ? row.issues : [])
      .filter(issue => auditIssueKeys.has(issue))
      .map(issue => `<li>${text('finance.audit.issue.' + issue)}</li>`).join('')}</ul>
      ${row.orderId ? `<div class="payment-review-card__actions">
        <button class="btn btn--outline" type="button" data-action="admin-payment-audit" data-order-id="${e(row.orderId)}">${text('admin.payments.showAudit')}</button>
      </div><div class="payment-review-card__audit" data-payment-audit hidden aria-live="polite"></div>` : ''}
    </article>`).join('')}</div>` : `<p>${text('finance.audit.empty')}</p>`}
    <p class="finance-panel__notice" role="note">${text('finance.audit.disclaimer')}</p>
  </section>`;
}

export function adminPaymentsPage(orders = [], { error = null, finance = null, audit = null, refunds = null, refundPage = {}, storageConfigured = true } = {}) {
  const list = Array.isArray(orders) ? orders : [];
  const showExceptions = storageConfigured || Boolean(audit);
  const showRefunds = storageConfigured || Array.isArray(refunds);
  return `<section class="section admin-payments admin-module-ui"><div class="container">
    <div class="admin-payments__heading"><div><h1>${text("shell.pages.adminPayments")}</h1>
      <p>${text("admin.payments.intro")} · ${text('admin.payments.timeZoneUtc')}</p></div>
      <button class="btn btn--outline" type="button" data-action="admin-payment-refresh">${text("admin.payments.refresh")}</button></div>
    <div class="admin-module__toolbar">
      <a href="/admin/orders" data-link>${text('admin.orders.title')}</a>
      ${showExceptions ? `<a href="#admin-payment-exceptions">${text('finance.audit.title')}</a>` : ''}
      ${showRefunds ? `<a href="#admin-payment-refunds">${text('refund.admin.title')}</a>` : ''}
    </div>
    ${!storageConfigured ? `<p role="status">${text('admin.payments.storageUnconfigured')}</p>` : `
    <section class="admin-data-panel admin-payments__monitor">
    <div class="admin-payments__summary"><strong>${error ? '-' : list.length}</strong><h2>${text("admin.payments.summary")}</h2></div>
    ${error ? `<p role="alert">${typeof error === 'string' ? e(error) : text(error.key, error.params)}</p>` : `<div class="admin-payments__filters admin-filter-bar">
      <label for="admin-payment-search">${text("admin.payments.search")}
        ${inputMarkup({ id: 'admin-payment-search', type: 'search', autocomplete: 'off',
          placeholder: message('admin.payments.searchHint'), maxlength: 100 })}</label>
      <label for="admin-payment-provider">${text("admin.payments.method")}
        ${selectMarkup({ id: 'admin-payment-provider' }, `<option value="all">${text("admin.payments.filterAll")}</option><option value="momo">MoMo</option><option value="payos">payOS / VietQR</option>`)}</label>
      <label for="admin-payment-outcome">${text("admin.payments.outcome")}
        ${selectMarkup({ id: 'admin-payment-outcome' }, `<option value="all">${text("admin.payments.filterAll")}</option><option value="needs-review">${text("admin.payments.checkNeeded")}</option><option value="pending">${text("admin.payments.stillWaiting")}</option>`)}</label>
    </div>
    <p class="admin-payments__count" id="admin-payment-result-count" role="status">${text('admin.payments.count', { visible: list.length, total: list.length })}</p>
    <div class="admin-payments__list" id="admin-payment-results">${paymentReviewRows(list)}</div>`}
    <div class="admin-payments__notice" role="note">${text('admin.payments.monitorOnly')}</div>
    </section>`}
    ${storageConfigured || finance ? adminFinancePanel(finance) : ''}
    ${showExceptions ? adminReconciliationPanel(audit) : ''}
    ${showRefunds ? `<div id="admin-payment-refunds">${refundAdminPanel(refunds, refundPage)}</div>` : ''}
    <div class="admin-module__toolbar"><a href="/admin" data-link>${text("admin.payments.back")}</a></div>
  </div></section>`;
}
