// Hộp thoại Gói thiệp: cho người gửi thấy thiệp đang dùng gì thuộc gói, chọn số người nhận và thanh toán qua payOS.
// Số tiền hiển thị chỉ để xem trước; máy chủ tính lại khi tạo đơn.
import { formatCurrency, t } from '../../core/i18n.js';
import { errorCopy } from '../../core/api.js';
import { icon } from '../../ui/icons.js';
import { node, trapDialog } from '../canvas-editor/dom.js';
import { CARD_PLAN_LIMITS, cardPlanOrderAmount } from '../../shared/card-plan.js';

const html = (markup) => {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild;
};

// Tham số tiền cho t(): định dạng theo ngôn ngữ đang chọn, không chèn mã đánh dấu HTML vào chữ thuần.
const money = value => ({ format: 'currency', value });

export const pendingPublishKey = designId => `momevia:card-plan:publish:${designId}`;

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
export async function openCardPlanDialog({ request, designId, signal, dialogs = new Set(), mode = 'publish', returnPath = null }) {
  if (signal?.aborted) return null;
  const state = await request(`/designs/designs/${encodeURIComponent(designId)}/card-plan`);
  if (signal?.aborted || !state.active || !state.quote) return null;
  const config = await request('/designs/card-plan/config');
  const settings = config.settings;
  const quote = state.quote;
  const minimum = mode === 'addon' ? Math.max(1, quote.blocks) : quote.blocks;
  let blocks = minimum;
  const lifetime = new AbortController();
  const usage = lockedLines(state.usage);
  const paid = state.plan.paid;

  const count = node('output', { class: 'card-plan-dialog__count', 'aria-live': 'polite' });
  const less = node('button', { type: 'button', class: 'card-plan-dialog__step', 'aria-label': t('cardPlan.dialog.less') }, '−');
  const more = node('button', { type: 'button', class: 'card-plan-dialog__step', 'aria-label': t('cardPlan.dialog.more') }, '+');
  const lines = node('dl', { class: 'card-plan-dialog__lines' });
  const total = node('strong', { class: 'card-plan-dialog__total-value' });
  const error = node('p', { class: 'card-plan-dialog__error', role: 'alert', hidden: true });
  const pay = node('button', { type: 'submit', class: 'editor-primary card-plan-dialog__pay' });
  const benefits = paid ? [] : [
    t('cardPlan.dialog.benefit.features'), t('cardPlan.dialog.benefit.list'),
    t('cardPlan.dialog.benefit.recipients', { count: settings.baseRecipients }),
  ];
  const form = node('form', {},
    node('header', { class: 'card-plan-dialog__head' },
      html(`<span class="card-plan-dialog__mark">${icon('crown', 22)}</span>`),
      node('div', {},
        node('h2', {}, t(paid ? 'cardPlan.dialog.addonTitle' : 'cardPlan.dialog.title')),
        node('p', {}, paid
          ? t('cardPlan.dialog.addonLead', { used: state.plan.used, capacity: state.plan.capacity })
          : t('cardPlan.dialog.lead', { price: money(settings.basePriceVnd), count: settings.baseRecipients })))),
    usage.length ? node('section', { class: 'card-plan-dialog__usage' },
      node('h3', {}, t('cardPlan.dialog.usageTitle')),
      node('ul', {}, ...usage.map(line => node('li', {}, html(`<span>${icon('lock', 14)}</span>`), line)))) : null,
    benefits.length ? node('ul', { class: 'card-plan-dialog__benefits' },
      ...benefits.map(line => node('li', {}, html(`<span>${icon('check', 14)}</span>`), line))) : null,
    node('div', { class: 'card-plan-dialog__stepper' },
      node('span', { class: 'card-plan-dialog__stepper-label' }, t('cardPlan.dialog.recipients')),
      node('div', { class: 'card-plan-dialog__stepper-control' }, less, count, more)),
    node('p', { class: 'card-plan-dialog__hint' }, t('cardPlan.dialog.addonHint', {
      price: money(settings.addonPriceVnd), count: settings.addonRecipients })),
    lines,
    node('div', { class: 'card-plan-dialog__total' }, node('span', {}, t('cardPlan.dialog.total')), total),
    error,
    node('p', { class: 'card-plan-dialog__secure' }, html(`<span>${icon('shield', 14)}</span>`),
      t(state.payment === 'demo' ? 'cardPlan.dialog.demo' : 'cardPlan.dialog.payos')),
    node('div', { class: 'gift-access-actions card-plan-dialog__actions' },
      node('button', { type: 'button', 'data-plan-close': '' }, t('cardPlan.dialog.later')), pay));

  function render() {
    const amount = cardPlanOrderAmount(settings, { base: !paid, blocks });
    const capacity = (paid ? state.plan.capacity : 0) + amount.recipients;
    count.value = t('cardPlan.dialog.people', { count: capacity });
    less.disabled = blocks <= minimum;
    more.disabled = blocks >= CARD_PLAN_LIMITS.maxBlocks || capacity + settings.addonRecipients > CARD_PLAN_LIMITS.maxRecipients;
    const rows = [];
    if (!paid) rows.push([t('cardPlan.dialog.base', { count: settings.baseRecipients }), formatCurrency(settings.basePriceVnd)]);
    if (blocks) rows.push([t('cardPlan.dialog.addon', { count: blocks * settings.addonRecipients, blocks }), formatCurrency(blocks * settings.addonPriceVnd)]);
    lines.replaceChildren(...rows.flatMap(([label, value]) => [node('dt', {}, label), node('dd', {}, value)]));
    total.textContent = formatCurrency(amount.amountVnd);
    pay.textContent = t(state.payment === 'demo' ? 'cardPlan.dialog.payDemo' : 'cardPlan.dialog.pay', { amount: money(amount.amountVnd) });
  }
  less.addEventListener('click', () => { blocks = Math.max(minimum, blocks - 1); render(); }, { signal: lifetime.signal });
  more.addEventListener('click', () => { blocks += 1; render(); }, { signal: lifetime.signal });
  render();

  const dialog = node('dialog', { class: 'editor-preview-dialog gift-access-dialog card-plan-dialog', 'aria-labelledby': 'card-plan-title' }, form);
  form.querySelector('h2').id = 'card-plan-title';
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
    form.addEventListener('submit', async event => {
      event.preventDefault();
      pay.disabled = true;
      error.hidden = true;
      try {
        const { order } = await request(`/designs/designs/${encodeURIComponent(designId)}/card-plan/orders`, { idempotencyKey, blocks });
        if (order.status === 'paid') {
          result = 'paid';
          closeDialog();
          return;
        }
        if (!order.checkoutUrl) throw new Error(t('cardPlan.error.link'));
        try {
          sessionStorage.setItem(pendingPublishKey(designId), JSON.stringify({ orderId: order.id, returnPath: returnPath ?? location.pathname, mode }));
        } catch { /* Không có sessionStorage: trang kết quả vẫn có nút quay lại thiệp. */ }
        result = 'redirect';
        location.assign(order.checkoutUrl);
      } catch (failure) {
        error.textContent = errorCopy(failure);
        error.hidden = false;
        pay.disabled = false;
      }
    }, { signal: lifetime.signal });
  });
}
