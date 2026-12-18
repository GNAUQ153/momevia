// Trang quay về từ payOS: hỏi máy chủ trạng thái đơn (máy chủ tự đối soát với payOS), không tin tham số trên URL.
import { escapeHtml as e } from '../../core/api.js';
import { text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { cardPlanReturnKey } from './plan-dialog.js';
import { CARD_PLAN_PAYMENT_MINUTES } from '../../shared/card-plan.js';

const POLL_MS = 3000;
// Theo dõi quá hạn link thanh toán thêm 30 giây để trang tự chuyển sang "đã đóng" khi đơn hết hạn.
const MAX_POLLS = Math.ceil((CARD_PLAN_PAYMENT_MINUTES * 60 + 30) * 1000 / POLL_MS);

function returnsToStudio(order) {
  try {
    let mode = sessionStorage.getItem(cardPlanReturnKey(order.id));
    if (!mode) {
      const previous = JSON.parse(sessionStorage.getItem(`momevia:card-plan:publish:${order.designId}`));
      if (previous?.orderId === order.id) mode = previous.mode;
    }
    if (mode === 'addon' || mode === 'publish') return mode === 'addon';
  } catch { /* Khi mở lại đơn ở phiên mới, dùng loại đơn máy chủ đã lưu. */ }
  return order.base === false && order.provider !== 'grant';
}

function view(order, plan, polls) {
  const back = `/design/${encodeURIComponent(order.designId)}`;
  if (order.status === 'paid') {
    return `<div class="card-plan-result__card is-paid">
      <span class="card-plan-result__mark">${icon('check-circle', 30)}</span>
      <h1>${text('cardPlan.result.paidTitle')}</h1>
      <p>${order.amountVnd ? text('cardPlan.result.paidLead', { amount: { format: 'currency', value: order.amountVnd }, count: plan.capacity })
    : text('cardPlan.result.freeLead', { count: plan.capacity })}</p>
      ${order.voucherCode ? `<p>${text('cardPlan.result.voucher', { code: order.voucherCode, amount: { format: 'currency', value: order.discountVnd } })}</p>` : ''}
      <dl class="card-plan-result__facts">
        <div><dt>${text('cardPlan.result.code')}</dt><dd>${e(order.code)}</dd></div>
        <div><dt>${text('cardPlan.result.capacity')}</dt><dd>${text('cardPlan.result.capacityValue', { used: plan.used, capacity: plan.capacity })}</dd></div>
      </dl>
      ${returnsToStudio(order) ? `<a class="btn btn--dark" href="/studio" data-link data-plan-continue>${text('cardPlan.result.studio')}</a>`
    : `<a class="btn btn--dark" href="${back}?plan=paid" data-link data-plan-continue>${text('cardPlan.result.continue')} ${icon('send', 17)}</a>
      <a class="card-plan-result__secondary" href="/studio" data-link>${text('cardPlan.result.studio')}</a>`}
    </div>`;
  }
  if (order.status === 'closed_unpaid') {
    return `<div class="card-plan-result__card"><h1>${text('admin.planOrders.status.closed_unpaid')}</h1>
      <p>${text('cardPlan.result.closedLead', { minutes: CARD_PLAN_PAYMENT_MINUTES })}</p><p>${text('cardPlan.result.code')} <strong>${e(order.code)}</strong></p>
      <a class="btn btn--dark" href="${back}" data-link>${text('cardPlan.result.back')}</a></div>`;
  }
  if (['review', 'cancelled'].includes(order.status)) {
    return `<div class="card-plan-result__card is-pending">
      <span class="card-plan-result__mark">${icon('clock', 30)}</span>
      <h1>${text('cardPlan.result.cancelledTitle')}</h1>
      <p>${text('cardPlan.result.cancelledLead')}</p>
      <p>${text('cardPlan.result.code')} <strong>${e(order.code)}</strong></p>
      <button class="btn btn--outline" type="button" data-plan-refresh>${text('cardPlan.result.refresh')}</button>
      <button class="btn btn--dark" type="button" data-action="support">${text('cardPlan.result.support')}</button>
    </div>`;
  }
  const late = polls >= MAX_POLLS;
  return `<div class="card-plan-result__card is-pending" aria-busy="${late ? 'false' : 'true'}">
    <span class="card-plan-result__mark card-plan-result__spinner">${icon('clock', 30)}</span>
    <h1>${text('cardPlan.result.pendingTitle')}</h1>
    <p>${text(late ? 'cardPlan.result.pendingLate' : 'cardPlan.result.pendingLead', { amount: { format: 'currency', value: order.amountVnd } })}</p>
    ${order.expiresAt ? `<p>${text('cardPlan.result.expiresAt', { time: { format: 'date', value: order.expiresAt, options: { hour: '2-digit', minute: '2-digit' } } })}</p>` : ''}
    <p>${text('cardPlan.result.code')} <strong>${e(order.code)}</strong></p>
    <div class="card-plan-result__actions">
      ${!late && order.checkoutUrl ? `<a class="btn btn--dark" href="${e(order.checkoutUrl)}" rel="noopener">${text('cardPlan.result.reopen')}</a>` : ''}
      ${late ? `<button class="btn btn--outline" type="button" data-plan-refresh>${icon('refresh', 16)} ${text('cardPlan.result.refresh')}</button>
      <button class="btn btn--outline" type="button" data-action="support">${text('cardPlan.result.support')}</button>` : ''}
      <a class="card-plan-result__secondary" href="${back}" data-link>${text('cardPlan.result.back')}</a>
    </div>
  </div>`;
}

export function mountCardPlanResult(main, { api, orderId, signIn }) {
  const life = new AbortController();
  let polls = 0;
  let started = Date.now();
  let loading = false;
  let retryOnReconnect = false;
  let lastCode = null;
  let timer = null;
  main.innerHTML = `<section class="section card-plan-result"><div class="container" data-plan-result role="status" aria-live="polite">
    <p>${text('system.loading')}</p></div></section>`;
  const host = main.querySelector('[data-plan-result]');
  async function load() {
    if (loading || life.signal.aborted) return;
    loading = true;
    retryOnReconnect = false;
    clearTimeout(timer);
    try {
      const { order, plan, canRequestRefund, refundCase, inquiryUnavailable } = await api.get(`/designs/card-plan/orders/${encodeURIComponent(orderId)}`, { signal: AbortSignal.any([life.signal, AbortSignal.timeout(12000)]) });
      if (life.signal.aborted) return;
      lastCode = order.code;
      if (inquiryUnavailable) throw new Error('inquiry');
      polls = Date.now() - started >= MAX_POLLS * POLL_MS ? MAX_POLLS : polls + 1;
      if (refundCase?.decision === 'refunded') {
        const amount = { format: 'currency', value: refundCase.refund_vnd };
        const refundLabel = refundCase.refund_vnd === order.amountVnd ? 'cardPlan.case.fullRefund' : 'cardPlan.case.partialRefund';
        host.innerHTML = `<div class="card-plan-result__card"><h1>${text(refundLabel, { amount })}</h1>
          <p>${text('cardPlan.result.code')} <strong>${e(order.code)}</strong></p>
          <p>${text('cardPlan.case.refunded')}</p>
          <p>${text('cardPlan.result.capacityValue', { used: plan.used, capacity: plan.capacity })}</p>
          <p>${e(refundCase.decision_note ?? '')}</p>
          <a class="btn btn--outline" href="/studio" data-link>${text('cardPlan.result.studio')}</a></div>`;
        return;
      }
      host.innerHTML = view(order, plan, polls);
      if (refundCase) {
        host.insertAdjacentHTML('beforeend', `<p role="status">${text('cardPlan.case.' + refundCase.decision)}
          ${e(refundCase.decision_note ?? '')}</p>`);
      } else if (canRequestRefund) {
        host.insertAdjacentHTML('beforeend', `<form data-request-refund>
          <label>${text('cardPlan.case.reason')}<textarea name="reason" required minlength="5" maxlength="500"></textarea></label>
          <button type="submit" class="btn btn--outline">${text('cardPlan.case.request')}</button>
          <p role="alert"></p></form>`);
      }
      if (order.status === 'pending' && polls < MAX_POLLS) {
        timer = setTimeout(load, POLL_MS);
      }
    } catch (error) {
      if (life.signal.aborted) return;
      if ([401, 403, 404].includes(error.status)) {
        const expired = error.status === 401;
        host.innerHTML = `<div class="card-plan-result__card"><h1>${text(expired ? 'errors.unauthorized' : 'errors.payment.notFound')}</h1>
          ${expired ? `<button type="button" data-plan-login class="btn btn--dark">${text('shell.pages.login')}</button>` : ''}
          <a href="/studio" data-link class="btn btn--outline">${text('cardPlan.result.studio')}</a></div>`;
        return;
      }
      retryOnReconnect = true;
      host.innerHTML = `<div class="card-plan-result__card"><h1>${text('cardPlan.result.errorTitle')}</h1>
        <p role="alert">${text('cardPlan.result.recovery')}</p>
        <p>${text(lastCode ? 'cardPlan.result.code' : 'cardPlan.result.supportId')} <strong>${e(lastCode ?? orderId)}</strong></p>
        <button class="btn btn--dark" type="button" data-plan-refresh>${text('cardPlan.result.refresh')}</button>
        <button class="btn btn--outline" type="button" data-action="support">${text('cardPlan.result.support')}</button>
        <a class="btn btn--outline" href="/studio" data-link>${text('cardPlan.result.studio')}</a></div>`;
    }
    finally { loading = false; }
  }
  main.ownerDocument.defaultView?.addEventListener('online', () => { if (retryOnReconnect) void load(); }, { signal: life.signal });
  host.addEventListener('submit', async event => {
    const form = event.target.closest('[data-request-refund]');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    try {
      await api.post(`/designs/card-plan/orders/${encodeURIComponent(orderId)}/refund-case`, { reason: form.elements.reason.value.trim() }, { signal: AbortSignal.any([life.signal, AbortSignal.timeout(12000)]) });
      await load();
    } catch (error) {
      if (!life.signal.aborted) form.querySelector('[role=alert]').textContent = error.translation || error.message;
    } finally { button.disabled = false; }
  }, { signal: life.signal });
  host.addEventListener('click', event => {
    if (event.target.closest('[data-plan-login]')) { signIn?.(); return; }
    if (!event.target.closest('[data-plan-refresh]')) return;
    polls = 0;
    started = Date.now();
    void load();
  }, { signal: life.signal });
  return { ready: load(), dispose: () => { clearTimeout(timer); life.abort(); } };
}
