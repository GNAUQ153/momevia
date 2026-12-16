import { escapeHtml as e } from '../../core/api.js';
import { attr, text } from '../../core/i18n.js';

export function contextMarkup(ticket) {
  return `${ticket.orderCode ? `<p>${text('support.orderValue', { code: ticket.orderCode })}</p>` : ''}
    ${ticket.giftPath ? `<p>${text('support.giftValue', { path: ticket.giftPath })}</p>` : ''}
    ${ticket.photoDataUrl ? `<details class="support-evidence"><summary>${text('support.photoAlt')}</summary>
      <img loading="lazy" src="${e(ticket.photoDataUrl)}" ${attr('alt', 'support.photoAlt')}></details>` : ''}`;
}

export const supportDate = value => text('common.values.date', { date: {
  format: 'date', value, options: { dateStyle: 'short', timeStyle: 'short' },
} });

export function threadMarkup(messages, admin = false) {
  return messages.map(item => {
    const staff = item.author === 'admin';
    return `<div class="support-turn${staff ? ' support-turn--staff' : ''}">
      <strong>${text(staff ? 'support.team' : admin ? 'support.customer' : 'support.you')}</strong>
      <small>${supportDate(item.createdAt)}</small><p>${e(item.body)}</p>
      ${admin && staff ? `<small>${text('support.delivery.' + item.delivery)}</small>` : ''}
    </div>`;
  }).join('');
}
