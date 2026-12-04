import { currentLocale, onLocaleChange, text } from '../core/i18n.js';

const components = {
  identity: 'admin.operations.identity', support: 'admin.operations.support', designs: 'admin.operations.designs',
  gifts: 'admin.operations.gifts', checkout: 'admin.operations.checkout',
};
const stores = { json: 'admin.operations.json', mysql: 'admin.operations.mysql', disabled: 'admin.operations.disabled' };
const states = {
  ready: 'admin.operations.ready', unconfigured: 'admin.operations.unconfigured', error: 'admin.operations.error',
  disabled: 'admin.operations.disabled', warming: 'admin.operations.warming',
};
const httpGroups = { ...components, static: 'admin.operations.static', other: 'admin.operations.other' };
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

export function mountAdminOperations(host, { api }) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  host.innerHTML = `<section class="admin-module admin-module-ui"><div class="admin-module-heading"><h1>${text('admin.operations.title')}</h1>
    <div class="admin-module__toolbar">
      <button class="btn btn--outline" type="button" data-operations-refresh>${text('admin.payments.refresh')}</button>
      <a href="/admin/journey" data-link>${text('journey.title')}</a>
      <a href="/admin/orders" data-link>${text('admin.orders.title')}</a>
    </div></div>
    <div data-operations-results aria-live="polite"></div>
  </section>`;
  const refresh = host.querySelector('[data-operations-refresh]');
  const results = host.querySelector('[data-operations-results]');
  let latest;
  const render = () => { if (latest && !signal.aborted) results.innerHTML = operationsView(latest); };
  const removeLocaleListener = onLocaleChange(render);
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
  refresh.addEventListener('click', load, { signal });
  return { ready: load(), dispose() { lifetime.abort(); removeLocaleListener(); } };
}
