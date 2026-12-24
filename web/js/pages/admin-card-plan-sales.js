// Đợt sale trong trang Gói & tính năng khóa: Admin lên lịch giá sale, kết thúc sớm, xoá đợt chưa chạy và xem thống kê.
// Danh sách chia theo trạng thái (đang chạy, sắp diễn ra, đã kết thúc); báo cáo và form tạo đợt chỉ mở khi cần.
// Máy chủ kiểm lại mọi giá trị, chặn hai đợt chồng giờ và ghi nhật ký quản trị; lý do gửi tự động, Admin chỉ cần xác nhận.
import { escapeHtml as e } from '../core/api.js';
import { moneyText, text, t } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { notifyPlanChange } from '../features/card-plan/sale-watch.js';
import { saleBanner } from '../features/marketing/home-sale.js';
import { discountPercent as percent } from '../shared/card-plan.js';
import { confirmDialog } from '../ui/confirm-dialog.js';
import { fromLocalInput, localInput, shortDateTime as when } from '../ui/datetime-input.js';

const money = value => ({ format: 'currency', value });
// Đợt đã kết thúc hiện trước vài đợt gần nhất, bấm Xem thêm để mở hết.
const ENDED_PREVIEW = 5;
const plainMoney = value => t('common.price.value', { amount: money(value) });

function change(now, before) {
  // Trước sale chưa có số liệu thì không tính được phần trăm thay đổi.
  if (!before) return '—';
  const value = Math.round(((now - before) / before) * 100);
  return (value > 0 ? '+' : '') + value + '%';
}

function statsView(sale) {
  if (sale.status === 'scheduled') return `<p class="admin-sale__empty">${text('admin.cardPlan.stats.scheduled')}</p>`;
  const { total, previous, daily } = sale.stats ?? {};
  if (!total) return '';
  const tile = (label, value, hint = '') => `<div class="admin-sale__tile"><span>${label}</span><strong>${value}</strong>${hint ? `<small>${hint}</small>` : ''}</div>`;
  const tiles = [
    tile(text('admin.cardPlan.stats.revenue'), moneyText(total.revenueVnd),
      total.refundedVnd ? text('admin.cardPlan.stats.refunded', { amount: money(total.refundedVnd) }) : ''),
    tile(text('admin.cardPlan.stats.paid'), e(String(total.paid)),
      text('admin.cardPlan.stats.paidHint', { orders: total.orders, rate: total.conversion ?? 0 })),
    tile(text('admin.cardPlan.stats.buyers'), e(String(total.buyers)), text('admin.cardPlan.stats.recipients', { count: total.recipients })),
    tile(text('admin.cardPlan.stats.discount'), moneyText(total.discountVnd)),
    tile(text('admin.cardPlan.stats.average'), moneyText(total.averageVnd)),
  ].join('');
  const traffic = sale.traffic;
  const capture = traffic ? `<p class="admin-sale__note">${text('admin.sale.analytics', {
    ...traffic, rate: traffic.seen ? Math.round(traffic.clicked / traffic.seen * 100) + '%' : '—',
  })}</p>` : '';
  const compare = previous ? `<p class="admin-sale__compare">${icon('trending-up', 16)} ${text('admin.cardPlan.stats.compare', {
    paid: previous.paid, revenue: money(previous.revenueVnd),
    paidChange: change(total.paid, previous.paid), revenueChange: change(total.revenueVnd, previous.revenueVnd) })}</p>` : '';
  const rows = daily.map(day => `<tr><th scope="row">${e(day.day)}</th><td>${day.orders}</td><td>${day.paid}</td>
    <td>${moneyText(day.revenueVnd)}</td><td>${moneyText(day.discountVnd)}</td></tr>`).join('');
  const table = daily.length ? `<div class="admin-sale__table-wrap"><table class="admin-sale__table">
      <caption>${text('admin.cardPlan.stats.daily')}</caption>
      <thead><tr><th scope="col">${text('admin.cardPlan.stats.day')}</th><th scope="col">${text('admin.cardPlan.stats.orders')}</th>
        <th scope="col">${text('admin.cardPlan.stats.paid')}</th><th scope="col">${text('admin.cardPlan.stats.revenue')}</th>
        <th scope="col">${text('admin.cardPlan.stats.discount')}</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`
    : `<p class="admin-sale__empty">${text('admin.cardPlan.stats.none')}</p>`;
  return `<div class="admin-sale__tiles">${tiles}</div>${capture}${compare}${table}<p class="admin-sale__note">${text('admin.cardPlan.stats.note')}</p>`;
}

