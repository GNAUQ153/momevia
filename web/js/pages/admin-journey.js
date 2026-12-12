import { selectMarkup } from '../ui/select.js';
import { escapeHtml } from '../core/api.js';
import { currentLocale, onLocaleChange, text } from '../core/i18n.js';

const stages = ['trialToDraft', 'draftToEdit', 'draftToSave', 'draftToComplete', 'draftToPublished'];
const recipientStages = ['publishedToInteractiveOpen', 'interactiveSessionToResponse', 'reply_sent', 'rsvp_sent'];
const actions = ['link_copied', 'share_opened', 'share_completed', 'image_downloaded'];
const kinds = ['all', 'invitation', 'greeting', 'unspecified'];
const metric = (label, value) => `<div class="finance-metric"><span>${label}</span><strong>${value}</strong></div>`;
// Mốc báo cáo hiện theo giờ Việt Nam, cùng múi giờ với bảng theo ngày và ô Xem một ngày.
const vnTime = (value, locale) => new Intl.DateTimeFormat(locale, {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
}).format(new Date(value));
const VN_OFFSET_MS = 7 * 3600000;
const RETENTION_MS = 30 * 86400000;
/** Ngày YYYY-MM-DD theo giờ Việt Nam. */
export const vnDate = ms => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);

const dayLabel = (date, locale) => new Intl.DateTimeFormat(locale, { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' })
  .format(new Date(date + 'T00:00:00Z'));

/** Bảng nhóm (nguồn, thiết bị, trang vào): người, lượt và tỉ lệ người trên tổng số người. name trả về HTML đã an toàn. */
function trafficTable(title, entries, total, name, count, percent) {
  const head = key => `<th scope="col" class="is-number">${text('journey.traffic.column.' + key)}</th>`;
  return `<div class="admin-traffic__group"><h3>${title}</h3><div class="admin-table-scroll"><table class="admin-table admin-traffic__table">
    <thead><tr><th scope="col">${text('journey.traffic.column.group')}</th>${head('visitors')}${head('visits')}${head('share')}</tr></thead>
    <tbody>${entries.map(entry => `<tr><th scope="row">${name(entry.key)}</th>
      <td class="is-number">${count.format(entry.visitors)}</td><td class="is-number">${count.format(entry.visits)}</td>
      <td class="is-number">${total ? percent.format(entry.visitors / total) : '—'}</td></tr>`).join('')}</tbody></table></div></div>`;
}

/** Lượt truy cập website: số người, số lượt, khách mới/quay lại, nguồn, thiết bị, trang vào đầu tiên và theo ngày. */
export function trafficSummary(traffic) {
  const heading = `<h2>${text('journey.traffic.title')}</h2><p>${text('journey.traffic.lead')}</p>`;
  if (!traffic) return `<section class="finance-panel admin-data-panel admin-traffic">${heading}<p role="status">${text('journey.traffic.unavailable')}</p></section>`;
  const locale = currentLocale();
  const count = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const label = group => key => text(`journey.traffic.${group}.${key}`);
  const metrics = ['visitors', 'visits', 'new', 'returning'].map(key => metric(text('journey.traffic.' + key),
    count.format({ visitors: traffic.visitors, visits: traffic.visits, new: traffic.newVisitors, returning: traffic.returningVisitors }[key]))).join('');
  if (!traffic.visits) return `<section class="finance-panel admin-data-panel admin-traffic">${heading}
    <div class="admin-metric-grid">${metrics}</div><p role="status">${text('journey.traffic.empty')}</p></section>`;
  const days = [...traffic.daily].reverse();
  return `<section class="finance-panel admin-data-panel admin-traffic">${heading}<div class="admin-metric-grid">${metrics}</div>
    <div class="admin-traffic__groups">
      ${trafficTable(text('journey.traffic.sources'), traffic.sources, traffic.visitors, label('source'), count, percent)}
      ${traffic.otherSources.length ? trafficTable(text('journey.traffic.otherSources'), traffic.otherSources, traffic.visitors, escapeHtml, count, percent) : ''}
      ${trafficTable(text('journey.traffic.devices'), traffic.devices, traffic.visitors, label('device'), count, percent)}
      ${trafficTable(text('journey.traffic.landings'), traffic.landings, traffic.visitors, label('landing'), count, percent)}
      ${traffic.giftSources?.length ? trafficTable(text('journey.traffic.giftSources'), traffic.giftSources,
        traffic.giftVisitors, label('source'), count, percent) : ''}
    </div>
    <div class="admin-traffic__group admin-traffic__daily"><h3>${text('journey.traffic.daily')}</h3><div class="admin-table-scroll"><table class="admin-table admin-traffic__table">
      <thead><tr><th scope="col">${text('journey.traffic.column.date')}</th><th scope="col" class="is-number">${text('journey.traffic.column.visitors')}</th>
        <th scope="col" class="is-number">${text('journey.traffic.column.visits')}</th></tr></thead>
      <tbody>${days.map(day => `<tr><th scope="row">${escapeHtml(dayLabel(day.date, locale))}</th>
        <td class="is-number">${count.format(day.visitors)}</td><td class="is-number">${count.format(day.visits)}</td></tr>`).join('')}</tbody>
    </table></div></div></section>`;
}

export function journeySummary(report, kind = 'all') {
  if (!report.storageConfigured) return `<p role="status">${text('journey.unconfigured')}</p>`;
  const data = kind === 'all' ? report.overall : report.byCardType[kind];
  const locale = currentLocale();
  const count = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1});
  const rate = value => value.denominator ? `${count.format(value.numerator)} / ${count.format(value.denominator)} · ${percent.format(value.rate)}` : text('journey.noSample');
  const elapsed = data.draftToLinkTime;
  // Visit events are recorded before a card type is known.
  const activity = ['cardStarts', 'drafts', 'gifts', 'interactiveSessions'];
  if (kind === 'all') activity.unshift('visits');
  return `<p>${text('journey.window',{from:vnTime(report.from,locale),to:vnTime(report.to,locale)})}</p>
    ${!report.collectionEnabled ? `<p role="status">${text('journey.stopped')}</p>` : ''}
    ${report.droppedSinceStart ? `<p role="status">${text('journey.incomplete',{count:report.droppedSinceStart})}</p>` : ''}
    ${report.purgeFailedSinceStart ? `<p role="status">${text('journey.purge')}</p>` : ''}
    ${Object.hasOwn(report, 'traffic') ? trafficSummary(report.traffic) : ''}
    <section class="finance-panel admin-data-panel"><h2>${text('journey.activity')}</h2><div class="admin-metric-grid">
      ${activity.map(key => metric(text('journey.activity.'+key), data[key] == null ? '—' : count.format(data[key]))).join('')}
    </div></section>
    <section class="finance-panel admin-data-panel"><h2>${text('journey.senderStages')}</h2><p>${text('journey.ratios')}</p><div class="admin-metric-grid">
      ${metric(text('journey.visitToEdit'), kind === 'all' ? rate(data.visitToEdit) : text('journey.visitToEditOverallOnly'))}
      ${stages.map(key => metric(text('journey.'+key),rate(data[key]))).join('')}
      ${metric(text('journey.time'), elapsed.count ? text('journey.duration',{seconds:count.format(elapsed.medianMs/1000),count:elapsed.count}) : text('admin.payments.noData'))}
      ${actions.map(key => metric(text('journey.'+key),rate(data.giftActions[key]))).join('')}
    </div></section>
    <section class="finance-panel admin-data-panel"><h2>${text('journey.recipientStages')}</h2><div class="admin-metric-grid">
      ${recipientStages.map(key => metric(text('journey.'+key),rate(data[key]))).join('')}
    </div></section><section class="finance-panel admin-data-panel"><h2>${text('journey.payments')}</h2><div class="admin-metric-grid">
      ${metric(text('finance.group.live'),count.format(data.verifiedSettlements.production))}
      ${metric(text('finance.group.sandbox'),count.format(data.verifiedSettlements.sandbox))}
    </div></section>`;
}

