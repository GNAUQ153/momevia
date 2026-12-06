import { selectMarkup } from '../ui/select.js';
import { escapeHtml } from '../core/api.js';
import { currentLocale, onLocaleChange, text } from '../core/i18n.js';

const stages = ['trialToDraft', 'draftToEdit', 'draftToSave', 'draftToComplete', 'draftToPublished'];
const recipientStages = ['publishedToInteractiveOpen', 'interactiveSessionToResponse', 'reply_sent', 'rsvp_sent'];
const actions = ['link_copied', 'share_opened', 'share_completed', 'image_downloaded'];
const kinds = ['all', 'invitation', 'greeting', 'unspecified'];
const metric = (label, value) => `<div class="finance-metric"><span>${label}</span><strong>${value}</strong></div>`;
const utc = (value, locale) => new Intl.DateTimeFormat(locale, {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
}).format(new Date(value));

export function journeySummary(report, kind = 'all') {
  if (!report.storageConfigured) return `<p role="status">${text('journey.unconfigured')}</p>`;
  const data = kind === 'all' ? report.overall : report.byCardType[kind];
  const locale = currentLocale();
  const count = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1});
  const rate = value => value.denominator ? `${count.format(value.numerator)} / ${count.format(value.denominator)} · ${percent.format(value.rate)}` : text('journey.noSample');
  const elapsed = data.draftToLinkTime;
  // Visit events are recorded before a card type is known.
  const activity = kind === 'all' ? ['visits', 'drafts', 'gifts', 'interactiveSessions'] : ['drafts', 'gifts', 'interactiveSessions'];
  return `<p>${text('journey.window',{from:utc(report.from,locale),to:utc(report.to,locale)})}</p>
    ${!report.collectionEnabled ? `<p role="status">${text('journey.stopped')}</p>` : ''}
    ${report.droppedSinceStart ? `<p role="status">${text('journey.incomplete',{count:report.droppedSinceStart})}</p>` : ''}
    ${report.purgeFailedSinceStart ? `<p role="status">${text('journey.purge')}</p>` : ''}
    <section class="finance-panel admin-data-panel"><h2>${text('journey.activity')}</h2><div class="admin-metric-grid">
      ${activity.map(key => metric(text('journey.activity.'+key), count.format(data[key]))).join('')}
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
      `)}</label>
      <label class="field"><span>${text('catalog.cardType.label')}</span>${selectMarkup({ 'data-journey-kind': true }, `
        ${kinds.map(kind=>`<option value="${kind}">${text('catalog.cardType.'+kind)}</option>`).join('')}
      `)}</label>
    </div><div data-journey-result aria-live="polite"></div>
    <div class="admin-module__toolbar"><a href="/admin" data-link>${text('shell.pages.admin')}</a></div>
  </div></section>`;
  const days = main.querySelector('[data-journey-days]'), kind = main.querySelector('[data-journey-kind]');
  const result = main.querySelector('[data-journey-result]');
  const render = () => { if (report) result.innerHTML = journeySummary(report,kind.value); };
  async function load() {
    request?.abort();
    const active = request = new AbortController();
    report = null;
    result.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    result.setAttribute('aria-busy','true');
    try {
      const value = await api.get('/designs/admin/journey?days='+days.value,{signal:active.signal});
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
  kind.addEventListener('change',render,{signal:life.signal});
  const removeLocaleListener = onLocaleChange(render);
  return { ready: load(), dispose() { life.abort(); request?.abort(); removeLocaleListener(); } };
}
