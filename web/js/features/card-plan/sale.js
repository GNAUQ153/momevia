// Hiển thị đợt sale cho người mua: nhãn % giảm, giá gốc bị gạch và thời gian còn lại.
// Chỉ để xem; số tiền thật luôn do máy chủ tính khi tạo đơn.
import { formatCurrency, t } from '../../core/i18n.js';

/** Thời gian còn lại tới `endsAt`, làm tròn theo ngày, giờ hoặc phút. */
export function saleTimeLeft(endsAt, now = Date.now()) {
  const left = Math.max(0, Date.parse(endsAt) - now);
  const minutes = Math.max(1, Math.ceil(left / 60_000));
  if (minutes >= 48 * 60) return t('cardPlan.sale.days', { count: Math.floor(minutes / 1440) });
  if (minutes >= 60) return t('cardPlan.sale.hours', { count: Math.floor(minutes / 60) });
  return t('cardPlan.sale.minutes', { count: minutes });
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

/** Dải đợt sale: tên, % giảm và thời gian còn lại. */
export function saleRibbon(sale, className = '') {
  const badge = element('span', 'plan-sale-ribbon__badge', t('cardPlan.sale.badge', { percent: sale.percent }));
  const time = element('span', 'plan-sale-ribbon__time', t('cardPlan.sale.endsIn', { time: saleTimeLeft(sale.endsAt) }));
  return element('p', `plan-sale-ribbon ${className}`.trim(), badge, element('span', 'plan-sale-ribbon__name', sale.name), time);
}
