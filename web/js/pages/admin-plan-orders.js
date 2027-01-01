// Đơn Gói thiệp: lọc theo trạng thái, tìm theo mã/email/thiệp, đối soát lại với payOS và xuất CSV để đối chiếu sổ sách.
import { escapeHtml as e } from '../core/api.js';
import { moneyText, text, t } from '../core/i18n.js';
import { icon } from '../ui/icons.js';

const STATUSES = ['', 'pending', 'paid', 'review', 'cancelled', 'closed_unpaid'];
// Tham số ngày cho text(): để bộ dịch định dạng, tránh lồng HTML có mã đánh dấu vào chuỗi khác.
const dateParam = value => ({ format: 'date', value, options: { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' } });
const date = value => value ? text('common.values.date', { date: dateParam(value) }) : '–';
function owner(item) {
  const label = item.ownerName || item.ownerEmail || item.ownerId;
  return `<a href="/admin/accounts?id=${encodeURIComponent(item.ownerId)}" data-link>${e(label)}</a>
    ${item.ownerEmail && item.ownerName ? `<small>${e(item.ownerEmail)}</small>` : ''}`;
}

function refundControls(item) {
  const request = item.refundCase;
  if (!request) return '';
  const summary = `<p>${text('cardPlan.case.' + request.decision)} · ${e(request.reason)}</p>`;
  if (request.decision !== 'requested') return summary + `<p>${e(request.note)} · ${moneyText(request.amountVnd)}</p>`;
  return summary + `<details><summary>${text('cardPlan.case.decide')}</summary>
    <form data-refund-decision="${e(item.id)}">
      <label>${text('cardPlan.case.decide')}<select name="decision" required><option value=""></option>
        <option value="declined">${text('cardPlan.case.declined')}</option><option value="refunded">${text('cardPlan.case.refunded')}</option></select></label>
      <label>${text('cardPlan.case.amount')}<input name="amount" type="number" min="0" max="${item.amountVnd}" value="0" required></label>
      <label>${text('cardPlan.case.seats')}<input name="seats" type="number" min="0" max="${item.recipients}" value="0" required></label>
      <label>${text('cardPlan.case.reference')}<input name="reference" maxlength="100"></label>
      <label>${text('cardPlan.case.note')}<textarea name="note" required minlength="5" maxlength="500"></textarea></label>
      <button type="submit" class="btn btn--outline">${text('cardPlan.case.record')}</button>
    </form></details>`;
}

function row(item) {
  const fullyRefunded = item.refundCase?.decision === 'refunded' && item.refundCase.amountVnd === item.amountVnd;
  const reconcilable = item.provider === 'payos' && !fullyRefunded && !['paid','closed_unpaid'].includes(item.status);
  return `<tr data-order="${e(item.id)}">
    <th scope="row"><span class="admin-plan-orders__code">${e(item.code)}</span>
      <small>${text(item.base ? 'admin.planOrders.kind.base' : 'admin.planOrders.kind.addon')}${item.isTest ? ' · ' + text('admin.planOrders.test') : ''}</small></th>
    <td>${owner(item)}</td>
    <td><a href="/admin/gifts?q=${encodeURIComponent(item.designId)}" data-link class="admin-plan-orders__design">${e(item.designId.slice(0, 8))}…</a></td>
    <td class="is-number">+${item.recipients}</td>
    <td class="is-number">${moneyText(item.amountVnd)}${item.voucherCode ? `<small>${text('admin.planOrders.voucher', {
      code: item.voucherCode, amount: { format: 'currency', value: item.discountVnd } })}</small>` : ''}</td>
    <td>${text('admin.planOrders.provider.' + item.provider)}</td>
    <td><span class="admin-status admin-status--${e(item.status)}">${fullyRefunded && item.status === 'review'
      ? text('cardPlan.case.fullRefund', { amount: { format: 'currency', value: item.amountVnd } })
      : text('admin.planOrders.status.' + item.status)}</span></td>
    <td class="admin-plan-orders__date"><time datetime="${e(item.createdAt)}">${date(item.createdAt)}</time>${item.paidAt ? `<small>${text('admin.planOrders.paidAt', { date: dateParam(item.paidAt) })}</small>` : ''}</td>
    <td class="admin-plan-orders__actions">${reconcilable ? `<button type="button" class="btn btn--outline admin-plan-orders__action" data-reconcile="${e(item.id)}">
      ${icon('refresh', 15)} ${text('admin.planOrders.reconcile')}</button>` : ''}${item.provider === 'payos' ? `<details data-inquiry-history="${e(item.id)}">
      <summary>${text('admin.planOrders.inquiries')}</summary><div role="status"></div></details>` : ''}${refundControls(item)}</td>
  </tr>`;
}

export function mountAdminPlanOrders(host, { api, reviewOrders }) {
  const life = new AbortController();
  const { signal } = life;
  const params = new URLSearchParams(location.search);
  const query = {
    status: STATUSES.includes(params.get('status')) ? params.get('status') : '',
    q: (params.get('q') || '').slice(0, 100),
    page: Math.max(1, Number.parseInt(params.get('page'), 10) || 1),
  };
  let pending;

  host.innerHTML = `<section class="admin-module admin-module-ui admin-plan-orders">
    <header class="admin-module-heading"><div><h1>${text('admin.planOrders.title')}</h1><p>${text('admin.planOrders.lead')}</p></div>
      <div class="admin-module__toolbar">
        <button type="button" class="btn btn--outline" data-orders-export>${icon('download', 16)} ${text('admin.planOrders.export')}</button>
        <a class="btn btn--outline" href="/admin/card-plan" data-link>${icon('crown', 16)} ${text('admin.cardPlan.title')}</a>
      </div></header>
    <div class="admin-segmented admin-plan-orders__status" role="group" aria-label="${e(t('admin.planOrders.statusFilter'))}">
      ${STATUSES.map(status => `<button type="button" data-status="${status}" aria-pressed="${status === query.status}">
        ${text(status ? 'admin.planOrders.status.' + status : 'admin.planOrders.all')}</button>`).join('')}
    </div>
    <form class="admin-filter-bar" data-orders-search role="search">
      <label class="field"><span>${text('admin.planOrders.search')}</span>
        <input type="search" name="q" maxlength="100" value="${e(query.q)}" placeholder="${e(t('admin.planOrders.searchHint'))}"></label>
      <button type="submit" class="btn btn--outline">${icon('search', 16)} ${text('admin.planOrders.apply')}</button>
    </form>
    <p class="admin-plan-orders__feedback" role="status" data-orders-feedback></p>
    <div data-orders-list aria-live="polite"></div>
  </section>`;
  const list = host.querySelector('[data-orders-list]');
  const feedback = host.querySelector('[data-orders-feedback]');

  function syncUrl() {
    const next = new URLSearchParams();
    if (query.status) next.set('status', query.status);
    if (query.q) next.set('q', query.q);
    if (query.page > 1) next.set('page', String(query.page));
    const url = location.pathname + (next.size ? '?' + next : '');
    if (url !== location.pathname + location.search) history.replaceState(history.state, '', url);
  }

  const path = page => {
    const search = new URLSearchParams({ page: String(page) });
    if (query.status) search.set('status', query.status);
    if (query.q) search.set('q', query.q);
    return '/designs/admin/card-plan/orders?' + search;
  };

  async function load(initial) {
    pending?.abort();
    pending = new AbortController();
    const requestSignal = AbortSignal.any([signal, pending.signal]);
    syncUrl();
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await (initial ?? api.get(path(query.page), { signal: requestSignal }));
      if (requestSignal.aborted) return;
      if (!data.storage) {
        list.innerHTML = `<p class="admin-empty">${text('admin.planOrders.noStorage')}</p>`;
        return;
      }
      const { page, totalPages, total } = data.pagination;
      query.page = page;
      syncUrl();
      list.innerHTML = data.items.length ? `<p class="admin-plan-orders__total">${text('admin.planOrders.total', { count: total })}</p>
        <div class="admin-table-scroll"><table class="admin-table admin-plan-orders__table">
          <thead><tr><th scope="col">${text('admin.planOrders.code')}</th><th scope="col">${text('admin.planOrders.owner')}</th>
            <th scope="col">${text('admin.planOrders.design')}</th><th scope="col" class="is-number">${text('admin.planOrders.recipients')}</th>
            <th scope="col" class="is-number">${text('admin.planOrders.amount')}</th><th scope="col">${text('admin.planOrders.providerLabel')}</th>
            <th scope="col">${text('admin.planOrders.statusLabel')}</th><th scope="col">${text('admin.planOrders.created')}</th>
            <th scope="col">${text('admin.planOrders.actions')}</th></tr></thead>
          <tbody>${data.items.map(row).join('')}</tbody></table></div>
        <nav class="admin-pager" aria-label="${e(t('admin.planOrders.pages'))}">
          <button type="button" class="btn btn--outline" data-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>${text('admin.featured.previous')}</button>
          <span>${text('admin.planOrders.page', { page, total: totalPages })}</span>
          <button type="button" class="btn btn--outline" data-page="${page + 1}"${page >= totalPages ? ' disabled' : ''}>${text('admin.featured.next')}</button>
        </nav>` : `<p class="admin-empty">${icon('inbox', 22)} ${text('admin.planOrders.empty')}</p>`;
    } catch (error) {
      if (!requestSignal.aborted) list.innerHTML = `<p role="alert">${e(error.translation || error.message)}</p>`;
    } finally {
      if (!requestSignal.aborted) list.removeAttribute('aria-busy');
    }
  }

  host.addEventListener('toggle', async event => {
    const detail = event.target;
    if (!detail.open || !detail.matches('[data-inquiry-history]')) return;
    const output = detail.querySelector('[role=status]');
    output.textContent = t('system.loading');
    try {
      const { items } = await api.get('/designs/admin/card-plan/orders/' + encodeURIComponent(detail.dataset.inquiryHistory) + '/inquiries', { signal });
      output.innerHTML = items.length ? '<ul>' + items.map(item => {
        const key = ['error', 'started', 'deferred', 'backoff'].includes(item.outcome) ? 'cardPlan.inquiry.' : 'admin.planOrders.status.';
        return `<li>${date(item.started_at)} · ${text('cardPlan.inquiry.' + item.source)} · ${text(key + item.outcome)}</li>`;
      }).join('') + '</ul>' : text('admin.planOrders.noInquiries');
    } catch (error) { if (!signal.aborted) output.textContent = error.message; }
  }, { signal, capture: true });

  async function exportCsv(button) {
    button.disabled = true;
    feedback.textContent = t('admin.planOrders.exporting');
    try {
      const { csv, count } = await api.get(path(1) + '&export=csv', { signal });
      if (signal.aborted) return;
      if (typeof csv !== 'string' || !Number.isSafeInteger(count) || count < 0) throw new Error(t('errors.unavailable'));
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `momevia-goi-thiep-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      feedback.textContent = t('admin.planOrders.exported', { count });
    } catch (error) {
      if (!signal.aborted) feedback.textContent = error.translation || error.message;
    } finally {
      button.disabled = false;
    }
  }

  host.addEventListener('submit', async event => {
    const form = event.target.closest('[data-refund-decision]');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    const fields = form.elements;
    try {
      await api.post(`/designs/admin/card-plan/orders/${encodeURIComponent(form.dataset.refundDecision)}/refund-decision`, {
        decision: fields.decision.value, amountVnd: fields.amount.valueAsNumber, revokeSeats: fields.seats.valueAsNumber,
        reference: fields.reference.value.trim(), note: fields.note.value.trim(),
      }, { signal });
      await load();
    } catch (error) { if (!signal.aborted) feedback.textContent = error.translation || error.message; }
    finally { button.disabled = false; }
  }, { signal });
  host.addEventListener('click', async event => {
    const status = event.target.closest('[data-status]');
    const page = event.target.closest('[data-page]');
    const reconcile = event.target.closest('[data-reconcile]');
    const exporter = event.target.closest('[data-orders-export]');
    if (status) {
      query.status = status.dataset.status;
      query.page = 1;
      for (const item of host.querySelectorAll('[data-status]')) item.setAttribute('aria-pressed', String(item === status));
      void load();
    } else if (page && !page.disabled) {
      query.page = Number(page.dataset.page);
      void load();
    } else if (reconcile) {
      reconcile.disabled = true;
      try {
        const { order } = await api.post(`/designs/admin/card-plan/orders/${encodeURIComponent(reconcile.dataset.reconcile)}/reconcile`, {}, { signal });
        feedback.textContent = t('admin.planOrders.reconciled', { code: order.code, status: t('admin.planOrders.status.' + order.status) });
        void load();
      } catch (error) {
        if (signal.aborted) return;
        feedback.textContent = error.translation || error.message;
        reconcile.disabled = false;
      }
    } else if (exporter) {
      void exportCsv(exporter);
    }
  }, { signal });

  host.querySelector('[data-orders-search]').addEventListener('submit', event => {
    event.preventDefault();
    query.q = event.target.elements.q.value.trim().slice(0, 100);
    query.page = 1;
    void load();
  }, { signal });

  const initial = query.status === 'review' && query.page === 1 && !query.q.trim() ? reviewOrders : null;
  return { ready: load(initial), dispose: () => { pending?.abort(); life.abort(); } };
}