function saleCard(sale, addonRecipients, reportOpen) {
  const actions = sale.status === 'active'
    ? `<button type="button" class="btn btn--outline" data-sale-edit="${e(sale.id)}">${icon('pencil', 15)} ${text('admin.cardPlan.saleExtend')}</button>
       <button type="button" class="btn btn--outline admin-sale__danger" data-sale-end="${e(sale.id)}">${text('admin.cardPlan.saleEndNow')}</button>`
    : sale.status === 'scheduled'
      ? `<button type="button" class="btn btn--outline" data-sale-edit="${e(sale.id)}">${icon('pencil', 15)} ${text('admin.cardPlan.saleEditAction')}</button>
       <button type="button" class="btn btn--outline admin-sale__danger" data-sale-delete="${e(sale.id)}">${text('admin.cardPlan.saleDelete')}</button>` : '';
  return `<article class="admin-sale admin-sale--${sale.status}">
    <header class="admin-sale__head">
      <div><h3>${e(sale.name)}</h3>
        <p>${text('admin.cardPlan.saleRange', { from: when(sale.startsAt), to: when(sale.endsAt) })}</p></div>
      <span class="admin-sale__status">${text('admin.cardPlan.saleStatus.' + sale.status)}</span>
    </header>
    <p class="admin-sale__prices">${text('admin.cardPlan.salePrices', { price: money(sale.basePriceVnd), list: money(sale.listBasePriceVnd),
      count: addonRecipients, addon: money(sale.addonPriceVnd), addonList: money(sale.listAddonPriceVnd),
      percent: percent(sale.basePriceVnd, sale.listBasePriceVnd) })}</p>
    ${actions ? `<div class="admin-sale__actions">${actions}</div>` : ''}
    ${report(sale, reportOpen)}
  </article>`;
}

// Báo cáo từng đợt gập lại sau nút Xem báo cáo; đợt đang chạy mở sẵn.
function report(sale, open) {
  const stats = statsView(sale);
  if (!stats || sale.status === 'scheduled') return stats;
  return `<details class="admin-sale__report" data-sale-report="${e(sale.id)}"${open ? ' open' : ''}>
    <summary>${icon('bar-chart', 16)} ${text('admin.cardPlan.saleReport')}</summary>${stats}</details>`;
}

