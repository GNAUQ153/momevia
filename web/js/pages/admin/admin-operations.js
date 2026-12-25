import { currentLocale, message, onLocaleChange, setText, text } from '../../core/i18n.js';
import { escapeHtml } from '../../shared/locale.js';
import { selectMarkup } from '../../ui/select.js';

const components = {
  identity: 'admin.operations.identity', support: 'admin.operations.support', designs: 'admin.operations.designs',
  gifts: 'admin.operations.gifts',
};
const stores = { json: 'admin.operations.json', mysql: 'admin.operations.mysql', disabled: 'admin.operations.disabled' };
const states = {
  ready: 'admin.operations.ready', unconfigured: 'admin.operations.unconfigured', error: 'admin.operations.error',
  disabled: 'admin.operations.disabled', warming: 'admin.operations.warming',
};
const httpGroups = { ...components, payments: 'admin.operations.payments', static: 'admin.operations.static', other: 'admin.operations.other' };
const dbGroups = { query: 'admin.operations.dbQuery', transaction: 'admin.operations.dbTransaction' };
const stat = (key, value) => `<div class="finance-metric"><span>${text(key)}</span><strong>${value}</strong></div>`;
const status = value => text(states[value] || 'common.values.noData');
const time = value => value ? text('common.values.date', { date: {
  format: 'date', value, options: { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' },
} }) : text('common.values.noData');

function breakdown(label, headings, rows, open) {
  return `<details class="admin-ops-breakdown"${open ? ' open' : ''}>
    <summary>${text(label)}</summary>
    <table class="admin-ops-breakdown__table">
      <caption class="sr-only">${text(label)}</caption>
      <thead><tr>${headings.map(key => `<th scope="col">${text(key)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(([key, ...data]) => `<tr><th scope="row">${text(key)}</th>
        ${data.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
  </details>`;
}

function performance(monitor, number) {
  if (monitor.status !== 'ready' || !monitor.sample) return `<p role="status">${status(monitor.status)}</p>`;
  const sample = monitor.sample;
  const requests = Object.values(sample.http.groups);
  const operations = Object.values(sample.mysql.operations);
  const sum = (items, field) => items.reduce((total, item) => total + field(item), 0);
  const httpErrors = sum(requests, item => item.status['5xx']);
  const dbErrors = sum(operations, item => item.errors);
  const p95 = row => row.p95UpperMs == null ? text('common.values.noData') : number.format(row.p95UpperMs);
  return `<div class="admin-metric-grid">${stat('admin.operations.sampledAtUtc', time(monitor.observedAt))}
    ${stat('admin.operations.window', number.format(Math.round(sample.windowMs / 1000)))}
    ${stat('admin.operations.requests', number.format(sum(requests, item => item.count)))}
    ${stat('admin.operations.httpErrors', number.format(httpErrors))}
    ${stat('admin.operations.dbOperations', number.format(sum(operations, item => item.count)))}
    ${stat('admin.operations.dbErrors', number.format(dbErrors))}
    ${stat('admin.operations.memory', number.format(sample.process.rssBytes / 1024 ** 2))}</div>
    ${breakdown('admin.operations.httpBreakdown', ['admin.operations.group', 'admin.operations.completed', 'admin.operations.serverErrors',
      'admin.operations.aborted', 'admin.operations.p95'], Object.entries(sample.http.groups).map(([group, row]) => [
      httpGroups[group] || httpGroups.other, number.format(row.count), number.format(row.status['5xx']), number.format(row.aborted), p95(row),
    ]), httpErrors > 0)}
    ${breakdown('admin.operations.dbBreakdown', ['admin.operations.group', 'admin.operations.completed', 'admin.operations.serverErrors',
      'admin.operations.p95'], Object.entries(sample.mysql.operations).map(([group, row]) => [
      dbGroups[group] || httpGroups.other, number.format(row.count), number.format(row.errors), p95(row),
    ]), dbErrors > 0)}`;
}

function operationsView({ backend, mysql, storage, monitor, journey }) {
  const number = new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 });
  const journeyState = !journey.storageConfigured ? status('unconfigured')
    : journey.collectionEnabled ? text('admin.operations.collectionEnabled') : status('disabled');
  return `<section class="finance-panel admin-data-panel">
    <h2>${text('admin.operations.services')}</h2><div class="admin-metric-grid">
    ${stat('admin.operations.backend', status(backend.status))}
    ${stat('admin.operations.uptime', number.format(backend.uptimeSeconds))}
    ${stat('admin.operations.mysql', status(mysql.status))}
    ${stat('journey.title', journeyState)}</div>
  </section>
  <section class="finance-panel admin-data-panel">
    <h2>${text('admin.operations.storage')}</h2><div class="admin-metric-grid">
    ${Object.entries(components).map(([component, key]) => stat(key, text(stores[storage[component]] || 'common.values.noData'))).join('')}</div>
  </section>
  <section class="finance-panel admin-data-panel">
    <h2>${text('admin.operations.monitor')}</h2>
    ${performance(monitor, number)}
  </section>`;
}

// Báo cáo Telegram: trạng thái cấu hình, xem trước nội dung sẽ gửi và nút gửi thử vào nhóm.
const telegramStates = {
  ready: 'admin.opsReport.telegramReady', unconfigured: 'admin.opsReport.telegramUnconfigured', invalid: 'admin.opsReport.telegramInvalid',
};
const storeStates = { mysql: 'admin.opsReport.storeMysql', memory: 'admin.opsReport.storeMemory', missing: 'admin.opsReport.storeMissing' };
const deliveryStates = { sent: 'admin.opsReport.sent', sending: 'admin.opsReport.sending' };
const kinds = { daily: 'admin.opsReport.daily', weekly: 'admin.opsReport.weekly' };
const aiStates = { ready: 'admin.opsReport.aiReady', disabled: 'admin.opsReport.aiDisabled', unconfigured: 'admin.opsReport.aiUnconfigured' };
// Lý do bỏ nhận xét AI gần nhất; mã khác hiện nguyên văn.
const aiIssues = {
  'unknown-number': 'admin.opsReport.aiIssueNumber', 'too-long': 'admin.opsReport.aiIssueLong', markup: 'admin.opsReport.aiIssueLong',
  empty: 'admin.opsReport.aiIssueEmpty', 'api-401': 'admin.opsReport.aiIssueKey', 'api-403': 'admin.opsReport.aiIssueKey',
  'api-429': 'admin.opsReport.aiIssueQuota', 'api-connection': 'admin.opsReport.aiIssueNetwork',
};
const hour = value => String(value).padStart(2, '0') + ':00';

function reportView(state, kind) {
  const deliveries = state.deliveries.map(row => {
    const [type, date] = row.key.split(':');
    return [kinds[type] || 'common.values.noData', escapeHtml(date ?? ''), text(deliveryStates[row.status] || 'common.values.noData'),
      time(row.sentAt || row.claimedAt)];
  });
  return `<h2>${text('admin.opsReport.title')}</h2>
    <p>${text('admin.opsReport.intro')}</p>
    <div class="admin-metric-grid">
    ${stat('admin.opsReport.telegram', text(telegramStates[state.telegram] || 'common.values.noData'))}
    ${stat('admin.opsReport.store', text(storeStates[state.store] || 'common.values.noData'))}
    ${stat('admin.opsReport.schedule', text('admin.opsReport.scheduleValue', { from: hour(state.schedule.fromHour), until: hour(state.schedule.untilHour) }))}
    ${stat('admin.opsReport.ai', text(aiStates[state.ai?.status] || 'common.values.noData'))}</div>
    ${state.ai?.lastIssue ? `<p class="admin-ops-report__note">${text('admin.opsReport.aiIssue')} ${time(state.ai.lastIssue.at)}:
      ${aiIssues[state.ai.lastIssue.reason] ? text(aiIssues[state.ai.lastIssue.reason]) : escapeHtml(state.ai.lastIssue.reason)}</p>` : ''}
    ${state.lastError ? `<p class="admin-ops-report__error" role="alert">${text('admin.opsReport.lastError')}
      ${time(state.lastError.at)}: ${escapeHtml(state.lastError.message)}</p>` : ''}
    <div class="admin-ops-report__toolbar">
      <label class="field"><span>${text('admin.opsReport.kind')}</span>${selectMarkup({ 'data-ops-kind': true }, Object.entries(kinds).map(([value, key]) =>
          `<option value="${value}"${value === kind ? ' selected' : ''}>${text(key)}</option>`).join(''))}</label>
      <button class="btn btn--outline" type="button" data-ops-test${state.telegram === 'ready' ? '' : ' disabled'}>${text('admin.opsReport.sendTest')}</button>
    </div>
    <p data-ops-status role="status"></p>
    <h3>${text('admin.opsReport.preview')}</h3>
    ${state.ai?.status === 'ready' ? `<p class="admin-ops-report__note">${text('admin.opsReport.aiPreviewNote')}</p>` : ''}
    <pre class="admin-ops-report__preview">${state.preview ? escapeHtml(state.preview) : text('admin.opsReport.previewUnavailable')}</pre>
    ${deliveries.length ? breakdown('admin.opsReport.history', ['admin.opsReport.kind', 'admin.opsReport.period', 'admin.opsReport.status',
      'admin.opsReport.time'], deliveries, false) : ''}`;
}

function mountOpsReport(host, { api, signal }) {
  let kind = 'daily';
  let latest;
  const render = () => { if (latest && !signal.aborted) host.innerHTML = reportView(latest, kind); };
  async function load() {
    host.innerHTML = `<h2>${text('admin.opsReport.title')}</h2><p role="status">${text('system.loading')}</p>`;
    try {
      latest = await api.get('/auth/admin/ops-report?kind=' + kind, { signal });
      render();
    } catch {
      if (!signal.aborted) host.innerHTML = `<h2>${text('admin.opsReport.title')}</h2><p role="alert">${text('admin.opsReport.unavailable')}</p>`;
    }
  }
  host.addEventListener('change', event => {
    if (!event.target.matches('[data-ops-kind]')) return;
    kind = event.target.value === 'weekly' ? 'weekly' : 'daily';
    void load();
  }, { signal });
  host.addEventListener('click', async event => {
    const button = event.target.closest('[data-ops-test]');
    if (!button) return;
    const status = host.querySelector('[data-ops-status]');
    button.disabled = true;
    setText(status, message('admin.opsReport.sending'));
    try {
      const result = await api.post('/auth/admin/ops-report/test', { kind }, { signal });
      if (signal.aborted) return;
      setText(status, message(latest?.ai?.status !== 'ready' ? 'admin.opsReport.testSent'
        : result?.comment ? 'admin.opsReport.testSentComment' : 'admin.opsReport.testSentNoComment'));
      // Tải lại để hiện lý do khi nhận xét AI bị bỏ; giữ dòng trạng thái gửi thử.
      if (latest?.ai?.status === 'ready' && !result?.comment) {
        const kept = status.textContent;
        await load();
        const next = host.querySelector('[data-ops-status]');
        if (next) next.textContent = kept;
      }
    } catch {
      if (!signal.aborted) setText(status, message('admin.opsReport.testFailed'));
    } finally {
      if (!signal.aborted) button.disabled = false;
    }
  }, { signal });
  return { load, render };
}

export function mountAdminOperations(host, { api }) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  host.innerHTML = `<section class="admin-module admin-module-ui"><div class="admin-module-heading"><h1>${text('admin.operations.title')}</h1>
    <div class="admin-module__toolbar">
      <button class="btn btn--outline" type="button" data-operations-refresh>${text('admin.payments.refresh')}</button>
      <a href="/admin/journey" data-link>${text('journey.title')}</a>
    </div></div>
    <div data-operations-results aria-live="polite"></div>
    <section class="finance-panel admin-data-panel admin-ops-report" data-ops-report></section>
  </section>`;
  const refresh = host.querySelector('[data-operations-refresh]');
  const results = host.querySelector('[data-operations-results]');
  let latest;
  const report = mountOpsReport(host.querySelector('[data-ops-report]'), { api, signal });
  const render = () => { if (latest && !signal.aborted) results.innerHTML = operationsView(latest); };
  const removeLocaleListener = onLocaleChange(() => { render(); report.render(); });
  async function load() {
    refresh.disabled = true;
    latest = null;
    results.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    try {
      latest = await api.get('/auth/admin/operations', { signal });
      render();
    } catch {
      if (!signal.aborted) results.innerHTML = `<p role="alert">${text('admin.operations.unavailable')}</p>`;
    } finally {
      if (!signal.aborted) refresh.disabled = false;
    }
  }
  refresh.addEventListener('click', () => { void load(); void report.load(); }, { signal });
  return { ready: Promise.all([load(), report.load()]), dispose() { lifetime.abort(); removeLocaleListener(); } };
}
