import { selectMarkup } from '../../ui/select.js';
import { api, escapeHtml as e } from '../../core/api.js';
import { text, message, setText } from '../../core/i18n.js';
import { buttonMarkup, inputMarkup } from '../../ui/controls.js';
import { rsvpCounts, isRsvpStatus } from '../../shared/rsvp.js';

export async function mountRecipientResults(host, slug) {
  host.innerHTML = `<p role="status">${text('recipient.results.loading')}</p>`;
  const { recipients, attendance, deliveryMode } = await api.get(`/gifts/gifts/mine/${encodeURIComponent(slug)}/recipients`);
  if (!host.isConnected) return;
  const hasRsvp = attendance || recipients.some(r => r.rsvp);
  const counts = rsvpCounts(recipients);
  const summary = hasRsvp ? `<section class="rsvp-panel"><h3>${text('rsvp.summary')}</h3><p>${text('rsvp.summaryCounts', counts)}</p>${attendance ? '<p data-rsvp-window></p>' : ''}</section>` : '';
  host.innerHTML = `<div class="recipient-results"><h2>${text('recipient.results.title', { count: recipients.length })}</h2><p>${text(deliveryMode ? 'delivery.resultsHint' : 'recipient.results.hint')}</p>${summary}<a class="btn btn--outline" href="/api/gifts/gifts/mine/${encodeURIComponent(slug)}/recipients.xlsx" download>${text('recipient.results.export')}</a><label class="field"><span>${text('recipient.results.filter')}</span>${selectMarkup({ 'data-recipient-filter': true }, `<option value="all">${text('recipient.results.all')}</option><option value="created">${text('recipient.status.created')}</option><option value="confirmed">${text('recipient.status.confirmed')}</option><option value="replied">${text('recipient.status.replied')}</option>`)}</label><div data-recipient-results></div></div>`;
  if (attendance) {
    const state = host.querySelector('[data-rsvp-window]');
    const showWindow = () => {
      if (!state.isConnected) return;
      const remaining = Date.parse(attendance.eventAt) - Date.now();
      if (!attendance.accepting || !(remaining > 0)) { setText(state, message('rsvp.closed')); return; }
      setText(state, message('rsvp.acceptingUntil', { date: { format: 'date', value: attendance.eventAt,
        options: { timeZone: attendance.timeZone, dateStyle: 'medium', timeStyle: 'short' } } }));
      setTimeout(showWindow, Math.min(remaining, 60000));
    };
    showWindow();
  }
  const rows = host.querySelector('[data-recipient-results]');
  function render(status) {
    rows.innerHTML = recipients.filter(r => status === 'all' || status === r.status).map(r => `<article class="recipient-result"><strong>${e(r.name)}</strong><span>${text(`recipient.source.${r.source}`)} - ${text(`recipient.status.${r.status}`)}${r.row ? ` - ${text('recipient.results.row', { row: r.row })}` : ''}</span>${r.rsvp ? `<span>${text('rsvp.title')}: ${text(`rsvp.status.${isRsvpStatus(r.rsvp.status) ? r.rsvp.status : 'unanswered'}`)}</span>` : ''}${r.rsvp?.partySize ? `<span>${text('rsvp.partySize')}: ${e(r.rsvp.partySize)}</span>` : ''}${r.rsvp?.note ? `<p>${e(r.rsvp.note)}</p>` : ''}${r.source === 'list' && deliveryMode !== 'roster' ? `<div class="share-link" data-copy-container>
      ${inputMarkup({ 'data-copy-value': true, readonly: true, value: r.url, 'aria-label': message('gift.share.link') })}
      ${buttonMarkup({ 'data-action': 'copy-link', 'data-value': r.url }, text('gift.share.copy'))}
      ${buttonMarkup({ 'data-action': 'qr', 'data-value': r.url }, text('gift.share.generateQr'))}
    </div>` : ''}</article>`).join('');
  }
  host.querySelector('select').addEventListener('change', event => render(event.target.value)); render('all');
}
