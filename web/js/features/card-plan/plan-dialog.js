// Hộp thoại Gói thiệp: cho người gửi thấy thiệp đang dùng gì thuộc gói, chọn số người nhận và thanh toán qua payOS.
// Số tiền hiển thị chỉ để xem trước; máy chủ tính lại khi tạo đơn.
import { formatCurrency, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { node, trapDialog } from '../canvas-editor/dom.js';
import { CARD_PLAN_LIMITS, CARD_PLAN_PAYMENT_MINUTES, cardPlanOrderAmount, cardPlanQuote } from '../../shared/card-plan.js';
import { saleRibbon, salePrice } from './sale.js';
import { watchPlan } from './sale-watch.js';
import { trackSale } from '../analytics/journey.js';
import { voucherAmount } from '../../shared/card-plan-voucher.js';
import { createVoucherField } from './voucher-field.js';

const html = (markup) => {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild;
};

// Tham số tiền cho t(): định dạng theo ngôn ngữ đang chọn, không chèn mã đánh dấu HTML vào chữ thuần.
const money = value => ({ format: 'currency', value });

export const cardPlanReturnKey = orderId => `momevia:card-plan:return:${orderId}`;

function lockedLines(usage) {
  const lines = [];
  if (usage.stickers.length) lines.push(t('cardPlan.dialog.usage.stickers', { count: usage.stickers.length }));
  if (usage.effects.length) lines.push(t('cardPlan.dialog.usage.effects', { name: t(`cardStudio.option.effect.${usage.effects[0]}`) }));
  if (usage.music) lines.push(t('cardPlan.dialog.usage.music'));
  if (usage.mode === 'list') lines.push(t('cardPlan.dialog.usage.list', { count: usage.listCount }));
  return lines;
}

/**
 * Mở hộp thoại mua gói cho một bản thiết kế.
 * @returns {Promise<'paid' | 'redirect' | null>} 'paid' khi gói đã mở ngay (thanh toán mô phỏng), 'redirect' khi chuyển sang payOS.
 */
export async function openCardPlanDialog(options) {
  let previous;
  for (;;) {
    const result = await showQuote(options, previous);
    // { reopen }: mở lại với cùng số người nhận và mã giảm giá. `notice` là báo giá vừa đổi; quay lại từ payOS thì không báo.
    if (!result?.reopen) return result;
    previous = result.reopen;
  }
}

async function showQuote({ request, designId, signal, dialogs = new Set(), mode = 'publish' }, previous) {
  if (signal?.aborted) return null;
  const timedSignal = parent => AbortSignal.any([...(parent ? [parent] : []), AbortSignal.timeout(12000)]);
  const state = await request(`/designs/designs/${encodeURIComponent(designId)}/card-plan`, undefined, { signal: timedSignal(signal) });
  if (signal?.aborted || !state.active) return null;
  const settings = state.settings;
  const quote = mode === 'addon' && !state.purchasePaused && state.payment
    ? cardPlanQuote(settings, state.plan, 0) : state.quote;
  if (state.purchasePaused || !quote) {
    const title = t(state.purchasePaused ? 'cardPlan.dialog.paused' : 'cardPlan.dialog.quoteLimitTitle');
    const hint = state.purchasePaused ? t('cardPlan.dialog.pausedHint')
      : t('cardPlan.dialog.quoteLimitHint', { blocks: CARD_PLAN_LIMITS.maxBlocks, capacity: CARD_PLAN_LIMITS.maxRecipients });
    const close = node('button', { type: 'button', class: 'card-plan-dialog__later' }, t('cardPlan.dialog.later'));
    const dialog = node('dialog', { class: 'editor-preview-dialog card-plan-dialog card-plan-dialog--notice', 'aria-label': title },
      node('h2', {}, title), node('p', {}, hint),
      node('div', { class: 'card-plan-dialog__choices' }, node('a', { href: '/studio' }, t('studio.plans.title')), close));
    document.body.append(dialog);
    dialogs.add(dialog);
    return new Promise(resolve => {
      const dismiss = trapDialog(dialog, () => { dialogs.delete(dialog); resolve(null); }, { signal });
      close.addEventListener('click', dismiss, { once: true });
    });
  }
  const minimum = quote.blocks;
  const included = state.plan.paid ? state.plan.capacity : settings.baseRecipients;
  const maximum = Math.min(CARD_PLAN_LIMITS.maxBlocks, Math.floor((CARD_PLAN_LIMITS.maxRecipients - included) / settings.addonRecipients));
  let blocks = Math.max(minimum, Math.min(previous?.blocks ?? minimum, maximum));
  const lifetime = new AbortController();
  const usage = lockedLines(state.usage);
  const paid = state.plan.paid;
  // Đợt sale: giá trong `settings` đã là giá sale; giá gốc lấy từ `sale` để gạch đi.
  const sale = state.sale ?? null;
  const ribbon = saleRibbon(sale, 'card-plan-dialog__sale', paid, state.serverNow);

  const count = node('output', { class: 'card-plan-dialog__count', 'aria-live': 'polite' });
  const less = node('button', { type: 'button', class: 'card-plan-dialog__step', 'aria-label': t('cardPlan.dialog.less') }, '−');
  const more = node('button', { type: 'button', class: 'card-plan-dialog__step', 'aria-label': t('cardPlan.dialog.more') }, '+');
  const lines = node('dl', { class: 'card-plan-dialog__lines' });
  const total = node('span', { class: 'card-plan-dialog__total-value' });
  const error = node('p', { class: 'card-plan-dialog__error', role: 'alert', hidden: true });
  if (previous?.notice) { error.hidden = false; error.textContent = t('cardPlan.error.quoteChanged'); }
  const pay = node('button', { type: 'submit', class: 'editor-primary card-plan-dialog__pay' });
  // Gói tính theo từng thiệp: nếu đã trả gói ở thiệp khác mà chưa gửi, nhắc mở thiệp đó (thẻ mới, giữ nguyên bản đang sửa).
  const spare = !paid && state.spare?.length ? node('section', { class: 'card-plan-dialog__spare', role: 'note' },
    node('h3', {}, t('cardPlan.dialog.spareTitle')),
    node('p', {}, t('cardPlan.dialog.spareLead')),
    node('ul', {}, ...state.spare.map(item => node('li', {},
      node('a', { href: `/design/${encodeURIComponent(item.designId)}`, target: '_blank', rel: 'noopener' },
        item.title || t('cardPlan.dialog.spareUntitled'),
        node('span', { class: 'visually-hidden' }, ` (${t('cardPlan.dialog.spareNewTab')})`)),
      node('span', {}, t('cardPlan.dialog.spareRemaining', { count: item.remaining })))))) : null;
  const benefits = paid ? [] : [
    t('cardPlan.dialog.benefit.features'), t('cardPlan.dialog.benefit.list'),
    t('cardPlan.dialog.benefit.recipients', { count: settings.baseRecipients }),
  ];
  // Máy chủ nhận được mã thì báo `vouchers`; máy chủ bản cũ không báo nên ô nhập tự ẩn.
  const voucherField = state.vouchers ? createVoucherField({ signal: lifetime.signal, onChange: () => render(),
    check: async code => (await request(`/designs/designs/${encodeURIComponent(designId)}/card-plan/voucher`, { code },
      { signal: timedSignal(lifetime.signal) })).voucher }) : null;
  const secure = node('p', { class: 'card-plan-dialog__secure' }, html(`<span>${icon('shield', 14)}</span>`),
    (state.simulated || state.payment === 'demo') ? t('cardPlan.dialog.demo')
      : `${t('cardPlan.dialog.payos')} ${t('cardPlan.dialog.window', { minutes: CARD_PLAN_PAYMENT_MINUTES })}`);
  // Trái (trên điện thoại là phía trên): được gì. Phải: chọn số người, nhập mã. Tổng tiền và nút thanh toán luôn hiện ở đáy.
  const intro = node('div', { class: 'card-plan-dialog__intro' },
    node('header', { class: 'card-plan-dialog__head' },
      html('<img class="card-plan-dialog__mark" src="/assets/momevia-mark.webp" alt="" width="36" height="17" decoding="async" />'),
      node('h2', {}, t(paid ? 'cardPlan.dialog.addonTitle' : 'cardPlan.dialog.title')),
      node('p', {}, paid ? t('cardPlan.dialog.addonLead', { used: state.plan.used, capacity: state.plan.capacity }) : t('cardPlan.dialog.lead'))),
    ribbon,
    benefits.length ? node('ul', { class: 'card-plan-dialog__benefits' },
      ...benefits.map(line => node('li', {}, html(`<span>${icon('check', 18)}</span>`), line))) : null,
    usage.length ? node('section', { class: 'card-plan-dialog__usage' },
      node('h3', {}, t('cardPlan.dialog.usageTitle')),
      node('ul', {}, ...usage.map(line => node('li', {}, html(`<span>${icon('lock', 16)}</span>`), line)))) : null,
    spare);
  const order = node('div', { class: 'card-plan-dialog__order' },
    node('div', { class: 'card-plan-dialog__stepper' },
      node('div', {},
        node('span', { class: 'card-plan-dialog__stepper-label' }, t('cardPlan.dialog.recipients')),
        node('p', { class: 'card-plan-dialog__hint' }, t('cardPlan.dialog.addonHint', {
          price: money(settings.addonPriceVnd), count: settings.addonRecipients }))),
      node('div', { class: 'card-plan-dialog__stepper-control' }, less, count, more)),
    voucherField?.element,
    lines);
  const content = node('div', { class: 'card-plan-dialog__content' }, intro, order);
  const form = node('form', {}, content, error,
    node('div', { class: 'card-plan-dialog__foot' },
      node('div', { class: 'card-plan-dialog__total' }, node('span', {}, t('cardPlan.dialog.total')), total),
      node('button', { type: 'button', class: 'card-plan-dialog__later', 'data-plan-close': '' }, t('cardPlan.dialog.later')),
      pay, secure));

  // Số tiền phải trả sau mã giảm giá; `discountVnd` bằng 0 khi không dùng mã.
  function due() {
    const amount = cardPlanOrderAmount(settings, { base: !paid, blocks });
    return voucherField?.voucher ? { ...amount, ...voucherAmount(amount.amountVnd, voucherField.voucher.percent) } : { ...amount, discountVnd: 0 };
  }
  function render() {
    const amount = due();
    const capacity = (paid ? state.plan.capacity : 0) + amount.recipients;
    count.value = t('cardPlan.dialog.people', { count: capacity });
    less.disabled = blocks <= minimum;
    more.disabled = blocks >= CARD_PLAN_LIMITS.maxBlocks || capacity + settings.addonRecipients > CARD_PLAN_LIMITS.maxRecipients;
    const tooMany = capacity > CARD_PLAN_LIMITS.maxRecipients;
    pay.disabled = tooMany || Boolean(voucherField?.busy);
    if (tooMany) { error.hidden = false; error.textContent = t('cardPlan.dialog.purchaseLimit'); }
    const rows = [];
    if (!paid) rows.push([t('cardPlan.dialog.base', { count: settings.baseRecipients }),
      salePrice(settings.basePriceVnd, sale?.listBasePriceVnd)]);
    if (blocks) rows.push([t('cardPlan.dialog.addon', { count: blocks * settings.addonRecipients, blocks }),
      salePrice(blocks * settings.addonPriceVnd, sale ? blocks * sale.listAddonPriceVnd : undefined)]);
    if (amount.discountVnd) rows.push([t('cardPlan.voucher.line', voucherField.voucher),
      node('strong', { class: 'card-plan-dialog__discount' }, `−${formatCurrency(amount.discountVnd)}`)]);
    lines.replaceChildren(...rows.flatMap(([label, value]) => [node('dt', {}, label), node('dd', {}, value)]));
    // Một dòng thì trùng với tổng tiền ngay bên dưới.
    lines.hidden = rows.length < 2;
    const listTotal = sale ? (paid ? 0 : sale.listBasePriceVnd) + blocks * sale.listAddonPriceVnd : undefined;
    total.replaceChildren(salePrice(amount.amountVnd, listTotal ?? amount.amountVnd + amount.discountVnd));
    secure.hidden = amount.amountVnd === 0;
    pay.textContent = amount.amountVnd === 0 ? t('cardPlan.voucher.payFree') : t((state.simulated || state.payment === 'demo') ? 'cardPlan.dialog.payDemo' : 'cardPlan.dialog.pay', { amount: money(amount.amountVnd) });
  }
  less.addEventListener('click', () => { blocks = Math.max(minimum, blocks - 1); render(); }, { signal: lifetime.signal });
  more.addEventListener('click', () => { blocks += 1; render(); }, { signal: lifetime.signal });
  // Hộp thoại mở lại: giữ cả số người nhận và mã giảm giá (mã đã áp hoặc đang gõ dở).
  const reopen = notice => ({ reopen: { blocks, notice, voucherCode: voucherField?.voucher?.code } });
  render();

  const dialog = node('dialog', { class: `editor-preview-dialog card-plan-dialog card-plan-dialog--quote${paid ? '' : ' card-plan-dialog--wide'}`,
    'aria-labelledby': 'card-plan-title' }, form);
  const heading = form.querySelector('h2');
  heading.id = 'card-plan-title';
  // Mở hộp thoại thì focus vào tiêu đề. Không có dòng này, Chrome focus vùng cuộn nội dung (vẽ viền quanh cả khung) hoặc nút "+".
  heading.tabIndex = -1;
  heading.autofocus = true;
  return new Promise(resolve => {
    let result = null;
    let closed = false;
    document.body.append(dialog);
    dialogs.add(dialog);
    const closeDialog = trapDialog(dialog, () => {
      if (closed) return;
      closed = true;
      dialogs.delete(dialog);
      resolve(result);
    }, { signal, lifetime });
    form.querySelector('[data-plan-close]').addEventListener('click', () => closeDialog(), { signal: lifetime.signal });
    // Một mã thao tác cho mỗi lần mở hộp thoại: bấm lại không tạo thêm đơn.
    const idempotencyKey = globalThis.crypto.randomUUID();
    let submitting = false;
    const requote = () => {
      if (closed || submitting) return;
      result = reopen(true);
      closeDialog();
    };
    if (ribbon) trackSale('sale_quote', sale.id);
    if (previous) content.scrollTop = content.scrollHeight;
    if (previous?.voucherCode) voucherField?.restore(previous.voucherCode);
    watchPlan({
      signal: lifetime.signal, initial: state,
      read: options => request('/designs/card-plan/config', undefined, options),
      onExpire: requote,
      onChange(next) {
        if (closed || submitting) return;
        const sameQuote = next.active && !next.purchasePaused && next.payment === state.payment &&
          ['basePriceVnd', 'addonPriceVnd', 'baseRecipients', 'addonRecipients'].every(key => next.settings[key] === settings[key]);
        // A deadline edit does not change the selected capacity or amount.
        if (sameQuote && sale && next.sale?.id === sale.id &&
            JSON.stringify(next.settings.lockedEffects) === JSON.stringify(settings.lockedEffects) &&
            JSON.stringify(next.settings.lockedStickers) === JSON.stringify(settings.lockedStickers) &&
            next.settings.lockMusic === settings.lockMusic) {
          state.revision = next.revision;
          const updated = saleRibbon(next.sale, 'card-plan-dialog__sale', paid, next.serverNow);
          if (updated) form.querySelector('.card-plan-dialog__sale')?.replaceWith(updated);
        } else requote();
      },
    });
    // Bấm Quay lại từ trang payOS: trình duyệt khôi phục nguyên trang từ bộ nhớ đệm (bfcache), hộp thoại còn mở
    // với nút Thanh toán đang khoá. Mở lại hộp thoại mới với cùng số người nhận: giá mới, mã thao tác mới,
    // máy chủ trả lại link payOS của đơn còn hạn hoặc đóng đơn quá hạn rồi tạo đơn mới.
    globalThis.addEventListener('pageshow', event => {
      if (!event.persisted || closed || result !== 'redirect') return;
      result = reopen(false);
      closeDialog();
    }, { signal: lifetime.signal });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (pay.disabled) return;
      // Gõ mã mà chưa bấm Áp dụng: áp mã và cho xem giá mới, không trừ tiền theo giá chưa giảm.
      if (voucherField?.typed) {
        void voucherField.apply();
        return;
      }
      submitting = true;
      pay.disabled = less.disabled = more.disabled = true;
      voucherField?.lock(true);
      error.hidden = true;
      try {
        const { order } = await request(`/designs/designs/${encodeURIComponent(designId)}/card-plan/orders`, { idempotencyKey, blocks, expectedCapacity: state.plan.capacity, quoteRevision: state.revision,
          expectedAmountVnd: due().amountVnd, ...(voucherField?.voucher && { voucherCode: voucherField.voucher.code }) }, { signal: timedSignal(lifetime.signal) });
        if (closed) return;
        if (order.status === 'paid') {
          result = 'paid';
          closeDialog();
          return;
        }
        try {
          sessionStorage.setItem(cardPlanReturnKey(order.id), mode);
        } catch { /* Không có sessionStorage: trang kết quả vẫn có nút quay lại thiệp. */ }
        result = 'redirect';
        location.assign(order.checkoutUrl || `/studio/card-plan/${encodeURIComponent(order.id)}`);
      } catch (failure) {
        if (closed) return;
        if (failure.messageKey === 'cardPlan.error.paymentUnavailable') {
          pay.disabled = less.disabled = more.disabled = true;
          error.replaceChildren(t('cardPlan.dialog.pausedHint'), ' ', node('a', { href: '/studio' }, t('studio.plans.title')));
          error.hidden = false;
          return;
        }
        if (failure.messageKey === 'cardPlan.error.quoteChanged' || failure.messageKey === 'cardPlan.error.stale') {
          result = reopen(true);
          closeDialog();
          return;
        }
        voucherField?.lock(false);
        render();
        // Mã hết lượt hoặc hết hạn giữa lúc xem và lúc thanh toán: báo ngay tại ô mã, giá về mức chưa giảm.
        if (failure.messageKey?.startsWith('cardPlan.voucher.error.') && failure.messageKey !== 'cardPlan.voucher.error.switching') {
          submitting = false;
          voucherField?.reject(failure.message);
          return;
        }
        const uncertain = !failure.status || failure.status >= 500;
        error.textContent = uncertain ? t('cardPlan.dialog.retryOrder') : failure.message || t('cardPlan.error.link');
        // An uncertain payment must keep its original idempotency key and amount.
        submitting = uncertain;
        if (uncertain) {
          less.disabled = more.disabled = true;
          voucherField?.lock(true);
        }
        if (uncertain || failure.messageKey === 'cardPlan.error.openOrder') {
          error.append(' ', node('a', { href: '/studio' }, t('studio.plans.title')));
        }
        error.hidden = false;
      }
    }, { signal: lifetime.signal });
  });
}
