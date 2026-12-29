import { attr, t, text } from '../../core/i18n.js';
import { escapeHtml as e } from '../../core/api.js';
import { icon } from '../../ui/icons.js';
import { catalogPricingVisible } from '../admin-pricing.js';

const primaryRoutes = [
  { href: '/admin', labelKey: 'admin.workspace.overview', iconName: 'bar-chart' },
  { href: '/admin/support', labelKey: 'admin.workspace.support', iconName: 'message-circle' },
  { href: '/admin/journey', labelKey: 'journey.title', iconName: 'trending-up' },
];

// Nhóm theo việc Admin hay làm: kinh doanh, người dùng, nội dung, hệ thống.
const groups = [
  ['admin.workspace.business', ['card-plan', 'vouchers', 'plan-orders']],
  ['admin.workspace.people', ['accounts', 'support', 'privacy', 'reports']],
  ['admin.workspace.studio', ['gifts', 'studio-catalog', 'studio-resources', 'featured', 'community']],
  ['admin.workspace.activity', ['journey', 'operations', 'audit']],
];

// Huy hiệu số việc chờ: lấy từ hàng đợi hỗ trợ của Tổng quan và đơn gói cần xem.
const badges = { support: 'support', privacy: 'privacy', reports: 'reports', 'plan-orders': 'planOrders' };

// Thanh bên thu gọn (chỉ còn biểu tượng) trên màn hình rộng; nhớ lựa chọn trên máy này.
const collapseKey = 'momevia-admin-nav-collapsed';
function navCollapsed() {
  try { return globalThis.localStorage?.getItem(collapseKey) === '1'; } catch { return false; }
}
function rememberCollapsed(collapsed) {
  try { globalThis.localStorage?.setItem(collapseKey, collapsed ? '1' : '0'); } catch { /* Không lưu được thì chỉ áp dụng lần này. */ }
}
function setCollapsed(root, button, collapsed) {
  root.toggleAttribute('data-nav-collapsed', collapsed);
  button.setAttribute('aria-expanded', String(!collapsed));
  const label = t(collapsed ? 'admin.workspace.expandNav' : 'admin.workspace.collapseNav');
  button.setAttribute('aria-label', label);
  button.title = label;
}

function adminRoutes(enabled) {
  const routes = new Map(primaryRoutes.map(route => [route.href, route]));
  for (const route of enabled) {
    if (/^\/admin(?:\/[a-z0-9-]+)+$/.test(route.href) && !routes.has(route.href)) routes.set(route.href, route);
  }
  return routes;
}

function destinationLink({ href, labelKey, iconName, document }, current) {
  const id = href.split('/')[2];
  const badge = badges[id] ? `<span class="admin-nav-badge" data-admin-badge="${badges[id]}" hidden></span>` : '';
  // data-label: bản sao in đậm ẩn giữ sẵn bề rộng, để mục đang chọn (in đậm) không đẩy chữ xuống dòng.
  // title: khi thanh bên thu gọn chỉ còn biểu tượng, rê chuột vẫn thấy tên mục.
  return `<li><a class="admin-workspace__link" href="${href}"${document ? '' : ' data-link'} ${attr('title', labelKey)}${href === current ? ' aria-current="page"' : ''}>
    ${icon(iconName, 18)} <span class="admin-workspace__label" ${attr('data-label', labelKey)}>${text(labelKey)}</span>${badge}</a></li>`;
}

export function adminWorkspace(path, content, { enabled = [] } = {}) {
  const routes = adminRoutes(enabled);
  const pathname = path.replace(/\/+$/, '');
  const current = [...routes.keys()].filter(href => href === pathname ||
    (href !== '/admin' && pathname.startsWith(`${href}/`))).sort((a, b) => b.length - a.length)[0];
  const link = route => destinationLink(route, current);
  const sections = groups.map(([label, ids]) => {
    const links = ids.map(id => routes.get('/admin/' + id)).filter(Boolean);
    return links.length ? `<div class="admin-nav-group"><p>${text(label)}</p>
      <ul class="admin-workspace__links">${links.map(link).join('')}</ul></div>` : '';
  });
  const collapsed = navCollapsed();
  return `<div class="admin-workspace"${collapsed ? ' data-nav-collapsed' : ''}>
    <nav class="admin-workspace__nav" ${attr('aria-label', 'admin.workspace.navigation')}>
      <div class="admin-nav-head">
        <span class="admin-nav-head__mark">${icon('crown', 18)}</span>
        <span class="admin-nav-head__title">${text('admin.workspace.brand')}</span>
        <button class="admin-nav-collapse" type="button" data-admin-collapse aria-controls="admin-destinations"
          aria-expanded="${!collapsed}" ${attr('aria-label', collapsed ? 'admin.workspace.expandNav' : 'admin.workspace.collapseNav')}
          ${attr('title', collapsed ? 'admin.workspace.expandNav' : 'admin.workspace.collapseNav')}>${icon('sidebar', 18)}</button>
      </div>
      <button class="admin-nav-search" type="button" data-admin-palette ${attr('title', 'admin.palette.open')}>
        ${icon('search', 16)} <span>${text('admin.palette.open')}</span><kbd>Ctrl K</kbd></button>
      <button class="admin-nav-toggle" type="button" aria-expanded="false" aria-controls="admin-destinations">
        ${icon('layers', 18)} ${text('admin.workspace.navigation')} ${icon('chevron-down', 16)}</button>
      <div id="admin-destinations"><ul class="admin-workspace__links">${link(routes.get('/admin'))}</ul>${sections.join('')}</div>
    </nav>
    <div class="admin-workspace__content">${content}</div>
  </div>`;
}

