// Hiển thị đợt sale cho người mua: nhãn % giảm, giá gốc bị gạch và thời gian còn lại.
// Chỉ để xem; số tiền thật luôn do máy chủ tính khi tạo đơn.
import { saleOffer } from '../../shared/card-plan.js';
import { countdown } from './sale-watch.js';
import { formatCurrency, t } from '../../core/i18n.js';

/** Thời gian còn lại tới `endsAt`, làm tròn theo ngày, giờ hoặc phút. */
export function saleTimeLeft(endsAt, now = Date.now()) {
  const left = Math.max(0, Date.parse(endsAt) - now);
  if (left <= 3600000) {
    const seconds = Math.ceil(left / 1000);
    return [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
  }
  const minutes = Math.ceil(left / 60_000);
  if (minutes >= 48 * 60) return t('cardPlan.sale.days', { count: Math.floor(minutes / 1440) });
  return t('cardPlan.sale.hours', { count: Math.floor(minutes / 60) });
}

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter(child => child != null));
  return node;
}

/** Giá sale kèm giá gốc bị gạch; trình đọc màn hình đọc rõ "giá gốc". */
export function salePrice(value, list) {
  const now = element('strong', 'plan-sale-price__now', formatCurrency(value));
  if (!(list > value)) return element('span', 'plan-sale-price', now);
  const was = element('s', 'plan-sale-price__was', formatCurrency(list));
  was.setAttribute('aria-label', t('cardPlan.sale.was', { price: { format: 'currency', value: list } }));
  return element('span', 'plan-sale-price', now, ' ', was);
}

export function offerBadge(offer) {
  if (!offer.percent) return t('home.sale.save', { amount: { format: 'currency', value: offer.list - offer.price } });
  return t(offer.addon ? 'cardPlan.sale.extraBadge' : 'cardPlan.sale.badge', { percent: offer.percent });
}

export function saleClock(target, sale, serverNow) {
  countdown(target, sale, now => t('cardPlan.sale.endsIn', { time: saleTimeLeft(sale.endsAt, now) }), serverNow);
}

export function saleRibbon(sale, className = '', paid = false, serverNow) {
  const offer = saleOffer(sale, paid);
  if (!offer) return null;
  const label = !offer.addon && offer.percent ? t('cardPlan.sale.baseBadge', { percent: offer.percent }) : offerBadge(offer);
  const badge = element('span', 'plan-sale-ribbon__badge', label);
  const time = element('span', 'plan-sale-ribbon__time');
  saleClock(time, sale, serverNow);
  return element('p', `plan-sale-ribbon ${className}`.trim(), badge, element('span', 'plan-sale-ribbon__name', sale.name), time);
}
