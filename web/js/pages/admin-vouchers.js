// Mã giảm giá Gói thiệp: Admin tạo mã theo phần trăm và số lượt, theo dõi lượt đã dùng, sửa, tắt hoặc xoá mã.
// Máy chủ kiểm lại mọi giá trị và ghi nhật ký quản trị; lý do gửi tự động, Admin chỉ cần xác nhận.
import { escapeHtml as e } from '../core/api.js';
import { text, t } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { confirmDialog } from '../ui/confirm-dialog.js';
import { fromLocalInput, localInput, shortDateTime } from '../ui/datetime-input.js';
import { CARD_PLAN_VOUCHER_LIMITS as LIMITS, normalizeVoucherCode, voucherAmount } from '../shared/card-plan-voucher.js';

const PATH = '/designs/admin/card-plan/vouchers';
const money = value => ({ format: 'currency', value });
// Bỏ 0/O, 1/I/L để khách gõ lại không nhầm.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomCode() {
  return 'MV-' + [...crypto.getRandomValues(new Uint8Array(7))].map(value => ALPHABET[value % ALPHABET.length]).join('');
}

function periodText({ startsAt, endsAt }) {
  if (!startsAt && !endsAt) return t('admin.vouchers.period.always');
  if (!endsAt) return t('admin.vouchers.period.from', { from: shortDateTime(startsAt) });
  if (!startsAt) return t('admin.vouchers.period.until', { to: shortDateTime(endsAt) });
  return t('admin.cardPlan.saleRange', { from: shortDateTime(startsAt), to: shortDateTime(endsAt) });
}

function voucherCard(voucher) {
  const { usage } = voucher;
  const pending = usage.used - usage.paid;
  const used = { used: usage.used, quantity: voucher.quantity };
  return `<article class="admin-sale admin-voucher admin-voucher--${voucher.status}" data-voucher="${e(voucher.id)}">
    <header class="admin-sale__head">
      <div class="admin-voucher__title"><h2><code>${e(voucher.code)}</code></h2>
        <button type="button" class="btn btn--outline" data-voucher-copy="${e(voucher.code)}">${icon('copy', 15)} ${text('admin.vouchers.copy')}</button></div>
      <span class="admin-sale__status">${text('admin.vouchers.status.' + voucher.status)}</span>
    </header>
    <p class="admin-sale__prices"><strong>${text('admin.vouchers.percentOff', { percent: voucher.percent })}</strong>
      · ${e(periodText(voucher))} · ${text(voucher.withSale ? 'admin.vouchers.withSaleOn' : 'admin.vouchers.withSaleOff')}</p>
    <div class="admin-voucher__usage">
      <span>${text('admin.vouchers.used', used)}${pending > 0 ? ` <small>${text('admin.vouchers.pending', { count: pending })}</small>` : ''}</span>
      <progress max="${voucher.quantity}" value="${Math.min(usage.used, voucher.quantity)}" aria-label="${e(t('admin.vouchers.used', used))}"></progress>
      <span class="admin-voucher__money">${text('admin.vouchers.money', { revenue: money(usage.revenueVnd), discount: money(usage.discountVnd) })}</span>
    </div>
    <div class="admin-sale__actions">
      <button type="button" class="btn btn--outline" data-voucher-edit>${icon('pencil', 15)} ${text('admin.vouchers.edit')}</button>
      <button type="button" class="btn btn--outline" data-voucher-toggle>${icon(voucher.enabled ? 'ban' : 'check', 15)} ${text(voucher.enabled ? 'admin.vouchers.disable' : 'admin.vouchers.enable')}</button>
      ${usage.orders ? `<a class="btn btn--outline" data-link href="/admin/plan-orders?q=${encodeURIComponent(voucher.code)}">${icon('receipt', 15)} ${text('admin.vouchers.orders')}</a>`
    : `<button type="button" class="btn btn--outline admin-sale__danger" data-voucher-delete>${icon('trash', 15)} ${text('admin.vouchers.delete')}</button>`}
    </div>
  </article>`;
}

