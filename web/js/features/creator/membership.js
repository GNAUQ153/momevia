import { currentLocale, formatCurrency, onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';
import { canCheckPayment, checkoutLink, checkPayment } from './checkout.js';

const creator = '/designs/creator';
const admin = '/designs/admin/community';
const maxPrice = 999999999;
const copy = {
  profit: ['Tổng phụ phí giao dịch tối đa bằng 5% lợi nhuận dương sau chi phí sáng tạo được duyệt. Không có lãi thì trần phí bằng 0 đồng.',
    'Total transaction fees are capped at 5% of positive profit after approved creative costs. The cap is zero when there is no profit.'],
  loading: ['Đang tải thông tin đăng ký…', 'Loading subscription details…'],
  loadError: ['Chưa tải được thông tin đăng ký.', 'Subscription details could not be loaded.'],
  approvalNeeded: ['Admin cần duyệt quyền bán trước khi bạn đăng ký.', 'An admin must approve your selling access before you can subscribe.'],
  notSubscribed: ['Chưa có kỳ đăng ký còn hiệu lực.', 'There is no active subscription term.'],
  accessUntil: ['Quyền bán có hiệu lực đến', 'Selling access until'],
  lastTerm: ['Kỳ đăng ký gần nhất hết hạn vào', 'Your latest subscription term ended on'],
  awaiting: ['Bạn có thể kiểm tra trạng thái sau khi thanh toán.', 'You can check this order after completing payment.'],
  order: ['Đơn đăng ký', 'Subscription order'],
  pending: ['Đang chờ', 'Pending'],
  paid: ['Đã thanh toán', 'Paid'],
  failed: ['Thanh toán thất bại', 'Payment failed'],
  expired: ['Đã hết hạn', 'Expired'],
  review: ['Cần đối soát', 'Review required'],
  refunded: ['Đã hoàn tiền', 'Refunded'],
  subscribe: ['Đăng ký bán', 'Subscribe to sell'],
  renew: ['Gia hạn đăng ký', 'Renew subscription'],
  refresh: ['Tải lại trạng thái', 'Refresh status'],
  orderCreated: ['Đã tạo đơn đăng ký.', 'Subscription order created.'],
  noQuote: ['Phí đăng ký đang chờ thiết lập.', 'The subscription fee has yet to be set.'],
  subscriptionPaused: ['Đang tạm dừng đăng ký mới và gia hạn.', 'New subscriptions and renewals are paused.'],
  salesPaused: ['Đang tạm dừng đặt giá bán.', 'Setting a sale price is currently paused.'],
  paymentChecked: ['Đã cập nhật trạng thái thanh toán.', 'Payment status updated.'],
  priceInput: ['Giá bán (đồng)', 'Sale price (VND)'],
  priceHelp: ['Nhập số nguyên từ 1 đến 999.999.999 đồng.', 'Enter a whole amount from 1 to 999,999,999 VND.'],
  savePrice: ['Lưu giá bán', 'Save sale price'],
  freePrice: ['Lưu giá miễn phí (0 đồng)', 'Save a free price (0 VND)'],
  priceSaved: ['Đã lưu giá cho bản nháp.', 'Price saved for the draft.'],
  priceConflict: ['Tác phẩm đã thay đổi. Tải lại tác phẩm trước khi lưu giá.', 'This work has changed. Reload it before saving a price.'],
  actionError: ['Chưa lưu được thao tác. Hãy kiểm tra trạng thái rồi thử lại.', 'The change could not be saved. Check the status and try again.'],
  approval: ['Duyệt quyền bán', 'Review selling access'],
  orders: ['Đơn đăng ký', 'Subscription orders'],
  eligible: ['Đủ điều kiện xét duyệt', 'Eligible for review'],
  notEligible: ['Chưa đủ điều kiện xét duyệt', 'Currently ineligible for review'],
  approved: ['Đã duyệt quyền bán', 'Selling access approved'],
  notApproved: ['Chưa duyệt quyền bán', 'Selling access awaiting approval'],
  approve: ['Duyệt quyền bán', 'Approve selling access'],
  suspend: ['Tạm ngưng quyền bán', 'Suspend selling access'],
  decisionReason: ['Nhập lý do cho quyết định này.', 'Enter a reason for this decision.'],
  decisionSaved: ['Đã lưu quyết định.', 'Decision saved.'],
  noProfiles: ['Chưa có hồ sơ Creator để xét duyệt.', 'There are no creator profiles to review.'],
  noOrders: ['Chưa có đơn đăng ký.', 'There are no subscription orders.'],
  stale: ['Dữ liệu đã thay đổi. Tải lại trạng thái trước khi lưu.', 'The data has changed. Refresh the status before saving.'],
};

const t = key => copy[key][currentLocale() === 'en' ? 1 : 0];
const money = value => e(formatCurrency(value));
const statusKeys = new Set(['pending', 'paid', 'failed', 'expired', 'review', 'refunded']);

function dateLabel(value) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat(currentLocale(), { dateStyle: 'medium' }).format(date) : '';
}

