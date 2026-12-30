import { api as publicApi } from '../../core/api.js';
import { cardPlanQuote } from '../../shared/card-plan.js';
import { currentLocale, formatCurrency, onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';
import { bundleItemType } from './bundles.js';
import { canCheckPayment, checkoutLink, checkPayment } from './checkout.js';

const community = '/designs/community';
const creator = '/designs/creator';
const admin = '/designs/admin/community';
const maxAmount = 999999999;
const copy = {
  purchase: ['Mua mẫu', 'Buy template'],
  separatePlan: ['Giá mẫu được tính riêng với Gói thiệp.', 'The template price is separate from the Card Plan.'],
  templateAmount: ['Giá mẫu', 'Template price'],
  quoteUntil: ['Báo giá có hiệu lực đến', 'Quote valid until'],
  quoteExpired: ['Báo giá đã hết hạn. Hãy lấy báo giá mới.', 'This quote has expired. Request a new quote.'],
  quoteRefresh: ['Lấy báo giá mới', 'Request a new quote'],
  checkout: ['Tạo đơn mua', 'Create purchase order'],
  order: ['Đơn mua mẫu', 'Template order'],
  orderWait: ['Sau khi chuyển khoản, bạn có thể kiểm tra thanh toán tại đây hoặc mở lại đơn từ Sao kê và đơn mua.',
    'After paying, you can check payment here or reopen the order from Statements and purchases.'],
  refresh: ['Tải lại trạng thái', 'Refresh status'],
  openOrder: ['Xem đơn', 'View order'],
  openDraft: ['Mở bản nháp', 'Open draft'],
  loading: ['Đang tải dữ liệu…', 'Loading data…'],
  loadError: ['Chưa tải được dữ liệu. Hãy thử lại.', 'The data could not be loaded. Try again.'],
  quoteForbidden: ['Không thể mua mẫu này bằng tài khoản hiện tại.', 'This account cannot purchase this template.'],
  error: ['Chưa lưu được thao tác. Hãy kiểm tra lại trạng thái.', 'The change could not be saved. Check the current status.'],
  conflict: ['Dữ liệu đã thay đổi. Tải lại để đối chiếu trước khi tiếp tục.', 'The data has changed. Refresh it before continuing.'],
  saved: ['Đã ghi nhận thao tác.', 'Change recorded.'],
  paymentChecked: ['Đã cập nhật trạng thái thanh toán.', 'Payment status updated.'],
  statement: ['Sao kê và đơn mua', 'Statements and purchases'],
  finance: ['Đối soát Creator', 'Creator reconciliation'],
  purchases: ['Mẫu đã đặt mua', 'Template purchases'],
  balances: ['Số dư Creator', 'Creator balances'],
  revenueVnd: ['Doanh thu sau hoàn', 'Revenue after refunds'],
  feeVnd: ['Phụ phí giao dịch', 'Transaction fees'],
  creditedVnd: ['Tiền ghi nhận ròng', 'Net credited'],
  pendingVnd: ['Chờ đối soát', 'Pending settlement'],
  availableVnd: ['Khả dụng', 'Available'],
  heldVnd: ['Đang giữ để rút', 'Held for payout'],
  withdrawnVnd: ['Đã rút', 'Withdrawn'],
  refundedVnd: ['Đã hoàn', 'Refunded'],
  deficitVnd: ['Số dư cần bù', 'Outstanding deficit'],
  amountVnd: ['Số tiền (đồng)', 'Amount (VND)'],
  balanced: ['Sao kê cân bằng', 'Ledger balanced'],
  imbalanced: ['Sao kê cần đối soát', 'Ledger needs reconciliation'],
  entries: ['Phát sinh sao kê', 'Statement activity'],
  payouts: ['Yêu cầu rút tiền', 'Payout requests'],
  payout: ['Gửi yêu cầu rút tiền', 'Request payout'],
  bankBin: ['Mã ngân hàng (6 chữ số)', 'Bank code (6 digits)'],
  accountNumber: ['Số tài khoản nhận (4–30 chữ số)', 'Payout account number (4–30 digits)'],
  accountName: ['Tên chủ tài khoản nhận', 'Payout account holder'],
  destinationInvalid: ['Nhập tên chủ tài khoản từ 2 đến 100 ký tự theo thông tin ngân hàng.', 'Enter the account holder name as shown by the bank, from 2 to 100 characters.'],
  bankReference: ['Mã tham chiếu giao dịch ngân hàng', 'Bank transaction reference'],
  bankReferenceRequired: ['Nhập mã giao dịch ngân hàng từ 3 đến 100 ký tự.', 'Enter the bank transaction reference in 3 to 100 characters.'],
  refundHelp: ['Thực hiện hoàn tiền qua ngân hàng, sau đó lưu mã giao dịch để đối soát.', 'Send the refund through the bank, then record its reference for reconciliation.'],
  payoutReady: ['Yêu cầu rút tiền tạm thời chưa khả dụng.', 'Payout requests are temporarily unavailable.'],
  costs: ['Chi phí sáng tạo', 'Creative costs'],
  saveCost: ['Duyệt chi phí', 'Approve cost'],
  costVnd: ['Chi phí (đồng)', 'Cost (VND)'],
  sourceId: ['Mã chứng từ', 'Evidence reference'],
  orders: ['Đơn bán', 'Sales orders'],
  owners: ['Số dư chờ đối soát', 'Pending Creator balances'],
  rate: ['Mức phụ phí cấu hình', 'Configured fee rate'],
  refund: ['Xác nhận đã hoàn tiền', 'Confirm refund'],
  refundUncredited: ['Xác nhận đã hoàn toàn bộ khoản chưa ghi sổ', 'Confirm full refund of uncredited payment'],
  release: ['Chuyển số dư sang khả dụng', 'Release to available balance'],
  approvePayout: ['Duyệt và chi qua payOS', 'Approve and send via payOS'],
  checkPayout: ['Kiểm tra trạng thái chi', 'Check payout status'],
  rejectPayout: ['Từ chối yêu cầu', 'Decline request'],
  confirmPayout: ['Duyệt và gửi lệnh chi qua payOS?', 'Approve and send this payout via payOS?'],
  paidPayoutStatus: ['Đã chi', 'Disbursed'],
  pending: ['Chờ xác nhận', 'Awaiting confirmation'],
  paid: ['Đã thanh toán', 'Paid'],
  failed: ['Thất bại', 'Failed'],
  expired: ['Hết hạn', 'Expired'],
  refunded: ['Đã hoàn', 'Refunded'],
  review: ['Cần đối soát', 'Review required'],
  held: ['Đang giữ', 'Held'],
  unknown: ['Chưa rõ kết quả', 'Result unknown'],
  sale: ['Bán mẫu', 'Template sale'],
  adjustment: ['Điều chỉnh', 'Adjustment'],
  hold: ['Giữ số dư', 'Balance hold'],
  empty: ['Chưa có dữ liệu.', 'No records yet.'],
  payoutDisabled: ['Chức năng yêu cầu rút hiện chưa mở.', 'Payout requests are currently unavailable.'],
};

const t = key => copy[key][currentLocale() === 'en' ? 1 : 0];
const money = value => Number.isSafeInteger(value) ? e(formatCurrency(value)) : '—';
const label = value => ['signIn', 'paymentUnavailable'].includes(value) ? c(value) : Object.hasOwn(copy, value) ? t(value) : e(value);
const dates = value => {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat(currentLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(date) : '';
};

function action(name, text, disabled = false) {
  return `<button type="button" class="btn btn--outline" data-market="${name}"${disabled ? ' disabled' : ''}>${t(text)}</button>`;
}

function feedback(message, success = false) {
  if (!message) return '';
  return `<p class="creator-feedback" data-market-feedback data-tone="${success ? 'success' : 'error'}" role="${success ? 'status' : 'alert'}" tabindex="-1">${label(message)}</p>`;
}

function navigation(path, navigate) {
  if (navigate) navigate(path);
  else location.assign(path);
}

export function openPurchase(trigger, { api, signal, work, navigate }) {
  return purchaseDialog(trigger, { api, signal, work, navigate });
}

function purchaseDialog(trigger, { api, signal, work, existing, navigate, refreshOnOpen = false, onUpdate }) {
  if (signal?.aborted) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'creator-page creator-price confirm-dialog';
  dialog.setAttribute('aria-labelledby', 'creator-purchase-title');
  const life = new AbortController();
  const current = () => dialog.open && !life.signal.aborted && !signal?.aborted;
  let order = existing;
  let estimate, paused = false, includePlan = false;
  let quote;
  let mutationId;
  let busy = false;
  let loading = false;
  let message = '';
  let updated = false;

  function render(focus = false) {
    if (!current()) return;
    const active = dialog.contains(document.activeElement) ? document.activeElement?.dataset.market : null;
    const unavailable = loading || busy;
    const checkout = checkoutLink(order);
    const bundle = (order ?? quote ?? work)?.kind === 'bundle';
    const items = (order ?? quote ?? work)?.items;
    const expires = dates(quote?.expiresAt);
    const expired = quote && Date.parse(quote.expiresAt) <= Date.now();
    dialog.innerHTML = `<div class="confirm-dialog__body">
      <span class="confirm-dialog__icon" aria-hidden="true">${icon('receipt', 22)}</span>
      <h2 id="creator-purchase-title">${order ? t('order') : bundle ? c('bundleBuy') : t('purchase')}</h2>
      <p><strong>${e(work?.title ?? existing?.title)}</strong></p>
      <p>${t('separatePlan')}</p>
      ${quote || order ? `<dl class="confirm-dialog__rows">
        <div><dt>${bundle ? c('bundlesTitle') : t('templateAmount')}</dt><dd>${money(order?.amountVnd ?? quote?.amountVnd)}</dd></div>
        ${order ? `<div><dt>${t('order')}</dt><dd>${label(order.status)}<br><small>${e(order.id)}</small></dd></div>`
          : expires ? `<div><dt>${t('quoteUntil')}</dt><dd>${e(expires)}</dd></div>` : ''}
      </dl>` : ''}
      ${bundle && items ? `<p class="creator-help">${c('bundleScope')}</p>
        <ol>${items.map(item => `<li>${e([bundleItemType(item.kind), item.title].filter(Boolean).join(' · '))}
          ${item.owned ? ' · ' + c('bundleAlreadyOwned') : ''}
          ${order?.status === 'paid' ? `<button type="button" class="btn btn--outline" data-market="use" data-order-item="${e(item.id)}"
            ${unavailable ? 'disabled' : ''}>${item.used ? t('openDraft') : c('openBundleItem')}</button>` : ''}
        </li>`).join('')}</ol>` : ''}
      ${quote && !order && estimate ? `<label class="creator-work-rights"><input type="checkbox" data-plan-estimate${includePlan ? ' checked' : ''}>
        ${currentLocale() === 'vi' ? 'Ước tính thêm Gói thiệp' : 'Estimate a separate Card Plan'} (${estimate.recipients}) · ${money(estimate.amountVnd)}</label>
        <p data-estimated-total>${currentLocale() === 'vi' ? 'Tổng dự kiến' : 'Estimated total'} · <strong>${money(quote.amountVnd + (includePlan ? estimate.amountVnd : 0))}</strong></p>
        <small>${currentLocale() === 'vi' ? 'Giá Gói thiệp được kiểm tra lại khi gửi.' : 'Card Plan pricing is confirmed when sending.'}</small>` : ''}
      ${paused && !order ? `<p>${currentLocale() === 'vi' ? 'Đang tạm dừng mua Gói thiệp.' : 'Card Plan purchases are paused.'}</p>` : ''}
      ${feedback(message, message === 'paymentChecked')}
      ${loading ? `<p role="status">${t('loading')}</p>` : ''}
      ${order?.status === 'pending' ? `<p>${checkout ? t('orderWait') : c('paymentLinkPending')}</p>` : ''}
      ${expired && !order ? `<p role="status">${t('quoteExpired')}</p>` : ''}
      <div class="confirm-dialog__actions">
        <button type="button" class="btn btn--outline" data-market="close"${busy ? ' disabled' : ''}>${c('dialogClose')}</button>
        ${unavailable ? '' : checkout}
        ${canCheckPayment(order) ? `<button type="button" class="btn btn--outline" data-market="check"${unavailable ? ' disabled' : ''}>${c('paymentCheck')}</button>`
          : order ? action('refresh', 'refresh', unavailable) : action('quote', 'quoteRefresh', unavailable || Boolean(quote && !expired && mutationId))}
        ${!order && quote && !expired ? action('checkout', 'checkout', unavailable) : ''}
        ${order?.status === 'paid' && !bundle ? action('use', 'openDraft', unavailable) : ''}
      </div>
    </div>`;
    if (focus) (dialog.querySelector('[data-market-feedback]') || dialog.querySelector('[data-market="close"]'))?.focus();
    else if (active) dialog.querySelector(`[data-market="${active}"]`)?.focus({ preventScroll: true });
  }

  async function request(task, { write = false, focus = false, quoting = false } = {}) {
    if (busy || loading || !current()) return;
    busy = write;
    loading = !write;
    message = '';
    render(focus);
    try { await task(); }
    catch (error) {
      if (current()) message = error.status === 401 ? 'signIn' : error.status === 409 ? 'conflict'
        : quoting && error.status === 403 ? 'quoteForbidden' : error.status === 503 ? 'paymentUnavailable'
          : write ? 'error' : 'loadError';
    } finally {
      busy = false;
      loading = false;
      render(Boolean(message));
    }
  }

  function getQuote(initial = false) {
    if (!work || order) return;
    void request(async () => {
      const [result, plan] = await Promise.all([
        api.post(`${community}/quotes`, { [work.kind === 'bundle' ? 'bundleId' : 'workId']: work.id, versionId: work.versionId }, { signal: life.signal }),
        publicApi.get('/designs/card-plan/config', { signal: AbortSignal.any([life.signal, AbortSignal.timeout(2500)]) }).catch(() => null),
      ]);
      if (!current()) return;
      quote = result.quote;
      order = result.existing;
      mutationId = undefined;
      paused = plan?.active && plan.purchasePaused;
      estimate = plan?.active && !paused ? cardPlanQuote(plan.settings, null) : null;
    }, { focus: initial, quoting: true });
  }

  function getOrder(initial = false) {
    if (!order) return;
    void request(async () => {
      const result = await api.get(`${community}/orders/${encodeURIComponent(order.id)}`, { signal: life.signal });
      if (current()) {
        updated ||= order.status !== result.order.status;
        order = result.order;
      }
    }, { focus: initial });
  }

  function refreshPayment(initial = false) {
    if (!canCheckPayment(order)) return;
    void request(async () => {
      const result = await checkPayment(api, order.id, life.signal);
      if (current()) {
        updated ||= order.status !== result.order.status;
        order = result.order;
        message = 'paymentChecked';
      }
    }, { write: true, focus: initial });
  }

  function close() { if (dialog.open) dialog.close(); }
  dialog.addEventListener('change', event => {
    if (!event.target.matches('[data-plan-estimate]')) return;
    includePlan = event.target.checked;
    render();
    dialog.querySelector('[data-plan-estimate]')?.focus();
  });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('click', event => {
    if (busy) return;
    const control = event.target.closest('[data-market]');
    const name = control?.dataset.market;
    if (name === 'close' || event.target === dialog) close();
    if (name === 'quote') getQuote();
    if (name === 'refresh') getOrder();
    if (name === 'check') refreshPayment();
    if (name === 'checkout' && quote && !order) void request(async () => {
      mutationId ??= crypto.randomUUID();
      const result = await api.post(`${community}/orders`, { quoteId: quote.id, mutationId }, { signal: life.signal });
      if (current()) order = result.order;
    }, { write: true });
    if (name === 'use' && order?.status === 'paid') void request(async () => {
      const itemId = control.dataset.orderItem;
      const result = await api.post(`${community}/orders/${encodeURIComponent(order.id)}/use`, itemId ? { itemId } : {}, { signal: life.signal });
      if (current()) { close(); navigation(`/design/${encodeURIComponent(result.designId)}`, navigate); }
    }, { write: true });
  });
  const unlocalize = onLocaleChange(() => render());
  signal?.addEventListener('abort', close, { once: true });
  dialog.addEventListener('close', () => {
    life.abort();
    unlocalize();
    signal?.removeEventListener('abort', close);
    dialog.remove();
    if (updated && !signal?.aborted) onUpdate?.();
    if (!signal?.aborted && trigger.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  if (refreshOnOpen && canCheckPayment(order)) refreshPayment(true);
  else if (order) getOrder(true);
  else getQuote(true);
  return close;
}

function heading(text, plural) {
  return `<h3>${t(text)}</h3>${plural || `<p class="creator-panel">${t('empty')}</p>`}`;
}

function numbers(data, names) {
  return `<dl class="creator-community-metrics">${names.filter(name => Number.isSafeInteger(data[name])).map(name =>
    `<div><dt>${t(name)}</dt><dd>${money(data[name])}</dd></div>`).join('')}</dl>`;
}

function amountField(name, value, { max = maxAmount, min = 1 } = {}) {
  return `<label class="creator-field">${t(name)}<input name="${name}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${e(value ?? '')}" required></label>`;
}

function reasonField(value) {
  return `<label class="creator-field">${c('reason')}<textarea name="reason" rows="2" maxlength="300" required>
${e(value ?? '')}</textarea></label>`;
}

function bankReferenceField(value) {
  return `<label class="creator-field">${t('bankReference')}<input name="bankReference" minlength="3" maxlength="100" required value="${e(value)}"></label>`;
}

function payoutFields(draft) {
  return `<label class="creator-field">${t('bankBin')}
    <input name="bankBin" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" value="${e(draft.bankBin)}" required>
  </label><label class="creator-field">${t('accountNumber')}
    <input name="accountNumber" type="text" inputmode="numeric" pattern="[0-9]{4,30}" maxlength="30" value="${e(draft.accountNumber)}" required>
  </label><label class="creator-field">${t('accountName')}
    <input name="accountName" type="text" minlength="2" maxlength="100" value="${e(draft.accountName)}" required>
  </label>`;
}

function payoutDestination(destination) {
  return destination ? `<dl class="creator-community-metrics">${['bankBin', 'accountNumber', 'accountName']
    .map(name => `<div><dt>${t(name)}</dt><dd>${e(destination[name])}</dd></div>`).join('')}</dl>` : '';
}

function submitButton(text, value = '') {
  return `<button class="btn btn--outline" type="submit" value="${value}">${t(text)}</button>`;
}

function adminForm(type, id, contents, disabled) {
  return `<form data-market-finance="${type}" data-market-key="${e(`${type}:${id}`)}" data-id="${e(id)}">
    <fieldset class="creator-fields"${disabled ? ' disabled' : ''}>${contents}</fieldset></form>`;
}

function ledgerUI(host, { api, signal, title, path, body }) {
  const root = document.createElement('section');
  root.className = title === 'statement' ? 'creator-page creator-wrap' : 'creator-page creator-reviews';
  host.replaceChildren(root);
  const current = () => host.contains(root) && !signal?.aborted;
  const drafts = new Map();
  const attempts = new Map();
  let data;
  let busy = false;
  let loading = false;
  let stale = false;
  let message = '';
  let success = false;

  function render(focus = false) {
    if (!current()) return;
    root.innerHTML = `<header class="creator-review-heading"><h2>${t(title)}</h2>
      ${action('reload', 'refresh', busy || loading)}</header>
      ${feedback(message, success)}${loading ? `<p role="status">${t('loading')}</p>` : ''}
      ${data ? body(data, { disabled: loading || busy || stale, drafts }) : ''}`;
    if (focus) (root.querySelector('[data-market-feedback]') || root.querySelector('[data-market="reload"]'))?.focus();
  }

  async function load({ keep = false, focus = false } = {}) {
    if (busy || loading || !current()) return;
    if (!keep) message = '';
    loading = true;
    render();
    try {
      const result = await api.get(path, { signal });
      if (current()) { data = result; stale = false; }
    } catch (error) {
      if (current()) { stale = true; message = error.status === 401 ? 'signIn' : 'loadError'; success = false; }
    } finally {
      loading = false;
      render(focus);
    }
  }

  async function post(url, input, form, identity, successKey = 'saved') {
    if (busy || loading || stale || !current()) return;
    const key = form.dataset.marketKey;
    const fingerprint = JSON.stringify([url, input]);
    if (identity && !attempts.has(fingerprint)) attempts.set(fingerprint, crypto.randomUUID());
    const payload = identity ? { ...input, [identity]: attempts.get(fingerprint) } : input;
    busy = true;
    message = '';
    success = false;
    render();
    try {
      await api.post(url, payload, { signal });
      if (!current()) return;
      attempts.delete(fingerprint);
      drafts.delete(key);
      success = true;
      message = successKey;
    } catch (error) {
      if (!current()) return;
      stale = error.status === 404 || error.status === 409;
      message = stale ? 'conflict' : error.status === 401 ? 'signIn' : error.status === 503 ? 'paymentUnavailable' : 'error';
    } finally {
      busy = false;
      if (success && current()) await load({ keep: true, focus: true });
      else render(true);
    }
  }

  root.addEventListener('input', event => {
    const input = event.target;
    const key = input.form?.dataset.marketKey;
    if (!key || !input.name) return;
    drafts.set(key, { ...drafts.get(key), [input.name]: input.value });
    input.setCustomValidity('');
  }, { signal });
  root.addEventListener('click', event => {
    if (event.target.closest('[data-market="reload"]')) void load({ focus: true });
  }, { signal });
  const remove = onLocaleChange(() => current() ? render() : remove());
  signal?.addEventListener('abort', remove, { once: true });
  return { root, load, post, get data() { return data; } };
}

function statementBody(data, { disabled, drafts }) {
  const purchases = (data.purchases || []).map(order => `<article class="creator-panel creator-review-card">
    <h4>${e(order.title)}</h4><p>${label(order.status)} · ${money(order.amountVnd)}</p>
    <div class="creator-actions"><button type="button" class="btn btn--outline" data-market-order="${e(order.id)}">${t('openOrder')}</button></div>
  </article>`).join('');
  const payouts = (data.payouts || []).map(payout => `<article class="creator-panel creator-review-card">
    <h4>${money(payout.amountVnd)}</h4><p>${label(payout.status === 'paid' ? 'paidPayoutStatus' : payout.status)} · ${e(payout.id)}</p>
  </article>`).join('');
  const entries = (data.entries || []).map(entry => `<article class="creator-panel creator-review-card">
    <h4>${label(entry.type)} · ${e(dates(entry.at))}</h4>${numbers(entry, ['amountVnd', 'feeVnd', 'creditedVnd'])}
  </article>`).join('');
  return `<section class="creator-panel creator-review-card">
    <h3>${t('balances')}</h3>
    ${typeof data.balanced === 'boolean' ? `<p ${data.balanced ? '' : 'role="alert"'}>${t(data.balanced ? 'balanced' : 'imbalanced')}</p>` : ''}
    ${numbers(data, ['revenueVnd', 'refundedVnd', 'feeVnd', 'creditedVnd', 'pendingVnd', 'availableVnd', 'heldVnd', 'withdrawnVnd', 'deficitVnd'])}
    ${data.payoutEnabled && data.payoutReady && data.availableVnd > 0 ? `<form data-market-payout data-market-key="request-payout">
      <fieldset class="creator-fields"${disabled ? ' disabled' : ''}>
        ${amountField('amountVnd', drafts.get('request-payout')?.amountVnd, { max: Math.min(data.availableVnd, maxAmount) })}
        ${payoutFields(drafts.get('request-payout') ?? {})}
        <div class="creator-actions">${submitButton('payout')}</div>
      </fieldset>
    </form>` : !data.payoutEnabled ? `<p class="creator-help">${t('payoutDisabled')}</p>`
      : !data.payoutReady ? `<p class="creator-help">${t('payoutReady')}</p>` : ''}
  </section>
  <div class="creator-grid">
    <section class="creator-review-list">${heading('purchases', purchases)}</section>
    <section class="creator-review-list">${heading('payouts', payouts)}</section>
  </div>
  <section class="creator-review-list">${heading('entries', entries)}</section>`;
}

export async function mountStatement(host, { api, signal, navigate, returnOrderId }) {
  if (signal?.aborted) return;
  const ui = ledgerUI(host, { api, signal, title: 'statement', path: `${creator}/statement`, body: statementBody });
  ui.root.addEventListener('click', event => {
    const trigger = event.target.closest('[data-market-order]');
    if (!trigger) return;
    const existing = ui.data?.purchases?.find(order => order.id === trigger.dataset.marketOrder);
    if (existing) purchaseDialog(trigger, { api, signal, existing, navigate, onUpdate: ui.load });
  }, { signal });
  ui.root.addEventListener('submit', event => {
    if (!event.target.matches('[data-market-payout]')) return;
    event.preventDefault();
    const form = event.target;
    const { amountVnd, bankBin, accountNumber, accountName } = form.elements;
    const name = accountName.value.trim();
    if (!/^[\p{L}\p{M} .'-]{2,100}$/u.test(name)) {
      accountName.setCustomValidity(t('destinationInvalid'));
      accountName.reportValidity();
      return;
    }
    const amount = amountVnd.valueAsNumber;
    if (Number.isSafeInteger(amount) && amount > 0 && amount <= Math.min(ui.data.availableVnd, maxAmount)) {
      const destination = { bankBin: bankBin.value, accountNumber: accountNumber.value, accountName: name };
      void ui.post(`${creator}/payouts`, { amountVnd: amount, destination }, form, 'mutationId');
    }
  }, { signal });
  await ui.load();
  if (signal?.aborted || !returnOrderId) return;
  const order = ui.data?.purchases?.find(item => item.id === returnOrderId);
  const trigger = [...ui.root.querySelectorAll('[data-market-order]')].find(button => button.dataset.marketOrder === order?.id);
  if (trigger) purchaseDialog(trigger, { api, signal, existing: order, navigate, refreshOnOpen: true, onUpdate: ui.load });
}

function financeBody(data, { disabled, drafts }) {
  const from = (type, id) => drafts.get(`${type}:${id}`) || {};
  const works = data.works.map(work => {
    const draft = from('costs', work.id);
    return `<article class="creator-panel creator-review-card"><h4>${e(work.title)}</h4>
      ${work.costRevision ? `<p>${money(work.costVnd)} · ${c('revision')} ${e(work.costRevision)}</p>` : ''}
      ${adminForm('costs', work.id, `${amountField('costVnd', draft.costVnd ?? work.costVnd, { min: 0 })}
        <label class="creator-field">${t('sourceId')}<input name="sourceId" required maxlength="100" value="${e(draft.sourceId)}"></label>
        ${reasonField(draft.reason)}<div class="creator-actions">${submitButton('saveCost')}</div>`, disabled)}
    </article>`;
  }).join('');
  const reviews = (data.reviews || []).map(order => {
    const draft = from('reconcile', order.id);
    return `<article class="creator-panel"><p>${e(order.id)} · ${money(order.amountVnd)}</p>
      ${adminForm('check', order.id, `<button type="submit" class="btn btn--outline">${c('paymentCheck')}</button>`, disabled)}
      ${order.received ? adminForm('reconcile', order.id, `${reasonField(draft.reason)}
        <p class="creator-help">${t('refundHelp')}</p>${bankReferenceField(draft.bankReference)}
        <div class="creator-actions">${submitButton('refundUncredited', 'refund_uncredited')}</div>`, disabled) : ''}
    </article>`;
  }).join('');
  const orders = data.orders.map(order => {
    const draft = from('refunds', order.id);
    const left = order.amountVnd - (order.refundedVnd || 0);
    return `<article class="creator-panel creator-review-card"><h4>${e(order.title)}</h4>
      <p>${label(order.status)} · ${money(order.amountVnd)}</p>${numbers(order, ['refundedVnd'])}<p class="creator-help">${e(order.id)}</p>
      ${order.status === 'pending' ? adminForm('check', order.id,
        `<div class="creator-actions"><button type="submit" class="btn btn--outline">${c('paymentCheck')}</button></div>`, disabled) : ''}
      ${order.status === 'paid' && left > 0 ? adminForm('refunds', order.id,
        `<p class="creator-help">${t('refundHelp')}</p>${amountField('amountVnd', draft.amountVnd, { max: Math.min(left, maxAmount) })}
        ${bankReferenceField(draft.bankReference)}${reasonField(draft.reason)}
        <div class="creator-actions">${submitButton('refund')}</div>`, disabled) : ''}
    </article>`;
  }).join('');
  const owners = data.owners.map(owner => `<article class="creator-panel creator-review-card"><h4>@${e(owner.handle)}</h4>
    <p>${money(owner.pendingVnd)} · ${t(owner.balanced ? 'balanced' : 'imbalanced')}</p>
    ${owner.pendingVnd > 0 && owner.balanced ? adminForm('release', owner.ownerId,
      `${reasonField(from('release', owner.ownerId).reason)}<div class="creator-actions">${submitButton('release')}</div>`, disabled) : ''}
  </article>`).join('');
  const payouts = data.payouts.map(payout => `<article class="creator-panel creator-review-card"><h4>${money(payout.amountVnd)}</h4>
    <p>${label(payout.status === 'paid' ? 'paidPayoutStatus' : payout.status)} · ${e(payout.id)}</p>
    ${payoutDestination(payout.destination)}
    ${['held', 'unknown'].includes(payout.status) ? adminForm('payouts', payout.id,
      `${reasonField(from('payouts', payout.id).reason)}<div class="creator-actions">
        ${payout.status === 'held'
          ? `${payout.destination ? submitButton('approvePayout', 'approve') : ''}${submitButton('rejectPayout', 'failed')}`
          : submitButton('checkPayout', 'check')}
      </div>`, disabled) : ''}
  </article>`).join('');
  return `<p class="creator-help">${t('rate')} ${Number.isSafeInteger(data.feeBps)
    ? new Intl.NumberFormat(currentLocale(), { style: 'percent', maximumFractionDigits: 2 }).format(data.feeBps / 10000) : '—'}</p>
    <div class="creator-grid"><section class="creator-review-list">${heading('costs', works)}</section>
      <div class="creator-finance-stack">
        <section class="creator-review-list">${heading('orders', reviews + orders)}</section>
        <section class="creator-review-list">${heading('owners', owners)}</section>
        <section class="creator-review-list">${heading('payouts', payouts)}</section>
      </div>
    </div>`;
}

export async function mountFinance(host, { api, signal }) {
  if (signal?.aborted) return;
  const ui = ledgerUI(host, { api, signal, title: 'finance', path: `${admin}/finance`, body: financeBody });
  ui.root.addEventListener('submit', event => {
    const form = event.target;
    if (!form.matches('[data-market-finance]')) return;
    event.preventDefault();
    const { marketFinance: type, id } = form.dataset;
    const { elements } = form;
    const reason = elements.reason?.value.trim();
    if (elements.reason && !reason) { elements.reason.setCustomValidity(c('reason')); elements.reason.reportValidity(); return; }
    const path = `${admin}/${type}`;
    if (type === 'costs') {
      const work = ui.data.works.find(item => item.id === id);
      const costVnd = elements.costVnd.valueAsNumber;
      const sourceId = elements.sourceId.value.trim();
      if (!sourceId) { elements.sourceId.setCustomValidity(t('sourceId')); elements.sourceId.reportValidity(); return; }
      if (work && Number.isSafeInteger(costVnd) && costVnd >= 0 && costVnd <= maxAmount)
        void ui.post(path, { workId: id, costVnd, sourceId, expectedRevision: work.costRevision ?? 0, reason }, form);
    }
    if (type === 'check') {
      void ui.post(`${creator}/payments/${encodeURIComponent(id)}/check`, {}, form, undefined, 'paymentChecked');
    }
    const decision = event.submitter?.value;
    const bankReference = elements.bankReference?.value.trim();
    if (elements.bankReference && !(bankReference.length >= 3 && bankReference.length <= 100)) {
      elements.bankReference.setCustomValidity(t('bankReferenceRequired'));
      elements.bankReference.reportValidity();
      return;
    }
    if (type === 'refunds') {
      const amountVnd = elements.amountVnd.valueAsNumber;
      if (Number.isSafeInteger(amountVnd) && amountVnd > 0 && amountVnd <= maxAmount)
        void ui.post(path, { orderId: id, amountVnd, reason, bankReference }, form, 'eventId');
    }
    if (type === 'release') void ui.post(path, { ownerId: id, reason }, form, 'eventId');
    if (type === 'reconcile' && decision === 'refund_uncredited')
      void ui.post(path, { id, decision, reason, bankReference }, form, 'eventId');
    if (type === 'payouts' && ['approve', 'check', 'failed'].includes(decision)) {
      const payout = ui.data.payouts.find(item => item.id === id);
      if (!payout || (decision === 'check' ? payout.status !== 'unknown' : payout.status !== 'held')) return;
      if (decision === 'approve') {
        const destination = payout.destination;
        if (!destination) return;
        const details = ['bankBin', 'accountNumber', 'accountName'].map(key => `${t(key)} — ${destination[key]}`);
        if (!window.confirm([t('confirmPayout'), formatCurrency(payout.amountVnd), ...details].join('\n'))) return;
      }
      void ui.post(path, { id, decision, reason }, form, 'eventId');
    }
  }, { signal });
  await ui.load();
  return ui.load;
}