// Vị trí cuộn của thanh điều hướng khi trở về từ bên ngoài quản trị.
let navScroll = 0;

// Giữ vị trí cuộn cũ; nếu mục đang chọn bị khuất thì cuộn để nó nằm giữa thanh điều hướng.
function restoreNavScroll(nav) {
  nav.scrollTop = navScroll;
  const current = nav.querySelector('.admin-workspace__link[aria-current="page"]');
  if (!current || nav.scrollHeight <= nav.clientHeight) return;
  const box = nav.getBoundingClientRect();
  const item = current.getBoundingClientRect();
  if (item.top < box.top + 8 || item.bottom > box.bottom - 8)
    nav.scrollTop += item.top - box.top - (box.height - item.height) / 2;
  navScroll = nav.scrollTop;
}

export function selectAdminDestination(root, path) {
  const nav = root.querySelector('.admin-workspace__nav');
  for (const link of nav.querySelectorAll('.admin-workspace__link')) {
    if (link.getAttribute('href') === path) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const toggle = nav.querySelector('.admin-nav-toggle');
  if (toggle.getAttribute('aria-expanded') === 'true' && toggle.getClientRects().length && nav.contains(document.activeElement))
    toggle.focus({ preventScroll: true });
  toggle.setAttribute('aria-expanded', 'false');
  restoreNavScroll(nav);
}

/** Gắn hành vi cho khung quản trị: thu gọn trên điện thoại, huy hiệu việc chờ và bảng lệnh Ctrl+K. */
export function mountAdminChrome(root, { api, navigate, enabled = [], signal }) {
  const nav = root.querySelector('.admin-workspace__nav');
  restoreNavScroll(nav);
  nav.addEventListener('scroll', () => { navScroll = nav.scrollTop; }, { passive: true, signal });
  const toggle = nav.querySelector('.admin-nav-toggle');
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true')), { signal });
  const collapse = nav.querySelector('[data-admin-collapse]');
  collapse.addEventListener('click', () => {
    const collapsed = !root.hasAttribute('data-nav-collapsed');
    setCollapsed(root, collapse, collapsed);
    rememberCollapsed(collapsed);
  }, { signal });
  nav.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    event.preventDefault();
    toggle.setAttribute('aria-expanded', 'false');
    if (toggle.getClientRects().length) toggle.focus();
  }, { signal });
  const routes = [...adminRoutes(enabled).values()];
  // A slow or unavailable bot must not delay the rest of the Admin workspace.
  const studio = nav.querySelector('a[href="/admin/studio-catalog"]')?.closest('ul');
  let marketingReady;
  if (studio) {
    marketingReady = api.get('/auth/admin/marketing/status', { signal }).then(result => {
      if (signal?.aborted || !studio.isConnected || result.enabled !== true) return;
      const route = { href: '/admin/marketing', labelKey: 'admin.workspace.marketing', iconName: 'message-circle', document: true };
      studio.insertAdjacentHTML('beforeend', destinationLink(route));
      routes.push(route);
    }).catch(() => {});
  }
  const openPalette = () => openAdminPalette(routes, navigate, marketingReady);
  nav.querySelector('[data-admin-palette]').addEventListener('click', openPalette, { signal });
  globalThis.document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || event.altKey) return;
    if (!root.isConnected) return;
    event.preventDefault();
    openPalette();
  }, { signal });
  void refreshAdminBadges(root, api, signal);
}

export async function refreshAdminBadges(root, api, signal) {
  const [overview, orders] = await Promise.allSettled([
    api.get('/auth/admin/overview', { signal }),
    api.get('/designs/admin/card-plan/orders?status=review', { signal }),
  ]);
  if (signal?.aborted) return;
  const counts = { ...overview.value?.queues, planOrders: orders.value?.pagination?.total ?? 0 };
  for (const badge of root.querySelectorAll('[data-admin-badge]')) {
    const count = counts[badge.dataset.adminBadge];
    badge.hidden = !(Number.isSafeInteger(count) && count > 0);
    badge.textContent = count > 99 ? '99+' : String(count ?? '');
    badge.title = t('admin.nav.pending', { count: count ?? 0 });
  }
}

