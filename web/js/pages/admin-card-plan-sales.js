// Đợt sale trong trang Gói & tính năng khóa: Admin lên lịch giá sale, kết thúc sớm, xoá đợt chưa chạy và xem thống kê.
// Máy chủ kiểm lại mọi giá trị, chặn hai đợt chồng giờ và ghi nhật ký quản trị; lý do gửi tự động, Admin chỉ cần xác nhận.
import { escapeHtml as e } from '../core/api.js';
import { currentLocale, moneyText, text, t } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { confirmDialog } from '../ui/confirm-dialog.js';

const money = value => ({ format: 'currency', value });
const plainMoney = value => t('common.price.value', { amount: money(value) });

// datetime-local dùng giờ máy của Admin; máy chủ nhận ISO UTC.
function localInput(iso) {
  const date = new Date(iso);
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function fromLocalInput(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}
function when(iso) {
  return new Intl.DateTimeFormat(currentLocale() === 'en' ? 'en-GB' : 'vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
}
function percent(sale, regular) {
  return Math.max(0, Math.round((1 - sale / regular) * 100));
}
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
  return `<div class="admin-sale__tiles">${tiles}</div>${compare}${table}<p class="admin-sale__note">${text('admin.cardPlan.stats.note')}</p>`;
}

function saleCard(sale, addonRecipients) {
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
    ${statsView(sale)}
  </article>`;
}

/** Gắn khu đợt sale vào trang; `attach` gọi lại sau mỗi lần trang vẽ lại để giữ dữ liệu đã tải. */
export function createSalePanel({ api, signal, addonRecipients, onRevision }) {
  let host = null;
  let view = null;
  let editing = null;
  let feedback = '';
  let error = null;

  async function load() {
    try {
      view = await api.get('/designs/admin/card-plan/sales', { signal, cache: 'no-store' });
      error = null;
    } catch (failure) {
      if (signal.aborted) return;
      error = failure.translation || failure.message;
    }
    render();
  }

  function formView() {
    const sale = editing ? view.sales.find(item => item.id === editing) : null;
    const active = sale?.status === 'active';
    const regular = view.regular;
    const start = sale ? localInput(sale.startsAt) : '';
    const end = sale ? localInput(sale.endsAt) : localInput(new Date(Date.now() + 7 * 86_400_000).toISOString());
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
      <p class="admin-sale-form__preview" data-sale-preview></p>
      <div class="admin-sale-form__actions">
        ${sale ? `<button type="button" class="btn btn--outline" data-sale-cancel>${text('admin.cardPlan.saleCancel')}</button>` : ''}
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
    target.textContent = Number.isSafeInteger(base) && Number.isSafeInteger(addon) && base > 0
      ? t('admin.cardPlan.salePreview', { price: money(base), list: money(view.regular.basePriceVnd),
        percent: percent(base, view.regular.basePriceVnd), count: addonRecipients, addon: money(addon), addonList: money(view.regular.addonPriceVnd) }) : '';
  }

  function render() {
    if (!host) return;
    if (!view) {
      host.innerHTML = `<section class="admin-card-plan__panel admin-sales"><h2>${icon('sparkles', 18)} ${text('admin.cardPlan.sales')}</h2>
        <p role="${error ? 'alert' : 'status'}">${error ? e(error) : text('system.loading')}</p></section>`;
      return;
    }
    const sales = view.sales.map(sale => saleCard(sale, addonRecipients)).join('');
    host.innerHTML = `<section class="admin-card-plan__panel admin-sales" aria-labelledby="admin-sales-title">
      <h2 id="admin-sales-title">${icon('sparkles', 18)} ${text('admin.cardPlan.sales')}</h2>
      <p>${text('admin.cardPlan.salesLead')}</p>
      ${view.enabled ? '' : `<p class="admin-sale-form__hint">${text('admin.cardPlan.saleDisabled')}</p>`}
      ${formView()}
      <p class="admin-card-plan__feedback" role="status" data-sale-feedback>${e(feedback)}</p>
      <div class="admin-sales__list">${sales || `<p class="admin-sale__empty">${text('admin.cardPlan.saleEmpty')}</p>`}</div>
    </section>`;
    preview();
  }

  async function send(body, button) {
    const status = host.querySelector('[data-sale-feedback]');
    if (button) button.disabled = true;
    status.textContent = t('admin.cardPlan.saving');
    try {
      view = await api.post('/designs/admin/card-plan/sales', { ...body, expectedRevision: view.revision }, { signal });
      editing = null;
      feedback = t('admin.cardPlan.saleSaved');
      // Đổi đợt sale tăng số phiên bản cấu hình: báo cho form giá để lần lưu sau không bị coi là xung đột.
      onRevision?.(view.revision);
      render();
    } catch (failure) {
      if (signal.aborted) return;
      status.textContent = failure.status === 409 && failure.messageKey === 'cardPlan.error.stale'
        ? t('admin.cardPlan.conflict') : (failure.translation || failure.message);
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
      [t('admin.cardPlan.saleStart'), value.startsAt && Date.parse(value.startsAt) > Date.now() + 60_000 ? when(value.startsAt) : t('admin.confirm.saleNow')]);
    rows.push(sale && sale.endsAt !== value.endsAt ? [t('admin.cardPlan.saleEnd'), when(sale.endsAt), when(value.endsAt)]
      : [t('admin.cardPlan.saleEnd'), when(value.endsAt)]);
    return rows;
  }

  return {
    attach(element) {
      host = element;
      if (!host || host.dataset.saleBound) return render();
      host.dataset.saleBound = '';
      host.addEventListener('input', event => {
        if (event.target.closest('[data-sale-form]')) preview();
      }, { signal });
      host.addEventListener('click', event => {
        const edit = event.target.closest('[data-sale-edit]');
        const end = event.target.closest('[data-sale-end]');
        const remove = event.target.closest('[data-sale-delete]');
        if (event.target.closest('[data-sale-cancel]')) {
          editing = null;
          feedback = '';
          render();
        } else if (edit) {
          editing = edit.dataset.saleEdit;
          feedback = '';
          render();
          host.querySelector('[data-sale-form]')?.scrollIntoView({ block: 'nearest' });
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