export function mountAdminJourney(main, {api}) {
  const life = new AbortController();
  let request, report;
  main.innerHTML = `<section class="section role-workspace role-workspace--admin admin-module-ui admin-journey"><div class="container">
    <h1>${text('journey.title')}</h1>
    <p>${text('journey.source')}</p><div class="admin-filter-bar">
      <label class="field"><span>${text('journey.period')}</span>${selectMarkup({ 'data-journey-days': true }, `
        ${[1,7,30].map(days=>`<option value="${days}"${days===30?' selected':''}>${text(days === 1 ? 'journey.lastDay' : 'journey.days',{count:days})}</option>`).join('')}
        <option value="day">${text('journey.oneDay')}</option>
      `)}</label>
      <label class="field" data-journey-day-field hidden><span>${text('journey.dayLabel')}</span>
        <input type="date" data-journey-day required></label>
      <label class="field"><span>${text('catalog.cardType.label')}</span>${selectMarkup({ 'data-journey-kind': true }, `
        ${kinds.map(kind=>`<option value="${kind}">${text('catalog.cardType.'+kind)}</option>`).join('')}
      `)}</label>
    </div><div data-journey-result aria-live="polite"></div>
    <div class="admin-module__toolbar"><a href="/admin" data-link>${text('shell.pages.admin')}</a></div>
  </div></section>`;
  const days = main.querySelector('[data-journey-days]'), kind = main.querySelector('[data-journey-kind]');
  const day = main.querySelector('[data-journey-day]'), dayField = main.querySelector('[data-journey-day-field]');
  // Xem một ngày: chọn được hôm nay và các ngày còn dữ liệu (30 ngày, giờ Việt Nam).
  const dayBounds = () => {
    day.min = vnDate(Date.now() - RETENTION_MS + 60_000);
    day.max = vnDate(Date.now());
    if (!day.value || day.value < day.min || day.value > day.max) day.value = day.max;
  };
  const result = main.querySelector('[data-journey-result]');
  const render = () => { if (report) result.innerHTML = journeySummary(report,kind.value); };
  async function load() {
    request?.abort();
    const active = request = new AbortController();
    report = null;
    result.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    result.setAttribute('aria-busy','true');
    try {
      const single = days.value === 'day';
      dayField.hidden = !single;
      if (single) dayBounds();
      const query = single ? 'day=' + encodeURIComponent(day.value) : 'days=' + days.value;
      const value = await api.get('/designs/admin/journey?' + query, { signal: active.signal });
      if (active.signal.aborted) return;
      report = value;
      render();
    } catch (error) {
      if (active.signal.aborted) return;
      result.innerHTML = `<p role="alert">${escapeHtml(error.message)}</p><button class="btn btn--outline" type="button">${text('common.actions.retry')}</button>`;
      result.querySelector('button').addEventListener('click',load,{once:true,signal:life.signal});
    } finally {
      if (!active.signal.aborted) result.removeAttribute('aria-busy');
    }
  }
  days.addEventListener('change',load,{signal:life.signal});
  // Ô ngày trống hoặc ngoài khoảng (gõ tay) thì chờ người xem sửa, không gửi yêu cầu sai.
  day.addEventListener('change', () => { if (day.value && day.checkValidity()) load(); }, { signal: life.signal });
  kind.addEventListener('change',render,{signal:life.signal});
  const removeLocaleListener = onLocaleChange(render);
  return { ready: load(), dispose() { life.abort(); request?.abort(); removeLocaleListener(); } };
}
