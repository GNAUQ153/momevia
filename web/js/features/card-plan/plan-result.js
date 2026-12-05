// Trang quay về từ payOS: hỏi máy chủ trạng thái đơn (máy chủ tự đối soát với payOS), không tin tham số trên URL.
import { escapeHtml as e } from '../../core/api.js';
import { text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { pendingPublishKey } from './plan-dialog.js';

const POLL_MS = 3000;
const MAX_POLLS = 60;

function view(order, plan, polls, addon) {
  const back = `/design/${encodeURIComponent(order.designId)}`;
  if (order.status === 'paid') {
    return `<div class="card-plan-result__card is-paid">
      <span class="card-plan-result__mark">${icon('check-circle', 30)}</span>
      <h1>${text('cardPlan.result.paidTitle')}</h1>
      <p>${text('cardPlan.result.paidLead', { amount: { format: 'currency', value: order.amountVnd }, count: plan.capacity })}</p>
      <dl class="card-plan-result__facts">
        <div><dt>${text('cardPlan.result.code')}</dt><dd>${e(order.code)}</dd></div>
        <div><dt>${text('cardPlan.result.capacity')}</dt><dd>${text('cardPlan.result.capacityValue', { used: plan.used, capacity: plan.capacity })}</dd></div>
      </dl>
      ${addon ? `<a class="btn btn--dark" href="/studio" data-link data-plan-continue>${text('cardPlan.result.studio')}</a>`
    : `<a class="btn btn--dark" href="${back}?plan=paid" data-link data-plan-continue>${text('cardPlan.result.continue')} ${icon('send', 17)}</a>
      <a class="card-plan-result__secondary" href="/studio" data-link>${text('cardPlan.result.studio')}</a>`}
    </div>`;
  }
  if (order.status === 'cancelled') {
    return `<div class="card-plan-result__card is-cancelled">
      <span class="card-plan-result__mark">${icon('close', 30)}</span>
      <h1>${text('cardPlan.result.cancelledTitle')}</h1>
      <p>${text('cardPlan.result.cancelledLead')}</p>
      <a class="btn btn--dark" href="${back}" data-link>${text('cardPlan.result.back')}</a>
    </div>`;
  }
  const late = polls >= MAX_POLLS;
  return `<div class="card-plan-result__card is-pending" aria-busy="${late ? 'false' : 'true'}">
    <span class="card-plan-result__mark card-plan-result__spinner">${icon('clock', 30)}</span>
    <h1>${text('cardPlan.result.pendingTitle')}</h1>
    <p>${text(late ? 'cardPlan.result.pendingLate' : 'cardPlan.result.pendingLead', { amount: { format: 'currency', value: order.amountVnd } })}</p>
    <div class="card-plan-result__actions">
      ${order.checkoutUrl ? `<a class="btn btn--dark" href="${e(order.checkoutUrl)}" rel="noopener">${text('cardPlan.result.reopen')}</a>` : ''}
      ${late ? `<button class="btn btn--outline" type="button" data-plan-refresh>${icon('refresh', 16)} ${text('cardPlan.result.refresh')}</button>` : ''}
      <a class="card-plan-result__secondary" href="${back}" data-link>${text('cardPlan.result.back')}</a>
    </div>
  </div>`;
}

export function mountCardPlanResult(main, { api, orderId }) {
  const life = new AbortController();
  let polls = 0;
  let timer = null;
  main.innerHTML = `<section class="section card-plan-result"><div class="container" data-plan-result role="status" aria-live="polite">
    <p>${text('system.loading')}</p></div></section>`;
  const host = main.querySelector('[data-plan-result]');
  async function load() {
    clearTimeout(timer);
    try {
      const { order, plan } = await api.get(`/designs/card-plan/orders/${encodeURIComponent(orderId)}`, { signal: life.signal });
      if (life.signal.aborted) return;
      let pending = null;
      try { pending = JSON.parse(sessionStorage.getItem(pendingPublishKey(order.designId)) || 'null'); } catch { /* Không có sessionStorage. */ }
      host.innerHTML = view(order, plan, polls, pending?.mode === 'addon');
      if (order.status === 'paid') {
        try { sessionStorage.removeItem(pendingPublishKey(order.designId)); } catch { /* Không có sessionStorage. */ }
      } else if (order.status === 'pending' && ++polls < MAX_POLLS) {
        timer = setTimeout(load, POLL_MS);
      }
    } catch (error) {
      if (life.signal.aborted) return;
      host.innerHTML = `<div class="card-plan-result__card"><h1>${text('cardPlan.result.errorTitle')}</h1>
        <p role="alert">${e(error.translation || error.message || '')}</p>
        <a class="btn btn--outline" href="/studio" data-link>${text('cardPlan.result.studio')}</a></div>`;
    }
  }
  host.addEventListener('click', event => {
    if (!event.target.closest('[data-plan-refresh]')) return;
    polls = 0;
    void load();
  }, { signal: life.signal });
  return { ready: load(), dispose: () => { clearTimeout(timer); life.abort(); } };
}
