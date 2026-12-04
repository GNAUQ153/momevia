import { attr, text } from '../core/i18n.js';
import { icon } from '../ui/icons.js';

const primaryRoutes = [
  { href: '/admin', labelKey: 'admin.workspace.overview', iconName: 'layers' },
  { href: '/admin/support', labelKey: 'admin.workspace.support', iconName: 'message-circle' },
  { href: '/admin/payments', labelKey: 'shell.pages.adminPayments', iconName: 'credit-card' },
  { href: '/admin/journey', labelKey: 'journey.title', iconName: 'gift' },
];

const groups = [
  ['admin.workspace.people', ['accounts', 'support', 'privacy', 'reports']],
  ['admin.workspace.studio', ['studio-catalog', 'studio-resources', 'featured']],
  ['admin.workspace.activity', ['orders', 'payments', 'journey', 'operations', 'audit']],
];

export function adminWorkspace(path, content, { enabled = [] } = {}) {
  const routes = new Map(primaryRoutes.map(route => [route.href, route]));
  for (const route of enabled) {
    if (/^\/admin(?:\/[a-z0-9-]+)+$/.test(route.href) && !routes.has(route.href)) routes.set(route.href, route);
  }
  const pathname = path.replace(/\/+$/, '');
  const current = [...routes.keys()].filter(href => href === pathname ||
    (href !== '/admin' && pathname.startsWith(`${href}/`))).sort((a, b) => b.length - a.length)[0];
  const link = ({ href, labelKey, iconName }) => `<li><a class="admin-workspace__link" href="${href}" data-link${href === current ? ' aria-current="page"' : ''}>
    ${icon(iconName, 18)} <span>${text(labelKey)}</span></a></li>`;
  const sections = groups.map(([label, ids]) => {
    const links = ids.map(id => routes.get('/admin/' + id)).filter(Boolean);
    return links.length ? `<div class="admin-nav-group"><p>${text(label)}</p>
      <ul class="admin-workspace__links">${links.map(link).join('')}</ul></div>` : '';
  });
  return `<div class="admin-workspace">
    <nav class="admin-workspace__nav" ${attr('aria-label', 'admin.workspace.navigation')}>
      <button class="admin-nav-toggle" type="button" aria-expanded="false" aria-controls="admin-destinations">
        ${icon('layers', 18)} ${text('admin.workspace.navigation')} ${icon('chevron-down', 16)}</button>
      <div id="admin-destinations"><ul class="admin-workspace__links">${link(routes.get('/admin'))}</ul>${sections.join('')}</div>
    </nav>
    <div class="admin-workspace__content">${content}</div>
  </div>`;
}

function overviewMetric(label, count) {
  const value = Number.isSafeInteger(count) && count >= 0
    ? text('admin.workspace.metricCount', { count: { format: 'number', value: count } })
    : text(count === undefined ? 'admin.workspace.metricLoading' : 'admin.workspace.metricUnavailable');
  return `<div class="admin-overview__metric">
    <dt>${text(label)}</dt>
    <dd class="admin-overview__metric-value">${value}</dd>
  </div>`;
}

function catalogSummary(catalog) {
  if (!catalog) return `<p role="status">${text(catalog === null ? 'admin.workspace.metricUnavailable' : 'admin.workspace.metricLoading')}</p>`;
  const columns = [
    ['total', 'admin.workspace.totalItems', ''], ['draft', 'admin.studioCatalog.status.draft', '&amp;status=draft'],
    ['published', 'admin.studioCatalog.status.published', '&amp;status=published'], ['hidden', 'admin.studioCatalog.status.hidden', '&amp;status=hidden'],
    ['unset', 'admin.studioCatalog.priceUnset', '&amp;pricing=unset'],
  ];
  return `<div class="admin-overview-catalog"><table><thead><tr><th scope="col">${text('admin.studioCatalog.kind')}</th>
    ${columns.map(([, key]) => `<th scope="col">${text(key)}</th>`).join('')}</tr></thead>
    <tbody>${['set','sticker','resource','topic'].map(kind => `<tr><th scope="row">${text('admin.studioCatalog.kind.' + kind)}</th>
      ${columns.map(([key, title, query]) => `<td>${catalog[kind][key] == null ? '–' :
        `<a href="/admin/studio-catalog?kind=${kind}${query}" data-link><span class="visually-hidden">${text('admin.studioCatalog.kind.' + kind)} · ${text(title)} </span>${catalog[kind][key]}</a>`}</td>`).join('')}
    </tr>`).join('')}</tbody></table></div>`;
}

export function adminOverview({ accounts, support, queues, catalog } = {}) {
  return `<section class="admin-overview">
    <h1>${text('admin.workspace.overview')}</h1>
    <dl class="admin-overview__metrics" aria-live="polite">
      ${overviewMetric('admin.workspace.accountsTotal', accounts)}
      ${overviewMetric('admin.workspace.supportTotal', support)}
    </dl>
    <section><h2>${text('admin.workspace.studio')}</h2>${catalogSummary(catalog)}</section>
    <section class="admin-queue-summary"><h2>${text('admin.workspace.newRequests')}</h2>
      <ul>${[['support','admin.workflow.support'], ['privacy','admin.workflow.privacy'], ['reports','admin.workflow.reports']].map(([id,key]) => {
        const count = queues?.[id];
        return `<li><a href="/admin/${id}?status=new" data-link><span>${text(key)}</span><strong>${Number.isSafeInteger(count)
          ? text('admin.workspace.metricCount', { count: { format: 'number', value: count } })
          : text(queues === undefined ? 'admin.workspace.metricLoading' : 'admin.workspace.metricUnavailable')}</strong>${icon('chevron', 16)}</a></li>`;
      }).join('')}</ul>
    </section>
  </section>`;
}