/** Gắn khu đợt sale vào trang; `attach` gọi lại sau mỗi lần trang vẽ lại để giữ dữ liệu đã tải. */
export function createSalePanel({ api, signal, settings, onRevision, onLive }) {
  let { addonRecipients, baseRecipients } = settings;
  let draft = null;
  let boundary, loading = 0;
  signal.addEventListener('abort', () => clearTimeout(boundary), { once: true });
  let host = null;
  let view = null;
  let editing = null;
  // Form tạo đợt mới chỉ hiện sau khi bấm Tạo đợt sale.
  let creating = false;
  let showAllEnded = false;
  // Báo cáo Admin đã mở hoặc gập: giữ nguyên khi danh sách vẽ lại (tải lại theo giờ, sau khi lưu).
  const reports = new Map();
  let feedback = '';
  let error = null;

  function schedule() {
    clearTimeout(boundary);
    const next = view.sales.flatMap(sale => [sale.startsAt, sale.endsAt]).filter(at => at > view.now).sort()[0];
    if (next) boundary = setTimeout(() => void load(null, true),
      Math.min(2_147_000_000, Math.max(50, Date.parse(next) - Date.parse(view.now))));
  }

  async function load(updated, automatic = false) {
    const token = ++loading;
    if (updated) {
      clearTimeout(boundary);
      ({ addonRecipients, baseRecipients } = updated);
      view = null;
    }
    try {
      const next = await api.get('/designs/admin/card-plan/sales', { signal, cache: 'no-store' });
      if (signal.aborted || token !== loading) return;
      if (automatic && view.revision !== next.revision) {
        host.querySelector('[data-sale-feedback]').textContent = t('admin.cardPlan.conflict');
        return;
      }
      view = next;
      if (editing && !view.sales.some(item => item.id === editing && item.status !== 'ended')) {
        editing = null;
        draft = null;
      }
      schedule();
      error = null;
    } catch (failure) {
      if (signal.aborted || token !== loading) return;
      error = failure.message;
      if (automatic) {
        boundary = setTimeout(() => void load(null, true), 5000);
        return;
      }
      view = null;
    }
    render();
  }

  function formView() {
    const sale = editing ? view.sales.find(item => item.id === editing) : null;
    const active = sale?.status === 'active';
    const regular = view.regular;
    const start = sale ? localInput(sale.startsAt) : '';
    const end = sale ? localInput(sale.endsAt) : localInput(new Date(Date.now() + 3 * 3_600_000).toISOString());
    const base = sale?.basePriceVnd ?? Math.max(1000, Math.round(regular.basePriceVnd / 2000) * 1000);
    const addon = sale?.addonPriceVnd ?? Math.max(1000, Math.round(regular.addonPriceVnd / 2000) * 1000);
    return `<form class="admin-sale-form" data-sale-form>
      <h3>${text(sale ? 'admin.cardPlan.saleEdit' : 'admin.cardPlan.saleNew')}</h3>
      ${active ? `<p class="admin-sale-form__hint">${text('admin.cardPlan.saleLockedHint')}</p>` : ''}
      <div class="admin-sale-form__grid">
        <label class="field admin-sale-form__name"><span>${text('admin.cardPlan.saleName')}</span>
          <input name="name" maxlength="${view.limits.maxName}" required value="${e(sale?.name ?? '')}" placeholder="${e(t('admin.cardPlan.saleNamePlaceholder'))}"></label>
        <label class="field"><span>${text('admin.cardPlan.saleBase', { price: money(regular.basePriceVnd) })}</span>
          <input name="basePriceVnd" type="number" inputmode="numeric" min="1000" max="${regular.basePriceVnd}" step="1000" required value="${base}"${active ? ' disabled' : ''}></label>
        <label class="field"><span>${text('admin.cardPlan.saleAddon', { count: addonRecipients, price: money(regular.addonPriceVnd) })}</span>
          <input name="addonPriceVnd" type="number" inputmode="numeric" min="1000" max="${regular.addonPriceVnd}" step="1000" required value="${addon}"${active ? ' disabled' : ''}></label>
        <label class="field"><span>${text('admin.cardPlan.saleStart')}</span>
          <input name="startsAt" type="datetime-local" value="${start}"${active ? ' disabled' : ''}></label>
        <label class="field"><span>${text('admin.cardPlan.saleEnd')}</span>
          <input name="endsAt" type="datetime-local" required value="${end}"></label>
      </div>
      ${active ? '' : `<p class="admin-sale-form__hint">${text('admin.cardPlan.saleStartHint')}</p>`}
      <div class="admin-sale-shortcuts">
        ${active ? '' : `<label class="field"><span>${text('admin.sale.discount')}</span>
          <input type="number" name="discount" min="0" max="99" step="1" placeholder="%" inputmode="numeric"></label>`}
        <div><span>${text('admin.sale.duration')}</span>
          <div class="admin-sale-form__actions">${[1, 3, 6, 24].map(hours =>
            `<button type="button" class="btn btn--outline" data-sale-hours="${hours}">${text('cardPlan.sale.hours', { count: hours })}</button>`).join('')}</div>
        </div>
      </div>
      <p class="admin-sale-form__preview" data-sale-preview></p>
      <div data-sale-banner></div>
      <div class="admin-sale-form__actions">
        <button type="button" class="btn btn--outline" data-sale-cancel>${text('admin.cardPlan.saleCancel')}</button>
        <button type="submit" class="btn btn--dark">${text('admin.cardPlan.saleSubmit')}</button>
      </div>
    </form>`;
  }

  function preview() {
    const form = host?.querySelector('[data-sale-form]');
    const target = form?.querySelector('[data-sale-preview]');
    if (!target) return;
    const base = Number(form.elements.basePriceVnd.value);
    const addon = Number(form.elements.addonPriceVnd.value);
    const banner = form.querySelector('[data-sale-banner]');
    banner.replaceChildren();
    if (base > 0 && addon > 0 && base <= view.regular.basePriceVnd && addon <= view.regular.addonPriceVnd) {
      const link = saleBanner({ name: form.elements.name.value.trim() || form.elements.name.placeholder,
        basePriceVnd: base, addonPriceVnd: addon,
        listBasePriceVnd: view.regular.basePriceVnd, listAddonPriceVnd: view.regular.addonPriceVnd },
      { baseRecipients, addonRecipients }, 'preview');
      if (link) banner.append(link);
    }
    target.textContent = Number.isSafeInteger(base) && Number.isSafeInteger(addon) && base > 0
      ? t('admin.cardPlan.salePreview', { price: money(base), list: money(view.regular.basePriceVnd),
        percent: percent(base, view.regular.basePriceVnd), extra: percent(addon, view.regular.addonPriceVnd), count: addonRecipients, addon: money(addon), addonList: money(view.regular.addonPriceVnd) }) : '';
  }

  function group(status, sales, more = '') {
    const cards = sales.map(sale => saleCard(sale, addonRecipients, reports.get(sale.id) ?? sale.status === 'active')).join('');
    return `<section class="admin-sales__group" aria-labelledby="admin-sales-${status}">
      <h3 id="admin-sales-${status}">${text('admin.cardPlan.saleStatus.' + status)}${status === 'active' ? '' : ` <span class="admin-count">${sales.length}</span>`}</h3>
      <div class="admin-sales__list">${cards || `<p class="admin-sale__empty">${text('admin.cardPlan.saleActiveNone')}</p>`}</div>${more}
    </section>`;
  }

  function render() {
    if (!host) return;
    if (!view) {
      host.innerHTML = `<section class="admin-card-plan__panel admin-sales"><h2>${icon('sparkles', 18)} ${text('admin.cardPlan.sales')}</h2>
        <p role="${error ? 'alert' : 'status'}">${error ? e(error) : text('system.loading')}</p></section>`;
      return;
    }
    const active = view.sales.filter(sale => sale.status === 'active');
    const scheduled = view.sales.filter(sale => sale.status === 'scheduled');
    const ended = view.sales.filter(sale => sale.status === 'ended');
    const shownEnded = showAllEnded ? ended : ended.slice(0, ENDED_PREVIEW);
    const more = ended.length > shownEnded.length ? `<button type="button" class="btn btn--outline admin-sales__more" data-sale-more>
      ${text('admin.cardPlan.saleMore', { count: ended.length - shownEnded.length })}</button>` : '';
    const formOpen = creating || Boolean(editing);
    onLive?.(active.length > 0);
    host.innerHTML = `<section class="admin-card-plan__panel admin-sales" aria-labelledby="admin-sales-title">
      <header class="admin-sales__head">
        <div><h2 id="admin-sales-title">${icon('sparkles', 18)} ${text('admin.cardPlan.sales')}</h2>
          <p>${text('admin.cardPlan.salesLead')}</p></div>
        ${formOpen ? '' : `<button type="button" class="btn btn--dark" data-sale-create>${icon('sparkles', 16)} ${text('admin.cardPlan.saleNew')}</button>`}
      </header>
      ${view.enabled ? '' : `<p class="admin-sale-form__hint">${text('admin.cardPlan.saleDisabled')}</p>`}
      ${formOpen ? formView() : ''}
      <p class="admin-card-plan__feedback" role="status" data-sale-feedback>${e(feedback)}</p>
      ${view.sales.length ? `${group('active', active)}${scheduled.length ? group('scheduled', scheduled) : ''}${ended.length ? group('ended', shownEnded, more) : ''}`
        : `<p class="admin-sale__empty">${text('admin.cardPlan.saleEmpty')}</p>`}
    </section>`;
    const form = host.querySelector('[data-sale-form]');
    if (form && draft) for (const [key, value] of Object.entries(draft)) {
      const input = form.elements.namedItem(key);
      if (input && !input.disabled) input.value = value;
    }
    preview();
  }

  function closeForm() {
    editing = null;
    creating = false;
    draft = null;
  }

  async function send(body, button) {
    const status = host.querySelector('[data-sale-feedback]');
    if (button) button.disabled = true;
    status.textContent = t('admin.cardPlan.saving');
    try {
      const saved = await api.post('/designs/admin/card-plan/sales', { ...body, expectedRevision: view.revision }, { signal });
      if (signal.aborted) return;
      view = saved;
      loading++;
      if (body.sale || editing === body.id) closeForm();
      schedule();
      notifyPlanChange();
      feedback = t('admin.cardPlan.saleSaved');
      // Đổi đợt sale tăng số phiên bản cấu hình: báo cho form giá để lần lưu sau không bị coi là xung đột.
      onRevision?.(view.revision);
      render();
      host.querySelector('.admin-sale--active, [data-sale-feedback]')?.scrollIntoView({ block: 'nearest' });
    } catch (failure) {
      if (signal.aborted) return;
      status.textContent = failure.status === 409 && failure.messageKey === 'cardPlan.error.stale'
        ? t('admin.cardPlan.conflict') : failure.message;
      if (failure.messageKey === 'cardPlan.error.saleOverlap' && body.sale) {
        const start = body.sale.startsAt ?? view.sales.find(item => item.id === body.id)?.startsAt;
        const conflict = view.sales.find(item => item.id !== body.id && item.startsAt < body.sale.endsAt && item.endsAt > start);
        if (conflict) status.textContent = t('admin.sale.overlap', { name: conflict.name,
          start: when(conflict.startsAt), end: when(conflict.endsAt) });
      }
      feedback = status.textContent;
      status.scrollIntoView({ block: 'nearest' });
      if (button) button.disabled = false;
    }
  }

  // Hộp xác nhận khi lưu đợt: hiện đúng giá người mua sẽ thấy và khung giờ.
  function saleRows(value, sale) {
    const regular = view.regular;
    const rows = [[t('admin.cardPlan.saleName'), value.name]];
    if (value.basePriceVnd !== undefined) rows.push(
      [t('admin.confirm.salePlan'), plainMoney(regular.basePriceVnd), `${plainMoney(value.basePriceVnd)} (−${percent(value.basePriceVnd, regular.basePriceVnd)}%)`],
      [t('admin.confirm.saleAddon', { count: addonRecipients }), plainMoney(regular.addonPriceVnd),
        `${plainMoney(value.addonPriceVnd)} (−${percent(value.addonPriceVnd, regular.addonPriceVnd)}%)`],
      [t('admin.cardPlan.saleStart'), value.startsAt && Date.parse(value.startsAt) > Date.now() ? when(value.startsAt) : t('admin.confirm.saleNow')]);
    rows.push(sale && sale.endsAt !== value.endsAt ? [t('admin.cardPlan.saleEnd'), when(sale.endsAt), when(value.endsAt)]
      : [t('admin.cardPlan.saleEnd'), when(value.endsAt)]);
    return rows;
  }

  return {
    dirty: () => Boolean(draft),
    attach(element) {
      host = element;
      if (!host || host.hasAttribute('data-sale-bound')) return render();
      host.dataset.saleBound = '';
      // Sự kiện toggle của details không nổi bọt nên nghe ở pha capture.
      host.addEventListener('toggle', event => {
        const id = event.target.dataset?.saleReport;
        if (id) reports.set(id, event.target.open);
      }, { capture: true, signal });
      host.addEventListener('input', event => {
        const form = event.target.closest('[data-sale-form]');
        if (!form) return;
        const discount = form.elements.discount;
        if (discount && event.target === discount && discount.value && discount.validity.valid) {
          const price = view.regular.basePriceVnd * (1 - discount.valueAsNumber / 100);
          form.elements.basePriceVnd.value = Math.max(1000, Math.round(price / 1000) * 1000);
        } else if (event.target === form.elements.basePriceVnd && discount) discount.value = '';
        draft = Object.fromEntries(new FormData(form));
        feedback = '';
        host.querySelector('[data-sale-feedback]').textContent = '';
        preview();
      }, { signal });
      host.addEventListener('click', event => {
        const duration = event.target.closest('[data-sale-hours]');
        if (duration) {
          const fields = duration.form.elements;
          const start = Math.max(Date.now(), Date.parse(fields.startsAt.value) || 0);
          fields.endsAt.value = localInput(new Date(start + Number(duration.dataset.saleHours) * 3600000).toISOString());
          fields.endsAt.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        const edit = event.target.closest('[data-sale-edit]');
        const end = event.target.closest('[data-sale-end]');
        const remove = event.target.closest('[data-sale-delete]');
        if (event.target.closest('[data-sale-create]')) {
          closeForm();
          creating = true;
          feedback = '';
          render();
          host.querySelector('[data-sale-form] [name="name"]')?.focus();
        } else if (event.target.closest('[data-sale-more]')) {
          showAllEnded = true;
          render();
        } else if (event.target.closest('[data-sale-cancel]')) {
          closeForm();
          feedback = '';
          render();
          host.querySelector('[data-sale-create]')?.focus();
        } else if (edit) {
          if (draft && !globalThis.confirm(t('admin.sale.discard'))) return;
          closeForm();
          editing = edit.dataset.saleEdit;
          feedback = '';
          render();
          host.querySelector('[data-sale-form]')?.scrollIntoView({ block: 'nearest' });
          host.querySelector('[data-sale-form] [name="name"]')?.focus({ preventScroll: true });
        } else if (end || remove) {
          const sale = view.sales.find(item => item.id === (end ?? remove).dataset[end ? 'saleEnd' : 'saleDelete']);
          if (!sale) return;
          void confirmDialog({ title: t(end ? 'admin.confirm.saleEndTitle' : 'admin.confirm.saleDeleteTitle'), tone: 'danger', iconName: end ? 'clock' : 'trash',
            lead: t(end ? 'admin.cardPlan.saleEndConfirm' : 'admin.cardPlan.saleDeleteConfirm', { name: sale.name }),
            confirmLabel: t(end ? 'admin.cardPlan.saleEndNow' : 'admin.cardPlan.saleDelete') }).then(ok => {
            if (ok && !signal.aborted) void send({ action: end ? 'end' : 'delete', id: sale.id, reason: 'operational_correction' }, end ?? remove);
          });
        }
      }, { signal });
      host.addEventListener('submit', event => {
        if (!event.target.matches('[data-sale-form]')) return;
        event.preventDefault();
        const form = event.target;
        if (!form.reportValidity()) return;
        const sale = editing ? view.sales.find(item => item.id === editing) : null;
        const value = { name: form.elements.name.value, endsAt: fromLocalInput(form.elements.endsAt.value) };
        if (sale?.status !== 'active') Object.assign(value, {
          basePriceVnd: Number(form.elements.basePriceVnd.value), addonPriceVnd: Number(form.elements.addonPriceVnd.value),
          // Bỏ trống giờ bắt đầu: đợt bắt đầu ngay khi lưu.
          startsAt: fromLocalInput(form.elements.startsAt.value) || new Date().toISOString(),
        });
        const start = sale?.status === 'active' ? Date.parse(sale.startsAt) : Math.max(Date.now(), Date.parse(value.startsAt));
        const end = Date.parse(value.endsAt);
        const invalid = end <= Math.max(start, Date.now()) ? 'admin.sale.invalidEnd'
          : end - start > view.limits.maxDays * 86400000
            ? 'admin.sale.tooLong' : null;
        if (invalid) {
          const status = host.querySelector('[data-sale-feedback]');
          feedback = t(invalid, { days: view.limits.maxDays });
          status.textContent = feedback;
          status.scrollIntoView({ block: 'nearest' });
          return;
        }
        const button = form.querySelector('[type=submit]');
        if (button.disabled) return;
        button.disabled = true;
        void confirmDialog({ title: t(sale ? 'admin.confirm.saleUpdateTitle' : 'admin.confirm.saleCreateTitle'), iconName: 'sparkles',
          rows: saleRows(value, sale), note: t('admin.confirm.saleNote'), confirmLabel: t('admin.cardPlan.saleSubmit') }).then(ok => {
          if (signal.aborted) return;
          if (ok) void send({ action: sale ? 'update' : 'create', ...(sale ? { id: sale.id } : {}), sale: value, reason: 'scheduled' }, button);
          else button.disabled = false;
        });
      }, { signal });
      render();
    },
    load,
  };
}
