import { api as publicApi } from '../../core/api.js';
import { cardPlanQuote } from '../../shared/card-plan.js';
import { currentLocale, formatCurrency, onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';
import { bundleItemType } from './bundles.js';

const community = '/designs/community';
const creator = '/designs/creator';
const admin = '/designs/admin/community';
const maxAmount = 999999999;
const copy = {
  simulatedPurchase: ['Mua mẫu mô phỏng', 'Simulate template purchase'],
  trial: ['Chế độ thử nghiệm. Không thu hoặc chuyển tiền thật.', 'Test mode. No real funds are collected or transferred.'],
  separatePlan: ['Giá mẫu được tính riêng với Gói thiệp.', 'The template price is separate from the Card Plan.'],
  templateAmount: ['Giá mẫu mô phỏng', 'Simulated template price'],
  quote: ['Báo giá', 'Quote'],
  quoteUntil: ['Báo giá có hiệu lực đến', 'Quote valid until'],
  quoteExpired: ['Báo giá đã hết hạn. Hãy lấy báo giá mới.', 'This quote has expired. Request a new quote.'],
  quoteRefresh: ['Lấy báo giá mới', 'Request a new quote'],
  checkout: ['Tạo đơn mua mô phỏng', 'Create simulated purchase order'],
  order: ['Đơn mua mẫu', 'Template order'],
  orderWait: ['Admin sẽ ghi nhận kết quả mô phỏng. Bạn có thể tải lại trạng thái hoặc mở lại đơn từ Sao kê và đơn mua.',
    'An admin will record the simulated result. Refresh the status or reopen the order from Statements and purchases.'],
  refresh: ['Tải lại trạng thái', 'Refresh status'],
  openOrder: ['Xem đơn', 'View order'],
  openDraft: ['Mở bản nháp', 'Open draft'],
  loading: ['Đang tải dữ liệu…', 'Loading data…'],
  loadError: ['Chưa tải được dữ liệu. Hãy thử lại.', 'The data could not be loaded. Try again.'],
  quoteForbidden: ['Không thể mua mẫu này bằng tài khoản hiện tại.', 'This account cannot purchase this template.'],
  error: ['Chưa lưu được thao tác. Hãy kiểm tra lại trạng thái.', 'The change could not be saved. Check the current status.'],
  conflict: ['Dữ liệu đã thay đổi. Tải lại để đối chiếu trước khi tiếp tục.', 'The data has changed. Refresh it before continuing.'],
  saved: ['Đã ghi nhận thao tác mô phỏng.', 'Simulated action recorded.'],
  statement: ['Sao kê và đơn mua', 'Statements and purchases'],
  finance: ['Đối soát Creator mô phỏng', 'Simulated Creator reconciliation'],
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
  payouts: ['Yêu cầu rút mô phỏng', 'Simulated payout requests'],
  payout: ['Gửi yêu cầu rút mô phỏng', 'Request a simulated payout'],
  costs: ['Chi phí sáng tạo', 'Creative costs'],
  saveCost: ['Duyệt chi phí', 'Approve cost'],
  costVnd: ['Chi phí (đồng)', 'Cost (VND)'],
  sourceId: ['Mã chứng từ', 'Evidence reference'],
  orders: ['Đơn bán mô phỏng', 'Simulated sales orders'],
  owners: ['Số dư chờ đối soát', 'Pending Creator balances'],
  rate: ['Mức phụ phí cấu hình', 'Configured fee rate'],
  settle: ['Ghi nhận thanh toán mô phỏng', 'Record simulated payment'],
  refund: ['Hoàn tiền mô phỏng', 'Simulate refund'],
  release: ['Chuyển số dư sang khả dụng', 'Release to available balance'],
  paidPayout: ['Xác nhận đã chi mô phỏng', 'Confirm simulated payout'],
  failedPayout: ['Ghi nhận chi lỗi', 'Record payout failure'],
  unknownPayout: ['Ghi nhận chưa rõ kết quả', 'Record uncertain payout'],
  pending: ['Chờ xác nhận', 'Awaiting confirmation'],
  paid: ['Đã thanh toán mô phỏng', 'Simulated payment confirmed'],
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
const label = value => value === 'signIn' ? c(value) : Object.hasOwn(copy, value) ? t(value) : e(value);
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

function purchaseDialog(trigger, { api, signal, work, existing, navigate }) {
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

  function render(focus = false) {
    if (!current()) return;
    const active = dialog.contains(document.activeElement) ? document.activeElement?.dataset.market : null;
    const unavailable = loading || busy;
    const bundle = (order ?? quote ?? work)?.kind === 'bundle';
    const items = (order ?? quote ?? work)?.items;
    const expires = dates(quote?.expiresAt);
    const expired = quote && Date.parse(quote.expiresAt) <= Date.now();
    dialog.innerHTML = `<div class="confirm-dialog__body">
      <span class="confirm-dialog__icon" aria-hidden="true">${icon('receipt', 22)}</span>
      <h2 id="creator-purchase-title">${existing ? t('order') : bundle ? c('bundleSimBuy') : t('simulatedPurchase')}</h2>
      <p><strong>${e(work?.title ?? existing?.title)}</strong></p>
      <p>${t('trial')} ${t('separatePlan')}</p>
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
      ${feedback(message)}
      ${loading ? `<p role="status">${t('loading')}</p>` : ''}
      ${order?.status === 'pending' ? `<p>${t('orderWait')}</p>` : ''}
      ${expired && !order ? `<p role="status">${t('quoteExpired')}</p>` : ''}
      <div class="confirm-dialog__actions">
        <button type="button" class="btn btn--outline" data-market="close"${busy ? ' disabled' : ''}>${c('dialogClose')}</button>
        ${order ? action('refresh', 'refresh', unavailable) : action('quote', 'quoteRefresh', unavailable || Boolean(quote && !expired && mutationId))}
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
        : quoting && error.status === 403 ? 'quoteForbidden' : write ? 'error' : 'loadError';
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
      if (current()) order = result.order;
    }, { focus: initial });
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
    if (!signal?.aborted && trigger.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  if (order) getOrder(true);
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
    root.innerHTML = `<header class="creator-review-heading"><div><h2>${t(title)}</h2><p>${t('trial')}</p></div>
      ${title === 'statement' ? action('reload', 'refresh', busy || loading) : ''}</header>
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

  async function post(url, input, form, identity) {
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
      message = 'saved';
    } catch (error) {
      if (!current()) return;
      stale = error.status === 404 || error.status === 409;
      message = stale ? 'conflict' : error.status === 401 ? 'signIn' : 'error';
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
    <h4>${money(payout.amountVnd)}</h4><p>${label(payout.status)} · ${e(payout.id)}</p>
  </article>`).join('');
  const entries = (data.entries || []).map(entry => `<article class="creator-panel creator-review-card">
    <h4>${label(entry.type)} · ${e(dates(entry.at))}</h4>${numbers(entry, ['amountVnd', 'feeVnd', 'creditedVnd'])}
  </article>`).join('');
  return `<section class="creator-panel creator-review-card">
    <h3>${t('balances')}</h3>
    ${typeof data.balanced === 'boolean' ? `<p ${data.balanced ? '' : 'role="alert"'}>${t(data.balanced ? 'balanced' : 'imbalanced')}</p>` : ''}
    ${numbers(data, ['revenueVnd', 'refundedVnd', 'feeVnd', 'creditedVnd', 'pendingVnd', 'availableVnd', 'heldVnd', 'withdrawnVnd', 'deficitVnd'])}
    ${data.payoutEnabled && data.availableVnd > 0 ? `<form data-market-payout data-market-key="request-payout">
      <fieldset class="creator-fields"${disabled ? ' disabled' : ''}>
        ${amountField('amountVnd', drafts.get('request-payout')?.amountVnd, { max: Math.min(data.availableVnd, maxAmount) })}
        <div class="creator-actions">${submitButton('payout')}</div>
      </fieldset>
    </form>` : !data.payoutEnabled ? `<p class="creator-help">${t('payoutDisabled')}</p>` : ''}
  </section>
  <div class="creator-grid">
    <section class="creator-review-list">${heading('purchases', purchases)}</section>
    <section class="creator-review-list">${heading('payouts', payouts)}</section>
  </div>
  <section class="creator-review-list">${heading('entries', entries)}</section>`;
}

export async function mountStatement(host, { api, signal, navigate }) {
  if (signal?.aborted) return;
  const ui = ledgerUI(host, { api, signal, title: 'statement', path: `${creator}/statement`, body: statementBody });
  ui.root.addEventListener('click', event => {
    const trigger = event.target.closest('[data-market-order]');
    if (!trigger) return;
    const existing = ui.data?.purchases?.find(order => order.id === trigger.dataset.marketOrder);
    if (existing) purchaseDialog(trigger, { api, signal, existing, navigate });
  }, { signal });
  ui.root.addEventListener('submit', event => {
    if (!event.target.matches('[data-market-payout]')) return;
    event.preventDefault();
    const form = event.target;
    const amountVnd = form.elements.amountVnd.valueAsNumber;
    if (Number.isSafeInteger(amountVnd) && amountVnd > 0 && amountVnd <= Math.min(ui.data.availableVnd, maxAmount))
      void ui.post(`${creator}/payouts`, { amountVnd }, form, 'mutationId');
  }, { signal });
  await ui.load();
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
    const decision = order.received ? 'refund_uncredited' : 'confirmed_unpaid';
    const text = order.received
      ? (currentLocale() === 'vi' ? 'Mô phỏng hoàn toàn bộ khoản chưa ghi sổ' : 'Simulate full refund of uncredited payment')
      : (currentLocale() === 'vi' ? 'Xác nhận chưa nhận tiền mô phỏng' : 'Confirm no simulated payment received');
    return `<article class="creator-panel"><p>${e(order.id)} · ${money(order.amountVnd)}</p>
      ${adminForm('reconcile', order.id, reasonField(from('reconcile', order.id).reason) +
        `<button type="submit" class="btn btn--outline" value="${decision}">${text}</button>`, disabled)}
    </article>`;
  }).join('');
  const orders = data.orders.map(order => {
    const draft = from('refunds', order.id);
    const left = order.amountVnd - (order.refundedVnd || 0);
    return `<article class="creator-panel creator-review-card"><h4>${e(order.title)}</h4>
      <p>${label(order.status)} · ${money(order.amountVnd)}</p>${numbers(order, ['refundedVnd'])}<p class="creator-help">${e(order.id)}</p>
      ${order.status === 'pending' && order.reference ? adminForm('sale-event', order.id,
        `<div class="creator-actions">${submitButton('settle')}</div>`, disabled) : ''}
      ${order.status === 'paid' && left > 0 ? adminForm('refunds', order.id,
        `${amountField('amountVnd', draft.amountVnd, { max: Math.min(left, maxAmount) })}${reasonField(draft.reason)}
        <div class="creator-actions">${submitButton('refund')}</div>`, disabled) : ''}
    </article>`;
  }).join('');
  const owners = data.owners.map(owner => `<article class="creator-panel creator-review-card"><h4>@${e(owner.handle)}</h4>
    <p>${money(owner.pendingVnd)} · ${t(owner.balanced ? 'balanced' : 'imbalanced')}</p>
    ${owner.pendingVnd > 0 && owner.balanced ? adminForm('release', owner.ownerId,
      `${reasonField(from('release', owner.ownerId).reason)}<div class="creator-actions">${submitButton('release')}</div>`, disabled) : ''}
  </article>`).join('');
  const payouts = data.payouts.map(payout => `<article class="creator-panel creator-review-card"><h4>${money(payout.amountVnd)}</h4>
    <p>${label(payout.status)} · ${e(payout.id)}</p>
    ${['held', 'unknown'].includes(payout.status) ? adminForm('payouts', payout.id,
      `${reasonField(from('payouts', payout.id).reason)}<div class="creator-actions">
        ${submitButton('paidPayout', 'paid')}${submitButton('failedPayout', 'failed')}${payout.status === 'held' ? submitButton('unknownPayout', 'unknown') : ''}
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
    if (type === 'sale-event') {
      const order = ui.data.orders.find(item => item.id === id);
      if (order?.status === 'pending' && order.reference) void ui.post(path, {
        orderId: id, reference: order.reference, amountVnd: order.amountVnd, status: 'paid', currency: 'VND', environment: 'simulation',
      }, form, 'eventId');
    }
    if (type === 'refunds') {
      const amountVnd = elements.amountVnd.valueAsNumber;
      if (Number.isSafeInteger(amountVnd) && amountVnd > 0 && amountVnd <= maxAmount)
        void ui.post(path, { orderId: id, amountVnd, reason }, form, 'eventId');
    }
    if (type === 'release') void ui.post(path, { ownerId: id, reason }, form, 'eventId');
    const decision = event.submitter?.value;
    if (type === 'reconcile') void ui.post(path, { id, decision, reason }, form, 'eventId');
    if (type === 'payouts' && ['paid', 'unknown', 'failed'].includes(decision))
      void ui.post(path, { id, decision, reason }, form, 'eventId');
  }, { signal });
  await ui.load();
  return ui.load;
}
