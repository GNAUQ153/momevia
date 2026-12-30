import { escapeHtml as e } from '../../shared/locale.js';
import { creatorCopy as c } from './copy.js';

export const canCheckPayment = order => ['pending', 'expired', 'review'].includes(order?.status);

export function checkPayment(api, orderId, signal) {
  return api.post(`/designs/creator/payments/${encodeURIComponent(orderId)}/check`, {}, { signal });
}

export function checkoutLink(order) {
  if (order?.status !== 'pending' || typeof order.checkoutUrl !== 'string') return '';
  let url;
  try {
    url = new URL(order.checkoutUrl);
  } catch {
    return '';
  }
  if (url.origin !== 'https://pay.payos.vn' || url.username || url.password) return '';
  return `<a class="btn btn--dark" href="${e(url.href)}" rel="noopener noreferrer">${c('payWithPayos')}</a>`;
}
