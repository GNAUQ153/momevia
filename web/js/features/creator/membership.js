import { currentLocale, formatCurrency, onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';

const creator = '/designs/creator';
const admin = '/designs/admin/community';
const maxPrice = 999999999;
const copy = {
  simulation: ['Mô phỏng đăng ký năm', 'Annual subscription simulation'],
  noMoney: ['Đây là chế độ thử nghiệm. Không thu tiền thật.', 'This is a test environment. No real payment is collected.'],
  profit: ['Tổng phụ phí giao dịch tối đa bằng 5% lợi nhuận dương sau chi phí sáng tạo được duyệt. Không có lãi thì trần phí bằng 0 đồng.',
    'Total transaction fees are capped at 5% of positive profit after approved creative costs. The cap is zero when there is no profit.'],
  loading: ['Đang tải thông tin đăng ký…', 'Loading subscription details…'],
  loadError: ['Chưa tải được thông tin đăng ký.', 'Subscription details could not be loaded.'],
  approvalNeeded: ['Admin cần duyệt quyền bán trước khi bạn đăng ký mô phỏng.', 'An admin must approve your selling access before you can simulate a subscription.'],
  notSubscribed: ['Chưa có kỳ đăng ký còn hiệu lực.', 'There is no active subscription term.'],
  accessUntil: ['Quyền bán có hiệu lực đến', 'Selling access until'],
  lastTerm: ['Kỳ đăng ký gần nhất hết hạn vào', 'Your latest subscription term ended on'],
  awaiting: ['Đơn đang chờ Admin ghi nhận kết quả mô phỏng. Hãy tải lại trạng thái sau khi xử lý.',
    'The order is waiting for an admin to record a simulated result. Refresh the status after it is processed.'],
  order: ['Đơn đăng ký', 'Subscription order'],
  pending: ['Đang chờ', 'Pending'],
  paid: ['Đã thanh toán mô phỏng', 'Simulated payment completed'],
  failed: ['Mô phỏng thất bại', 'Simulation failed'],
  expired: ['Đã hết hạn', 'Expired'],
  subscribe: ['Tạo đơn mô phỏng', 'Create simulated order'],
  renew: ['Gia hạn mô phỏng', 'Simulate renewal'],
  refresh: ['Tải lại trạng thái', 'Refresh status'],
  orderCreated: ['Đã tạo đơn mô phỏng.', 'Simulated order created.'],
  noQuote: ['Chưa có mức phí mô phỏng.', 'A simulated fee is not available.'],
  saveWorkFirst: ['Lưu tác phẩm để đặt giá cho một phiên bản cụ thể.', 'Save your work before pricing a specific version.'],
  priceInput: ['Giá bán mô phỏng (đồng)', 'Simulated sale price (VND)'],
  priceHelp: ['Nhập số nguyên từ 1 đến 999.999.999 đồng.', 'Enter a whole amount from 1 to 999,999,999 VND.'],
  savePrice: ['Lưu giá mô phỏng', 'Save simulated price'],
  freePrice: ['Lưu giá miễn phí (0 đồng)', 'Save a free price (0 VND)'],
  priceSaved: ['Đã lưu giá cho bản nháp.', 'Price saved for the draft.'],
  priceConflict: ['Tác phẩm đã thay đổi. Tải lại tác phẩm trước khi lưu giá.', 'This work has changed. Reload it before saving a price.'],
  actionError: ['Chưa lưu được thao tác. Hãy kiểm tra trạng thái rồi thử lại.', 'The change could not be saved. Check the status and try again.'],
  approval: ['Duyệt quyền bán', 'Review selling access'],
  orders: ['Đơn mô phỏng', 'Simulated orders'],
  eligible: ['Đủ điều kiện xét duyệt', 'Eligible for review'],
  notEligible: ['Chưa đủ điều kiện xét duyệt', 'Currently ineligible for review'],
  approved: ['Đã duyệt quyền bán', 'Selling access approved'],
  notApproved: ['Chưa duyệt quyền bán', 'Selling access awaiting approval'],
  approve: ['Duyệt quyền bán', 'Approve selling access'],
  suspend: ['Tạm ngưng quyền bán', 'Suspend selling access'],
  selectDecision: ['Chọn quyết định', 'Choose a decision'],
  decisionReason: ['Nhập lý do cho quyết định này.', 'Enter a reason for this decision.'],
  decisionSaved: ['Đã lưu quyết định.', 'Decision saved.'],
  settlementSaved: ['Đã ghi nhận kết quả mô phỏng.', 'Simulated result recorded.'],
  simulatePaid: ['Mô phỏng đã thanh toán', 'Simulate paid'],
  simulateFailed: ['Mô phỏng thanh toán lỗi', 'Simulate failed'],
  noProfiles: ['Chưa có hồ sơ Creator để xét duyệt.', 'There are no creator profiles to review.'],
  noOrders: ['Chưa có đơn đăng ký mô phỏng.', 'There are no simulated subscription orders.'],
  stale: ['Dữ liệu đã thay đổi. Tải lại trạng thái trước khi lưu.', 'The data has changed. Refresh the status before saving.'],
};

const t = key => copy[key][currentLocale() === 'en' ? 1 : 0];
const money = value => e(formatCurrency(value));
const statusKeys = new Set(['pending', 'paid', 'failed', 'expired']);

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

export function openMembership(trigger, { api, signal, work, onChange }) {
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

  function render({ focusFeedback = false, focusContinue = false } = {}) {
    if (!current()) return;
    const active = dialog.contains(document.activeElement) ? document.activeElement : null;
    const expiry = dateLabel(data?.expiresAt);
    const hasFee = Number.isSafeInteger(data?.annualFeeVnd) && data.annualFeeVnd > 0;
    const locked = loading || busy;
    const disabled = locked ? ' disabled' : '';
    const pending = data?.order?.status === 'pending';
    dialog.innerHTML = `<div class="confirm-dialog__body">
      <span class="confirm-dialog__icon" aria-hidden="true">${icon('lock', 22)}</span>
      <h2 id="creator-membership-title">${t('simulation')}</h2>
      <p class="confirm-dialog__lead">${t('noMoney')}</p>
      <dl class="confirm-dialog__rows">
        <div><dt>${c('priceAnnual')}</dt><dd>${hasFee ? money(data.annualFeeVnd) : loading ? '…' : t('noQuote')}</dd></div>
        ${expiry ? `<div><dt>${t(data.canSell ? 'accessUntil' : 'lastTerm')}</dt><dd>${e(expiry)}</dd></div>` : ''}
        ${data?.order ? `<div><dt>${t('order')}</dt><dd>${orderStatus(data.order)} · ${money(data.order.amountVnd)}</dd></div>` : ''}
      </dl>
      <p class="confirm-dialog__note">${t('profit')}</p>
      ${feedback ? statusMessage(feedback === 'signIn' ? c(feedback) : t(feedback), success) : ''}
      ${loading ? `<p role="status">${t('loading')}</p>` : ''}
      ${data ? !data.approved ? `<p>${t('approvalNeeded')}</p>` : pending ? `<p>${t('awaiting')}</p>`
        : !data.canSell && !expiry ? `<p>${t('notSubscribed')}</p>` : '' : ''}
      <div class="creator-actions">
        ${data?.approved && !pending && hasFee ? `<button type="button" class="btn btn--outline" data-membership="subscribe"${disabled}>${icon('receipt', 17)} ${t(expiry ? 'renew' : 'subscribe')}</button>` : ''}
        <button type="button" class="btn btn--outline" data-membership="refresh"${disabled}>${icon('refresh', 17)} ${t('refresh')}</button>
      </div>
      ${data?.canSell && !work ? `<p class="creator-help">${t('saveWorkFirst')}</p>` : ''}
      ${data && work && (data.canSell || work.priceVnd > 0) ? `<form class="creator-fields" data-membership-price>
        <p><strong>${e(work.title)}</strong></p>
        ${data.canSell ? `<div class="creator-field"><label for="creator-membership-price">${t('priceInput')}</label>
        <input id="creator-membership-price" name="price" type="text" inputmode="numeric" pattern="[0-9]{1,9}" maxlength="9" value="${e(value)}" aria-describedby="creator-membership-price-help" required${disabled}>
        <span class="creator-help" id="creator-membership-price-help">${t('priceHelp')}</span></div>` : ''}
        <div class="creator-actions">
          ${data.canSell ? `<button class="btn btn--dark" type="submit"${locked || stalePrice ? ' disabled' : ''}>${t('savePrice')}</button>` : ''}
          ${work.priceVnd > 0 ? `<button type="button" class="btn btn--outline" data-membership="freePrice"${locked || stalePrice ? ' disabled' : ''}>${t('freePrice')}</button>` : ''}
        </div></form>` : ''}
      <div class="confirm-dialog__actions">
        <button type="button" class="btn btn--outline" data-membership="close"${busy ? ' disabled' : ''}>${c('dialogClose')}</button>
        <button type="button" class="btn btn--dark" data-membership="continue"${busy ? ' disabled' : ''}>${c('priceContinue')}</button>
      </div>
    </div>`;
    if (focusFeedback) dialog.querySelector('[data-member-feedback]')?.focus();
    else if (focusContinue) dialog.querySelector('[data-membership="continue"]')?.focus();
    else if (active?.id) dialog.querySelector(`#${active.id}`)?.focus({ preventScroll: true });
    else if (active?.dataset.membership) dialog.querySelector(`[data-membership="${active.dataset.membership}"]`)?.focus({ preventScroll: true });
  }

  async function load({ initial = false } = {}) {
    if (loading || busy || !current()) return;
    loading = true;
    if (!stalePrice) feedback = '';
    render({ focusContinue: initial });
    try {
      const result = await api.get(`${creator}/membership`, { signal: life.signal });
      if (current()) data = result;
    } catch (error) {
      if (current()) { feedback = error.status === 401 ? 'signIn' : 'loadError'; success = false; }
    } finally {
      loading = false;
      render({ focusFeedback: Boolean(feedback) && !initial });
    }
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
        feedback = error.status === 401 ? 'signIn' : stalePrice ? 'priceConflict' : 'actionError';
      }
    } finally {
      busy = false;
      render({ focusFeedback: true });
    }
  }

  function subscribe() {
    if (!data?.approved || data.order?.status === 'pending' || !Number.isSafeInteger(data.annualFeeVnd) || data.annualFeeVnd < 1) return;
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

  function setPrice(priceVnd) {
    if (!work || stalePrice || (priceVnd > 0 && !data?.canSell)) return;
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
    if (action === 'close' || action === 'continue' || event.target === dialog) close();
    if (action === 'refresh') void load();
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
  const canSettle = order.status === 'pending' && typeof order.reference === 'string' && order.reference &&
    Number.isSafeInteger(order.amountVnd) && order.amountVnd > 0;
  return `<article class="creator-panel creator-review-card">
    <h3>@${e(order.handle)}</h3>
    <p>${orderStatus(order)} · <strong>${money(order.amountVnd)}</strong></p>
    <p class="creator-help">${e(order.id)}</p>
    ${canSettle ? `<form data-membership-order data-index="${index}"><fieldset class="creator-fields"${disabled ? ' disabled' : ''}>
      <div class="creator-actions">
        <button type="submit" class="btn btn--dark" value="paid">${t('simulatePaid')}</button>
        <button type="submit" class="btn btn--outline" value="failed">${t('simulateFailed')}</button>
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
  const events = new Map();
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
      <div><h2>${t('simulation')}</h2><p>${t('noMoney')}</p></div>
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
    if (focusFeedback) root.querySelector('[data-member-feedback]')?.focus();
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

  async function save(path, body, successKey, onSaved) {
    busy = true;
    feedback = '';
    success = false;
    render();
    try {
      await api.post(`${admin}/${path}`, body, { signal });
      if (!current()) return;
      onSaved();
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
      void save('seller', { userId, expectedRevision: revision, decision, reason }, 'decisionSaved', () => reasons.delete(userId));
    }
    if (form.matches('[data-membership-order]') && ['paid', 'failed'].includes(decision)) {
      const { id, status, reference, amountVnd } = data.orders[index];
      if (status !== 'pending' || !reference) return;
      const key = `${id}:${decision}`;
      if (!events.has(key)) events.set(key, crypto.randomUUID());
      void save('annual-event', { orderId: id, reference, eventId: events.get(key), amountVnd, status: decision,
        currency: 'VND', environment: 'simulation' }, 'settlementSaved', () => events.delete(key));
    }
  }, { signal });
  const unlocalize = onLocaleChange(() => current() ? render() : unlocalize());
  signal?.addEventListener('abort', unlocalize, { once: true });
  await load();
  return load;
}