function orderStatus(order) {
  return statusKeys.has(order.status) ? t(order.status) : e(order.status);
}

function statusMessage(message, good = false) {
  return `<p class="creator-feedback" data-member-feedback data-tone="${good ? 'success' : 'error'}" role="${good ? 'status' : 'alert'}" tabindex="-1">${message}</p>`;
}

export function openMembership(trigger, { api, signal, work, onChange, returnOrderId }) {
  if (signal?.aborted) return;
  const parent = trigger.closest('.creator-page');
  const life = new AbortController();
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm-dialog creator-page creator-price';
  dialog.setAttribute('aria-labelledby', 'creator-membership-title');
  const current = () => dialog.open && !life.signal.aborted && !signal?.aborted;
  let data;
  let loading = false;
  let busy = false;
  let feedback = '';
  let success = false;
  let stalePrice = false;
  let value = work?.priceVnd > 0 ? String(work.priceVnd) : '';
  let attempt;

  function render({ focusFeedback = false, focusClose = false } = {}) {
    if (!current()) return;
    const active = dialog.contains(document.activeElement) ? document.activeElement : null;
    const expiry = dateLabel(data?.expiresAt);
    const hasFee = Number.isSafeInteger(data?.annualFeeVnd) && data.annualFeeVnd > 0;
    const locked = loading || busy;
    const disabled = locked ? ' disabled' : '';
    const pending = data?.order?.status === 'pending';
    const checkout = checkoutLink(data?.order);
    const pricing = data?.canSell && data.salesEnabled && work;
    dialog.innerHTML = `<div class="confirm-dialog__body">
      <span class="confirm-dialog__icon" aria-hidden="true">${icon('lock', 22)}</span>
      <h2 id="creator-membership-title">${c('membership')}</h2>
      <dl class="confirm-dialog__rows">
        <div><dt>${c('priceAnnual')}</dt><dd>${hasFee ? money(data.annualFeeVnd) : loading ? '…' : t('noQuote')}</dd></div>
        ${expiry ? `<div><dt>${t(data.canSell ? 'accessUntil' : 'lastTerm')}</dt><dd>${e(expiry)}</dd></div>` : ''}
        ${data?.order ? `<div><dt>${t('order')}</dt><dd>${orderStatus(data.order)} · ${money(data.order.amountVnd)}</dd></div>` : ''}
      </dl>
      <p class="confirm-dialog__note">${t('profit')}</p>
      ${feedback ? statusMessage(['signIn', 'paymentUnavailable'].includes(feedback) ? c(feedback) : t(feedback), success) : ''}
      ${loading ? `<p role="status">${t('loading')}</p>` : ''}
      ${pending ? `<p>${checkout ? t('awaiting') : c('paymentLinkPending')}</p>` : data && !data.approved ? `<p>${t('approvalNeeded')}</p>`
        : data && !data.canSell && !expiry ? `<p>${t('notSubscribed')}</p>` : ''}
      ${data?.paymentReady === false && (data.approved || pending) && !checkout ? `<p>${c('paymentUnavailable')}</p>`
        : data?.approved && !pending && data.subscriptionEnabled === false && hasFee ? `<p>${t('subscriptionPaused')}</p>` : ''}
      <div class="creator-actions">
        ${data?.approved && data.subscriptionEnabled && !pending && data.order?.status !== 'review' && hasFee ? `<button type="button" class="btn btn--dark" data-membership="subscribe"${disabled}>${icon('receipt', 17)} ${t(expiry ? 'renew' : 'subscribe')}</button>` : ''}
        ${locked ? '' : checkout}
        ${canCheckPayment(data?.order)
          ? `<button type="button" class="btn btn--outline" data-membership="check"${disabled}>${icon('refresh', 17)} ${c('paymentCheck')}</button>`
          : `<button type="button" class="btn btn--outline" data-membership="refresh"${disabled}>${icon('refresh', 17)} ${t('refresh')}</button>`}
      </div>
      ${data?.canSell && data.salesEnabled === false && work ? `<p class="creator-help">${t('salesPaused')}</p>` : ''}
      ${data && work && (pricing || work.priceVnd > 0) ? `<form class="creator-fields" data-membership-price>
        <p><strong>${e(work.title)}</strong></p>
        ${pricing ? `<div class="creator-field"><label for="creator-membership-price">${t('priceInput')}</label>
        <input id="creator-membership-price" name="price" type="text" inputmode="numeric" pattern="[0-9]{1,9}" maxlength="9" value="${e(value)}" aria-describedby="creator-membership-price-help" required${disabled}>
        <span class="creator-help" id="creator-membership-price-help">${t('priceHelp')}</span></div>` : ''}
        <div class="creator-actions">
          ${pricing ? `<button class="btn btn--dark" type="submit"${locked || stalePrice ? ' disabled' : ''}>${t('savePrice')}</button>` : ''}
          ${work.priceVnd > 0 ? `<button type="button" class="btn btn--outline" data-membership="freePrice"${locked || stalePrice ? ' disabled' : ''}>${t('freePrice')}</button>` : ''}
        </div></form>` : ''}
      <div class="confirm-dialog__actions">
        <button type="button" class="btn btn--outline" data-membership="close"${busy ? ' disabled' : ''}>${c('dialogClose')}</button>
      </div>
    </div>`;
    if (focusFeedback) dialog.querySelector('[data-member-feedback]')?.focus();
    else if (focusClose) dialog.querySelector('[data-membership="close"]')?.focus();
    else if (active?.id) dialog.querySelector(`#${active.id}`)?.focus({ preventScroll: true });
    else if (active?.dataset.membership) dialog.querySelector(`[data-membership="${active.dataset.membership}"]`)?.focus({ preventScroll: true });
  }

  async function load({ initial = false } = {}) {
    if (loading || busy || !current()) return;
    loading = true;
    if (!stalePrice) feedback = '';
    render({ focusClose: initial });
    try {
      const result = await api.get(`${creator}/membership`, { signal: life.signal });
      if (current()) data = result;
    } catch (error) {
      if (current()) { feedback = error.status === 401 ? 'signIn' : 'loadError'; success = false; }
    } finally {
      loading = false;
      render({ focusFeedback: Boolean(feedback) && !initial });
    }
    if (initial && returnOrderId && data?.order?.id === returnOrderId) refreshPayment();
  }

  async function modify(operation, errorKey) {
    if (busy || loading || !current()) return;
    busy = true;
    feedback = '';
    success = false;
    render();
    try { await operation(); }
    catch (error) {
      if (current()) {
        if (error.status === 409 && errorKey === 'priceConflict') stalePrice = true;
        feedback = error.status === 401 ? 'signIn' : error.status === 503 ? 'paymentUnavailable' : stalePrice ? 'priceConflict' : 'actionError';
      }
    } finally {
      busy = false;
      render({ focusFeedback: true });
    }
  }

  function subscribe() {
    if (!data?.approved || !data.subscriptionEnabled || ['pending', 'review'].includes(data.order?.status)
      || !Number.isSafeInteger(data.annualFeeVnd) || data.annualFeeVnd < 1) return;
    void modify(async () => {
      const amountVnd = data.annualFeeVnd;
      if (attempt?.amountVnd !== amountVnd) attempt = { mutationId: crypto.randomUUID(), amountVnd };
      const { order } = await api.post(`${creator}/subscribe`, attempt, { signal: life.signal });
      if (!current()) return;
      attempt = undefined;
      data = { ...data, order };
      feedback = 'orderCreated';
      success = true;
    });
  }

  function refreshPayment() {
    if (!canCheckPayment(data?.order)) return;
    void modify(async () => {
      const options = { signal: life.signal };
      const { order } = await checkPayment(api, data.order.id, options.signal);
      if (!current()) return;
      data = { ...data, order };
      if (order.status === 'paid') {
        const membership = await api.get(`${creator}/membership`, options).catch(() => null);
        if (!current()) return;
        if (membership) data = membership;
      }
      feedback = 'paymentChecked';
      success = true;
    });
  }

  function setPrice(priceVnd) {
    if (!work || stalePrice || (priceVnd > 0 && (!data?.canSell || !data.salesEnabled))) return;
    if (!Number.isSafeInteger(priceVnd) || priceVnd < 0 || priceVnd > maxPrice) {
      feedback = 'priceHelp';
      success = false;
      render({ focusFeedback: true });
      return;
    }
    void modify(async () => {
      const result = await api.post(`${creator}/works/${encodeURIComponent(work.id)}/price`,
        { expectedRevision: work.revision, priceVnd }, { signal: life.signal });
      if (!current()) return;
      work = result.work;
      value = work.priceVnd ? String(work.priceVnd) : '';
      feedback = 'priceSaved';
      success = true;
      onChange?.(work);
    }, 'priceConflict');
  }

  function close() { if (dialog.open) dialog.close(); }
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('input', event => { if (event.target.name === 'price') value = event.target.value; });
  dialog.addEventListener('submit', event => {
    if (!event.target.matches('[data-membership-price]')) return;
    event.preventDefault();
    if (/^[0-9]{1,9}$/.test(value) && Number(value) > 0) setPrice(Number(value));
    else { feedback = 'priceHelp'; success = false; render({ focusFeedback: true }); }
  });
  dialog.addEventListener('click', event => {
    if (busy) return;
    const action = event.target.closest('[data-membership]')?.dataset.membership;
    if (action === 'close' || event.target === dialog) close();
    if (action === 'refresh') void load();
    if (action === 'check') refreshPayment();
    if (action === 'subscribe') subscribe();
    if (action === 'freePrice' && work?.priceVnd > 0) setPrice(0);
  });
  const unlocalize = onLocaleChange(render);
  signal?.addEventListener('abort', close, { once: true });
  dialog.addEventListener('close', () => {
    life.abort();
    unlocalize();
    signal?.removeEventListener('abort', close);
    dialog.remove();
    if (signal?.aborted) return;
    const target = trigger.isConnected ? trigger : parent?.querySelector('[data-work="price"]');
    target?.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  void load({ initial: true });
  return close;
}

function sellerCard(profile, draft, index, disabled) {
  const decision = profile.approved ? 'suspend' : 'approve';
  const available = profile.approved || profile.eligible;
  return `<article class="creator-panel creator-review-card">
    <h3>@${e(profile.handle)}</h3>
    <p>${t(profile.approved ? 'approved' : 'notApproved')}</p>
    <p class="creator-help">${t(profile.eligible ? 'eligible' : 'notEligible')}</p>
    ${available ? `<form data-membership-seller data-index="${index}"><fieldset class="creator-fields"${disabled ? ' disabled' : ''}>
      <div class="creator-field"><label for="creator-seller-reason-${index}">${c('reason')}</label>
        <textarea name="reason" id="creator-seller-reason-${index}" maxlength="300" rows="2" required>
${e(draft || '')}</textarea>
      </div><div class="creator-actions"><button type="submit" class="btn btn--outline" value="${decision}">${t(decision)}</button></div>
    </fieldset></form>` : ''}
  </article>`;
}

function orderCard(order, index, disabled) {
  return `<article class="creator-panel creator-review-card">
    <h3>@${e(order.handle)}</h3>
    <p>${orderStatus(order)} · <strong>${money(order.amountVnd)}</strong></p>
    <p class="creator-help">${e(order.id)}</p>
    ${canCheckPayment(order) ? `<form data-membership-order data-index="${index}"><fieldset class="creator-fields"${disabled ? ' disabled' : ''}>
      <div class="creator-actions">
        <button type="submit" class="btn btn--outline">${c('paymentCheck')}</button>
      </div></fieldset></form>` : ''}
  </article>`;
}

export async function mountMembershipAdmin(host, { api, signal }) {
  if (signal?.aborted) return;
  const root = document.createElement('section');
  root.className = 'creator-page creator-reviews';
  host.replaceChildren(root);
  const current = () => host.contains(root) && !signal?.aborted;
  const reasons = new Map();
  let data;
  let loading = false;
  let busy = false;
  let stale = false;
  let feedback = '';
  let success = false;

  function render({ focusFeedback = false } = {}) {
    if (!current()) return;
    const active = root.contains(document.activeElement) ? document.activeElement : null;
    const disabled = loading || busy || stale;
    root.innerHTML = `<header class="creator-review-heading">
      <h2>${c('membership')}</h2>
      <button type="button" class="btn btn--outline" data-membership-reload${loading || busy ? ' disabled' : ''}>${t('refresh')}</button>
    </header>
    ${feedback ? statusMessage(feedback === 'signIn' ? c(feedback) : t(feedback), success) : ''}
    ${loading ? `<p role="status">${t('loading')}</p>` : ''}
    ${data ? `<div class="creator-grid">
      <section class="creator-review-list" aria-labelledby="creator-membership-sellers-title">
        <h3 id="creator-membership-sellers-title">${t('approval')}</h3>
        ${data.profiles.length ? data.profiles.map((profile, index) => sellerCard(profile, reasons.get(profile.userId), index, disabled)).join('')
          : `<p class="creator-panel">${t('noProfiles')}</p>`}
      </section>
      <section class="creator-review-list" aria-labelledby="creator-membership-orders-title">
        <h3 id="creator-membership-orders-title">${t('orders')}</h3>
        ${data.orders.length ? data.orders.map((order, index) => orderCard(order, index, disabled)).join('')
          : `<p class="creator-panel">${t('noOrders')}</p>`}
      </section>
    </div>` : ''}`;
    if (focusFeedback) (root.querySelector('[data-member-feedback]') || root.querySelector('[data-membership-reload]'))?.focus();
    else if (active?.id) root.querySelector(`#${active.id}`)?.focus({ preventScroll: true });
  }

  async function load({ refresh = false, keepMessage = false } = {}) {
    if (loading || busy || !current()) return;
    loading = true;
    if (!keepMessage) feedback = '';
    render();
    try {
      const result = await api.get(`${admin}/membership`, { signal });
      if (current()) { data = result; stale = false; }
    } catch (error) {
      if (current()) {
        stale = true;
        feedback = error.status === 401 ? 'signIn' : 'loadError';
        success = false;
      }
    } finally {
      loading = false;
      render({ focusFeedback: refresh });
    }
  }

  async function save(operation, successKey, onSaved) {
    busy = true;
    feedback = '';
    success = false;
    render();
    try {
      await operation();
      if (!current()) return;
      onSaved?.();
      feedback = successKey;
      success = true;
    } catch (error) {
      if (!current()) return;
      stale = error.status === 409 || error.status === 404;
      feedback = stale ? 'stale' : error.status === 401 ? 'signIn' : 'actionError';
    } finally {
      busy = false;
      if (current() && success) await load({ refresh: true, keepMessage: true });
      else render({ focusFeedback: true });
    }
  }

  root.addEventListener('input', event => {
    const input = event.target;
    if (input.name !== 'reason' || !input.form?.matches('[data-membership-seller]')) return;
    const profile = data.profiles[Number(input.form.dataset.index)];
    if (profile) reasons.set(profile.userId, input.value);
    input.setCustomValidity('');
  }, { signal });
  root.addEventListener('click', event => {
    if (event.target.closest('[data-membership-reload]')) void load({ refresh: true });
  }, { signal });
  root.addEventListener('submit', event => {
    event.preventDefault();
    if (busy || loading || stale || !data) return;
    const form = event.target;
    const index = Number(form.dataset.index);
    const decision = event.submitter?.value;
    if (form.matches('[data-membership-seller]')) {
      const { userId, approved, eligible, revision } = data.profiles[index];
      if (!(decision === 'suspend' && approved) && !(decision === 'approve' && !approved && eligible)) return;
      const input = form.elements.reason;
      const reason = input.value.trim();
      if (!reason) { input.setCustomValidity(t('decisionReason')); input.reportValidity(); return; }
      void save(() => api.post(`${admin}/seller`, { userId, expectedRevision: revision, decision, reason }, { signal }),
        'decisionSaved', () => reasons.delete(userId));
    }
    if (form.matches('[data-membership-order]')) {
      const order = data.orders[index];
      if (canCheckPayment(order)) void save(() => checkPayment(api, order.id, signal), 'paymentChecked');
    }
  }, { signal });
  const unlocalize = onLocaleChange(() => current() ? render() : unlocalize());
  signal?.addEventListener('abort', unlocalize, { once: true });
  await load();
  return load;
}