// Bảng lệnh: gõ để tìm trang quản trị, mũi tên chọn, Enter mở. Tìm không phân biệt dấu.
const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

function openAdminPalette(routes, navigate, marketingReady) {
  if (globalThis.document.querySelector('.admin-palette')) return;
  const dialog = globalThis.document.createElement('dialog');
  dialog.className = 'admin-palette';
  dialog.setAttribute('aria-label', t('admin.palette.title'));
  dialog.innerHTML = `<div class="admin-palette__field">${icon('search', 18)}
      <input type="search" role="combobox" aria-expanded="true" aria-controls="admin-palette-list" aria-autocomplete="list"
        ${attr('placeholder', 'admin.palette.placeholder')} ${attr('aria-label', 'admin.palette.placeholder')}>
      <kbd>Esc</kbd></div>
    <ul class="admin-palette__list" id="admin-palette-list" role="listbox"></ul>
    <p class="admin-palette__hint">${text('admin.palette.hint')}</p>`;
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('ul');
  let matches = [];
  let active = 0;
  const render = () => {
    const entries = routes.map(route => ({ ...route, label: t(route.labelKey) }));
    const query = fold(input.value.trim());
    matches = entries.filter(entry => !query || fold(entry.label).includes(query) || entry.href.includes(query) ||
      (entry.href === '/admin/card-plan' && 'flash sale flashsale khuyen mai giam gia promotion discount'.includes(query)) ||
      (entry.href === '/admin/vouchers' && 'voucher coupon ma khuyen mai giam gia promotion discount code'.includes(query)));
    active = Math.min(active, Math.max(0, matches.length - 1));
    list.innerHTML = matches.length ? matches.map((entry, index) => `<li role="option" id="admin-palette-${index}" data-href="${e(entry.href)}"
      aria-selected="${index === active}">${icon(entry.iconName, 18)}<span>${e(entry.label)}</span><small>${e(entry.href)}</small></li>`).join('')
      : `<li class="admin-palette__empty" role="presentation">${text('admin.palette.empty')}</li>`;
    input.setAttribute('aria-activedescendant', matches.length ? `admin-palette-${active}` : '');
  };
  const go = href => {
    dialog.close();
    const route = routes.find(entry => entry.href === href);
    if (route?.document) globalThis.location.assign(route.href);
    else if (route) void navigate(route.href);
  };
  input.addEventListener('input', () => { active = 0; render(); });
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % Math.max(1, matches.length);
      render();
      list.children[active]?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(matches[active]?.href);
    }
  });
  list.addEventListener('click', event => go(event.target.closest('[data-href]')?.dataset.href));
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  globalThis.document.body.append(dialog);
  render();
  dialog.showModal();
  void marketingReady?.then(() => { if (dialog.open) render(); });
  input.focus();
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

export function catalogSummary(catalog) {
  if (!catalog) return `<p role="status">${text(catalog === null ? 'admin.workspace.metricUnavailable' : 'admin.workspace.metricLoading')}</p>`;
  const columns = [
    ['total', 'admin.workspace.totalItems', ''], ['draft', 'admin.studioCatalog.status.draft', '&amp;status=draft'],
    ['published', 'admin.studioCatalog.status.published', '&amp;status=published'], ['hidden', 'admin.studioCatalog.status.hidden', '&amp;status=hidden'],
    ...(catalogPricingVisible ? [['unset', 'admin.studioCatalog.priceUnset', '&amp;pricing=unset']] : []),
  ];
  return `<div class="admin-overview-catalog"><table><thead><tr><th scope="col">${text('admin.studioCatalog.kind')}</th>
    ${columns.map(([, key]) => `<th scope="col">${text(key)}</th>`).join('')}</tr></thead>
    <tbody>${['set','sticker','resource','topic'].map(kind => `<tr><th scope="row">${text('admin.studioCatalog.kind.' + kind)}</th>
      ${columns.map(([key, title, query]) => `<td>${catalog[kind][key] == null ? '–' :
        `<a href="/admin/studio-catalog?kind=${kind}${query}" data-link><span class="visually-hidden">${text('admin.studioCatalog.kind.' + kind)} · ${text(title)} </span>${catalog[kind][key]}</a>`}</td>`).join('')}
    </tr>`).join('')}</tbody></table></div>`;
}

// Giữ cho mã cũ gọi trực tiếp: tổng quan tối giản khi bảng điều khiển chưa tải.
export function adminOverview({ accounts, support } = {}) {
  return `<section class="admin-overview">
    <h1>${text('admin.workspace.overview')}</h1>
    <dl class="admin-overview__metrics" aria-live="polite">
      ${overviewMetric('admin.workspace.accountsTotal', accounts)}
      ${overviewMetric('admin.workspace.supportTotal', support)}
    </dl>
  </section>`;
}

export { overviewMetric };
