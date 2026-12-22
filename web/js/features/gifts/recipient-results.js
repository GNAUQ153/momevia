import { selectMarkup } from '../../ui/select.js';
import { api, escapeHtml as e } from '../../core/api.js';
import { attr, text, message, setText } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { buttonMarkup, inputMarkup } from '../../ui/controls.js';
import { rsvpCounts, isRsvpStatus, RSVP_STATUSES } from '../../shared/delivery/rsvp.js';
import { recipientWorkbookBytes } from '../../shared/delivery/recipient-workbook.js';
import { loadRecipientXlsx } from './recipient-import.js';

// These names come only from the just-submitted form. Match by source row, not display order.
export function exportRows(recipients, openingNames) {
  return recipients.map(row => ({ ...row, openingName: openingNames?.[row.row - 2] || row.openingName }));
}

function mountExport(host, recipients, openingNames) {
  const anchor = host.querySelector('a[download]');
  const path = anchor.getAttribute('href');
  const notice = host.ownerDocument.createElement('p');
  notice.className = 'recipient-results__note';
  notice.setAttribute('role', 'status');
  anchor.parentElement.after(notice);
  const missing = recipients.some(row => Object.hasOwn(row, 'openingName') && !row.openingName);
  const restore = missing && openingNames && exportRows(recipients, openingNames).every(row => row.openingName);
  anchor.addEventListener('keydown', event => {
    if (!anchor.hasAttribute('href') && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      anchor.click();
    }
  });
  notice.hidden = !restore;
  if (missing && !restore) {
    setText(notice, message('recipient.results.originalNames'));
  } else if (restore) {
    setText(notice, message('recipient.results.saveNames'));
    notice.classList.add('is-important');
  }
  // Nút đầu trang luôn tải đủ danh sách, dù bảng phía dưới đang lọc.
  const save = host.closest('.success-card')?.querySelector('[data-roster-save]');
  if (save) save.hidden = !restore;
  if (save && restore) {
    save.innerHTML = `<p>${text('recipient.results.saveNames')}</p>
      ${buttonMarkup({ class: 'btn btn--dark' }, icon('download', 17) + text('recipient.results.saveAll', { count: recipients.length }))}`;
    save.querySelector('button').addEventListener('click', () => download(recipients));
    notice.hidden = true;
  }
  let visible = recipients;
  anchor.addEventListener('click', async event => {
    if (!visible.length) { event.preventDefault(); return; }
    if (missing) notice.hidden = false;
    // Normal full downloads still use the server. A filtered file must match the displayed snapshot.
    if (!restore && visible === recipients) return;
    event.preventDefault();
    await download(visible);
  });
  async function download(selection) {
    const rows = restore ? exportRows(selection, openingNames) : selection;
    try {
      const { zipSync } = await loadRecipientXlsx();
      if (!host.isConnected) return;
      const file = new Blob([recipientWorkbookBytes(rows, zipSync)], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'recipients.xlsx';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setText(notice, message('recipient.results.exportFailed'));
      notice.hidden = false;
    }
  }
  return rows => {
    visible = rows;
    if (rows.length && !restore && rows === recipients) anchor.setAttribute('href', path);
    else anchor.removeAttribute('href');
    anchor.setAttribute('role', anchor.hasAttribute('href') ? 'link' : 'button');
    anchor.tabIndex = rows.length ? 0 : -1;
    anchor.setAttribute('aria-disabled', String(!rows.length));
    setText(anchor.querySelector('span'), message('recipient.results.exportCount', { count: rows.length }));
  };
}

function attendanceSummary(recipients) {
  const counts = rsvpCounts(recipients);
  return `<dl class="recipient-totals" ${attr('aria-label', 'rsvp.summary')}>
    ${[...RSVP_STATUSES, 'unanswered'].map(status => `<div>
      <dt>${text(`rsvp.status.${status}`)}</dt><dd>${counts[status]}</dd>
    </div>`).join('')}
  </dl>`;
}

function recipientRow(r, deliveryMode, filter, repeatedName) {
  const decision = isRsvpStatus(r.rsvp?.status) ? r.rsvp.status : null;
  // A decision already implies a response. Keep delivery progress distinct for guests without one.
  const status = decision ? text(`rsvp.status.${decision}`)
    : filter === 'all' ? text(`recipient.status.${r.status}`) : '';
  const meta = [
    !deliveryMode && text(`recipient.source.${r.source}`),
    r.row && (filter === 'all' || repeatedName) && text('recipient.results.row', { row: r.row }),
    r.rsvp?.partySize && text('recipient.results.party', { count: r.rsvp.partySize }),
  ].filter(Boolean);
  return `<article class="recipient-result">
    <div class="recipient-result__header"><strong>${e(r.name)}</strong>
      ${status ? `<span class="recipient-result__status" data-decision="${decision ?? ''}">${status}</span>` : ''}
    </div>
    ${r.rsvp?.note ? `<p>${e(r.rsvp.note)}</p>` : ''}
    ${meta.length ? `<small>${meta.join(' · ')}</small>` : ''}
    ${r.source === 'list' && deliveryMode !== 'roster' ? `<div class="share-link" data-copy-container>
      ${inputMarkup({ 'data-copy-value': true, readonly: true, value: r.url, 'aria-label': message('gift.share.link') })}
      ${buttonMarkup({ 'data-action': 'copy-link', 'data-value': r.url }, text('gift.share.copy'))}
      ${buttonMarkup({ 'data-action': 'qr', 'data-value': r.url }, text('gift.share.generateQr'))}
    </div>` : ''}
  </article>`;
}

export async function mountRecipientResults(host, slug, openingNames) {
  host.innerHTML = `<p role="status">${text('recipient.results.loading')}</p>`;
  const { recipients, attendance, deliveryMode } = await api.get(`/gifts/gifts/mine/${encodeURIComponent(slug)}/recipients`);
  if (!host.isConnected) return;
  const hasRsvp = attendance || recipients.some(r => r.rsvp);
  const total = recipients.length;
  host.innerHTML = `<div class="recipient-results">
    <h2>${text('recipient.results.title', { count: total })}</h2>
    ${attendance ? '<p data-rsvp-window></p>' : ''}
    ${!deliveryMode && recipients.some(r => r.source === 'list') ? `<p>${text('recipient.results.hint')}</p>` : ''}
    ${hasRsvp && total ? attendanceSummary(recipients) : ''}
    ${total ? `<div class="recipient-results__actions">
      <label><span class="visually-hidden">${text('recipient.results.filter')}</span>
        ${selectMarkup({ 'data-recipient-filter': true }, `<option value="all">${text('recipient.results.all')}</option>
          <option value="created">${text('recipient.status.created')}</option>
          <option value="confirmed">${text('recipient.status.confirmed')}</option>
          <option value="replied">${text('recipient.status.replied')}</option>`)}
      </label>
      <a class="btn btn--outline" href="/api/gifts/gifts/mine/${encodeURIComponent(slug)}/recipients.xlsx" download>
        ${icon('download', 17)} <span></span>
      </a>
    </div>` : ''}
    <div data-recipient-results></div>
  </div>`;
  const updateExport = total ? mountExport(host, recipients, openingNames) : null;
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
  const names = new Set();
  const duplicates = new Set();
  for (const { name } of recipients) {
    if (names.has(name)) duplicates.add(name);
    names.add(name);
  }
  function render(status) {
    const visible = status === 'all' ? recipients : recipients.filter(r => status === r.status);
    updateExport?.(visible);
    rows.innerHTML = visible
      .map(r => recipientRow(r, deliveryMode, status, duplicates.has(r.name))).join('') ||
      `<p role="status">${text(total ? 'recipient.results.empty' : 'recipient.results.none')}</p>`;
  }
  host.querySelector('[data-recipient-filter]')?.addEventListener('change', event => render(event.target.value));
  render('all');
}