export function mountAdminVouchers(host, { api }) {
  const life = new AbortController();
  const { signal } = life;
  let view = null;
  let config = null;
  let editing = null;
  let draft = null;
  let feedback = '';

  const current = () => view.vouchers.find(item => item.id === editing) ?? null;

  function formView() {
    const voucher = current();
    const value = voucher ?? { code: '', percent: 10, quantity: 100, withSale: false, startsAt: null, endsAt: null };
    const fixed = voucher ? ' disabled' : '';
    return `<form class="admin-sale-form" data-voucher-form>
      <h2>${text(voucher ? 'admin.vouchers.editTitle' : 'admin.vouchers.newTitle')}</h2>
      ${voucher ? `<p class="admin-sale-form__hint">${text('admin.vouchers.fixedHint')}</p>` : ''}
      <div class="admin-sale-form__grid">
        <div class="field admin-voucher__code-field"><label for="voucher-code"><span>${text('admin.vouchers.code')}</span></label>
          <div><input id="voucher-code" name="code" required maxlength="${LIMITS.maxCode}" autocomplete="off" autocapitalize="characters" spellcheck="false"
            value="${e(value.code)}" placeholder="${e(t('admin.vouchers.codePlaceholder'))}"${fixed}>
          ${voucher ? '' : `<button type="button" class="btn btn--outline" data-voucher-random>${icon('refresh', 15)} ${text('admin.vouchers.random')}</button>`}</div></div>
        <label class="field"><span>${text('admin.vouchers.percent')}</span>
          <input name="percent" type="number" inputmode="numeric" min="1" max="100" step="1" required value="${value.percent}"${fixed}></label>
        <label class="field"><span>${text('admin.vouchers.quantity')}</span>
          <input name="quantity" type="number" inputmode="numeric" min="${Math.max(1, voucher?.usage.used ?? 1)}" max="${LIMITS.maxQuantity}" step="1" required value="${value.quantity}"></label>
        <label class="field"><span>${text('admin.vouchers.startsAt')}</span>
          <input name="startsAt" type="datetime-local" value="${value.startsAt ? localInput(value.startsAt) : ''}"></label>
        <label class="field"><span>${text('admin.vouchers.endsAt')}</span>
          <input name="endsAt" type="datetime-local" value="${value.endsAt ? localInput(value.endsAt) : ''}"></label>
      </div>
      <label class="admin-switch"><input type="checkbox" name="withSale"${value.withSale ? ' checked' : ''}>
        <span class="admin-switch__track" aria-hidden="true"></span>
        <span><strong>${text('admin.vouchers.withSale')}</strong><small>${text('admin.vouchers.withSaleHint')}</small></span></label>
      <p class="admin-sale-form__preview" data-voucher-preview></p>
      <div class="admin-sale-form__actions">
        ${voucher ? `<button type="button" class="btn btn--outline" data-voucher-cancel>${text('admin.vouchers.cancel')}</button>` : ''}
        <button type="submit" class="btn btn--dark">${text(voucher ? 'admin.vouchers.save' : 'admin.vouchers.create')}</button>
      </div>
    </form>`;
  }

  // Giá gói sau khi áp mã, tính cùng công thức với máy chủ.
  function preview() {
    const form = host.querySelector('[data-voucher-form]');
    const target = form?.querySelector('[data-voucher-preview]');
    if (!target) return;
    const percent = Number(form.elements.percent.value);
    const list = config?.sale?.listBasePriceVnd ?? config?.settings.basePriceVnd;
    if (!list || !Number.isSafeInteger(percent) || percent < 1 || percent > 100) {
      target.textContent = '';
      return;
    }
    const { amountVnd } = voucherAmount(list, percent);
    target.textContent = amountVnd ? t('admin.vouchers.preview', { list: money(list), amount: money(amountVnd) })
      : t('admin.vouchers.previewFree', { list: money(list), minimum: money(LIMITS.minPayableVnd) });
  }

  function render() {
    host.innerHTML = `<section class="admin-module admin-module-ui admin-vouchers">
      <header class="admin-module-heading"><div><h1>${text('admin.vouchers.title')}</h1><p>${text('admin.vouchers.lead')}</p></div>
        <div class="admin-module__toolbar"><a class="btn btn--outline" href="/admin/plan-orders" data-link>${icon('receipt', 16)} ${text('admin.planOrders.title')}</a></div></header>
      ${view.available ? formView() : `<p class="admin-empty" role="status">${text('admin.vouchers.noStorage')}</p>`}
      <p class="admin-card-plan__feedback" role="status" data-voucher-feedback>${e(feedback)}</p>
      <div class="admin-sales__list">${view.vouchers.map(voucherCard).join('')
        || (view.available ? `<p class="admin-empty">${icon('ticket', 22)} ${text('admin.vouchers.empty')}</p>` : '')}</div>
    </section>`;
    const form = host.querySelector('[data-voucher-form]');
    if (form && draft) for (const [key, value] of Object.entries(draft)) {
      const input = form.elements.namedItem(key);
      if (!input || input.disabled) continue;
      if (input.type === 'checkbox') input.checked = value;
      else input.value = value;
    }
    preview();
  }

  async function load() {
    host.innerHTML = `<section class="admin-module"><h1>${text('admin.vouchers.title')}</h1><p role="status">${text('system.loading')}</p></section>`;
    const [list, plan] = await Promise.all([api.get(PATH, { signal, cache: 'no-store' }),
      api.get('/designs/card-plan/config', { signal }).catch(() => null)]);
    if (signal.aborted) return;
    view = list;
    config = plan;
    render();
  }

  function say(value) {
    feedback = value;
    const target = host.querySelector('[data-voucher-feedback]');
    target.textContent = value;
    target.scrollIntoView({ block: 'nearest' });
  }

  async function send(body, done, button) {
    if (button) button.disabled = true;
    say(t('admin.cardPlan.saving'));
    try {
      const saved = await api.post(PATH, body, { signal });
      if (signal.aborted) return;
      view = saved;
      if (body.action === 'create' || body.id === editing) {
        editing = null;
        draft = null;
      }
      render();
      say(done);
    } catch (error) {
      if (signal.aborted) return;
      say(error.messageKey === 'cardPlan.error.stale' ? t('admin.cardPlan.conflict') : error.message);
      if (button) button.disabled = false;
    }
  }

  async function toggle(voucher, button) {
    const enabled = !voucher.enabled;
    const { code, quantity, withSale, startsAt, endsAt } = voucher;
    const ok = await confirmDialog({ title: t(enabled ? 'admin.vouchers.enableTitle' : 'admin.vouchers.disableTitle', { code }),
      lead: t(enabled ? 'admin.vouchers.enableLead' : 'admin.vouchers.disableLead'), tone: enabled ? 'default' : 'danger', iconName: 'ticket',
      confirmLabel: t(enabled ? 'admin.vouchers.enable' : 'admin.vouchers.disable') });
    if (!ok || signal.aborted) return;
    await send({ action: 'update', id: voucher.id, expectedRevision: voucher.revision, reason: 'operational_correction',
      voucher: { quantity, withSale, startsAt, endsAt, enabled } }, t(enabled ? 'admin.vouchers.enabled' : 'admin.vouchers.disabled', { code }), button);
  }

  async function remove({ id, code, revision }, button) {
    const ok = await confirmDialog({ title: t('admin.vouchers.deleteTitle', { code }), lead: t('admin.vouchers.deleteLead'),
      tone: 'danger', iconName: 'trash', confirmLabel: t('admin.vouchers.delete') });
    if (!ok || signal.aborted) return;
    await send({ action: 'delete', id, expectedRevision: revision, reason: 'operational_correction' }, t('admin.vouchers.deleted', { code }), button);
  }

  function edit(voucher) {
    if (draft && !globalThis.confirm(t('admin.vouchers.discard'))) return;
    editing = voucher.id;
    draft = null;
    feedback = '';
    render();
    const form = host.querySelector('[data-voucher-form]');
    form.scrollIntoView({ block: 'nearest' });
    form.elements.quantity.focus();
  }

  host.addEventListener('input', event => {
    const form = event.target.closest('[data-voucher-form]');
    if (!form) return;
    draft = Object.fromEntries([...form.elements].filter(input => input.name)
      .map(input => [input.name, input.type === 'checkbox' ? input.checked : input.value]));
    preview();
  }, { signal });

  host.addEventListener('click', async event => {
    const target = event.target.closest('button');
    if (!target || !view) return;
    if (target.matches('[data-voucher-random]')) {
      const { code } = target.form.elements;
      code.value = randomCode();
      code.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (target.matches('[data-voucher-copy]')) {
      try {
        await navigator.clipboard.writeText(target.dataset.voucherCopy);
        say(t('admin.vouchers.copied', { code: target.dataset.voucherCopy }));
      } catch { /* Trình duyệt chặn clipboard: mã vẫn hiện để chép tay. */ }
      return;
    }
    if (target.matches('[data-voucher-cancel]')) {
      editing = null;
      draft = null;
      feedback = '';
      render();
      return;
    }
    const voucher = view.vouchers.find(item => item.id === target.closest('[data-voucher]')?.dataset.voucher);
    if (!voucher) return;
    if (target.matches('[data-voucher-edit]')) edit(voucher);
    else if (target.matches('[data-voucher-toggle]')) void toggle(voucher, target);
    else if (target.matches('[data-voucher-delete]')) void remove(voucher, target);
  }, { signal });

  host.addEventListener('submit', async event => {
    const form = event.target.closest('[data-voucher-form]');
    if (!form) return;
    event.preventDefault();
    if (!form.reportValidity()) return;
    const voucher = current();
    const { elements } = form;
    const value = { quantity: Number(elements.quantity.value), withSale: elements.withSale.checked,
      startsAt: fromLocalInput(elements.startsAt.value) || null, endsAt: fromLocalInput(elements.endsAt.value) || null };
    const code = voucher?.code ?? normalizeVoucherCode(elements.code.value);
    if (!code) {
      say(t('cardPlan.voucher.error.code'));
      elements.code.focus();
      return;
    }
    if (value.endsAt && (value.endsAt <= (value.startsAt ?? '') || (!voucher && Date.parse(value.endsAt) <= Date.now()))) {
      say(t('cardPlan.voucher.error.period'));
      elements.endsAt.focus();
      return;
    }
    const percent = voucher?.percent ?? Number(elements.percent.value);
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    const ok = await confirmDialog({ title: t(voucher ? 'admin.vouchers.confirmSave' : 'admin.vouchers.confirmCreate', { code }), iconName: 'ticket',
      rows: [[t('admin.vouchers.percent'), `${percent}%`],
        [t('admin.vouchers.quantity'), ...(voucher && voucher.quantity !== value.quantity ? [String(voucher.quantity)] : []), String(value.quantity)],
        [t('admin.vouchers.period.label'), periodText(value)],
        [t('admin.vouchers.withSale'), t(value.withSale ? 'admin.confirm.on' : 'admin.confirm.off')]],
      note: t('admin.vouchers.confirmNote'), confirmLabel: t(voucher ? 'admin.vouchers.save' : 'admin.vouchers.create') });
    if (signal.aborted) return;
    if (!ok) {
      button.disabled = false;
      return;
    }
    if (voucher) void send({ action: 'update', id: voucher.id, expectedRevision: voucher.revision, reason: 'operational_correction',
      voucher: { ...value, enabled: voucher.enabled } }, t('admin.vouchers.saved', { code }), button);
    else void send({ action: 'create', reason: 'scheduled', voucher: { code, percent, ...value } }, t('admin.vouchers.created', { code }), button);
  }, { signal });

  globalThis.addEventListener('beforeunload', event => {
    if (!draft) return;
    event.preventDefault();
    event.returnValue = true;
  }, { signal });
  return { beforeLeave: () => !draft || globalThis.confirm(t('admin.vouchers.discard')), ready: load().catch(error => {
    if (!signal.aborted) host.innerHTML = `<section class="admin-module"><h1>${text('admin.vouchers.title')}</h1><p role="alert">${e(error.message)}</p></section>`;
  }), dispose: () => life.abort() };
}
