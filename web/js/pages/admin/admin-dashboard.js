// Bảng điều khiển quản trị: số liệu chính, doanh thu Gói thiệp và thiệp gửi theo ngày (giờ Việt Nam), việc cần xử lý
// và top mục kho (bộ thiết kế, sticker, tài nguyên, chủ đề) được dùng nhiều nhất trong thiệp đã gửi.
// Mỗi biểu đồ một chuỗi, một trục; chạm/rê vào cột để xem số, bảng dữ liệu luôn có sẵn bên dưới.
import { escapeHtml as e } from '../../core/api.js';
import { currentLocale, formatCurrency, moneyText, text, t } from '../../core/i18n.js';
import { localeTag } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { overviewMetric } from './admin-workspace.js';

const PERIODS = [7, 30, 90];
const USAGE_KINDS = ['set', 'sticker', 'resource', 'topic'];

function number(value) {
  return new Intl.NumberFormat(localeTag(currentLocale())).format(value ?? 0);
}

function shortDate(iso) {
  return new Intl.DateTimeFormat(localeTag(currentLocale()), { day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
}

function kpi(label, value, hint, iconName, tone = '') {
  return `<div class="admin-kpi${tone ? ' admin-kpi--' + tone : ''}">
    <span class="admin-kpi__icon">${icon(iconName, 18)}</span>
    <dt>${text(label)}</dt>
    <dd><strong>${value}</strong>${hint ? `<small>${hint}</small>` : ''}</dd>
  </div>`;
}

// Cột thẳng, bo 4px ở đầu dữ liệu, khe 2px giữa các cột; nhãn trục chỉ ở vài mốc để không chồng chữ.
// total: số ở tiêu đề; mặc định cộng các ngày (người đăng nhập thì truyền số người không trùng của cả khoảng).
function barChart({ id, title, rows, key, format, color, total = rows.reduce((sum, row) => sum + row[key], 0) }) {
  const max = Math.max(1, ...rows.map(row => row[key]));
  const step = Math.max(1, Math.ceil(rows.length / 6));
  return `<figure class="admin-chart" data-chart="${id}" data-color="${color}" data-bars="${rows.length}">
    <figcaption><span>${text(title)}</span><strong>${format(total)}</strong></figcaption>
    <div class="admin-chart__plot" role="img" aria-label="${e(t(title))}">
      <span class="admin-chart__grid admin-chart__grid--top" aria-hidden="true">${total ? `<small>${format(max)}</small>` : ''}</span>
      <span class="admin-chart__grid admin-chart__grid--mid" aria-hidden="true"></span>
      <div class="admin-chart__bars">
        ${rows.map((row, index) => `<button type="button" class="admin-chart__bar" data-label="${e(shortDate(row.date))}" data-value="${e(format(row[key]))}"
          data-ratio="${(row[key] / max).toFixed(4)}" aria-label="${e(shortDate(row.date))}: ${e(format(row[key]))}" tabindex="${index === rows.length - 1 ? 0 : -1}">
          <span></span></button>`).join('')}
      </div>
      <div class="admin-chart__tooltip" role="status" hidden></div>
    </div>
    <div class="admin-chart__axis" aria-hidden="true">${rows.map((row, index) =>
      `<span>${index % step === 0 || index === rows.length - 1 ? e(shortDate(row.date)) : ''}</span>`).join('')}</div>
  </figure>`;
}

// logins / creators: false khi chưa có bảng tương ứng (chưa chạy migration): cột hiện "–".
function seriesTable(rows, logins, creators) {
  const login = value => (logins ? number(value) : '–');
  const creator = value => (creators ? number(value) : '–');
  return `<details class="admin-chart-table"><summary>${text('admin.dashboard.table')}</summary>
    <div class="admin-chart-table__scroll"><table><thead><tr><th scope="col">${text('admin.dashboard.date')}</th>
      <th scope="col">${text('admin.dashboard.revenue')}</th><th scope="col">${text('admin.dashboard.testRevenue')}</th><th scope="col">${text('admin.dashboard.orders')}</th>
      <th scope="col">${text('admin.dashboard.gifts')}</th><th scope="col">${text('admin.dashboard.loginUsers')}</th>
      <th scope="col">${text('admin.dashboard.logins')}</th><th scope="col">${text('admin.dashboard.creators')}</th>
      <th scope="col">${text('admin.dashboard.senders')}</th><th scope="col">${text('admin.dashboard.accounts')}</th></tr></thead>
    <tbody>${[...rows].reverse().map(row => `<tr><th scope="row">${e(shortDate(row.date))}</th><td>${moneyText(row.revenueVnd)}</td><td>${moneyText(row.testRevenueVnd)}</td>
      <td>${number(row.orders)}</td><td>${number(row.gifts)}</td><td>${login(row.loginUsers)}</td><td>${login(row.logins)}</td>
      <td>${creator(row.creators)}</td><td>${number(row.senders)}</td><td>${number(row.accounts)}</td></tr>`).join('')}</tbody></table></div></details>`;
}

function planStatus(data) {
  const state = data.active ? 'on' : data.enabled ? 'blocked' : 'off';
  return `<a class="admin-plan-status admin-plan-status--${state}" href="/admin/card-plan" data-link>
    ${icon(state === 'on' ? 'check-circle' : state === 'blocked' ? 'shield' : 'lock', 16)}
    <span>${text('admin.dashboard.plan.' + state)}</span></a>`;
}

function attention(overview, data) {
  const items = [
    ['support', 'admin.workflow.support', overview?.queues?.support, '/admin/support?status=new', 'message-circle'],
    ['privacy', 'admin.workflow.privacy', overview?.queues?.privacy, '/admin/privacy?status=new', 'lock'],
    ['reports', 'admin.workflow.reports', overview?.queues?.reports, '/admin/reports?status=new', 'flag'],
    ['pending', 'admin.dashboard.pendingOrders', data?.totals.pendingOrders, '/admin/plan-orders?status=pending', 'clock'],
    ['review', 'admin.dashboard.reviewOrders', data?.totals.reviewOrders, '/admin/plan-orders?status=review', 'receipt'],
  ];
  return `<section class="admin-queue-summary admin-dashboard__panel"><h2>${text('admin.dashboard.attention')}</h2>
    <ul>${items.map(([id, key, count, href, iconName]) => `<li><a href="${href}" data-link data-queue="${id}">
      ${icon(iconName, 16)}<span>${text(key)}</span><strong${count > 0 ? ' class="is-due"' : ''}>${Number.isSafeInteger(count)
        ? text('admin.workspace.metricCount', { count: { format: 'number', value: count } })
        : text('admin.workspace.metricUnavailable')}</strong>${icon('chevron', 16)}</a></li>`).join('')}</ul>
  </section>`;
}

function usageName(entry) {
  return entry.name?.[currentLocale()] || entry.name?.vi || entry.name?.en || entry.id;
}

function usageTime(iso) {
  return new Intl.DateTimeFormat(localeTag(currentLocale()), { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso));
}

// Danh sách xếp hạng 1–10: thanh ngang so với mục đứng đầu, số thiệp và tỉ lệ trên tổng thiệp đã gửi ghi bằng chữ.
function usageBody(usage, kind) {
  if (usage === undefined) return `<p role="status">${text('admin.workspace.metricLoading')}</p>`;
  if (!usage) return `<p role="status">${text('admin.workspace.metricUnavailable')}</p>`;
  const rows = usage[kind] ?? [];
  const max = Math.max(1, ...rows.map(row => row.count));
  const list = rows.length ? `<ol class="admin-usage__list">${rows.map(row => {
    const name = e(usageName(row));
    const meta = row.removed ? text('admin.dashboard.usage.removed')
      : kind === 'resource' && row.resourceType ? text('admin.studioCatalog.resource.' + row.resourceType) : '';
    const share = usage.gifts ? Math.round(row.count / usage.gifts * 100) : 0;
    // Mục có thiệp nhưng làm tròn ra 0% ghi "Dưới 1%" để không hiểu nhầm là chưa ai dùng.
    const shareText = share === 0 && row.count > 0 ? text('admin.dashboard.usage.shareUnder') : text('admin.dashboard.usage.share', { percent: share });
    return `<li class="admin-usage__row">
      <span class="admin-usage__name">${row.removed ? `<span>${name}</span>`
        : `<a href="/admin/studio-catalog?kind=${kind}&amp;q=${encodeURIComponent(row.id)}" data-link>${name}</a>`}${meta ? `<small>${meta}</small>` : ''}</span>
      <span class="admin-usage__value"><strong>${text('admin.dashboard.usage.count', { count: { format: 'number', value: row.count } })}</strong>
        <small>${shareText}</small></span>
      <span class="admin-usage__bar" data-ratio="${(row.count / max).toFixed(4)}" aria-hidden="true"><span></span></span>
    </li>`;
  }).join('')}</ol>` : `<p class="admin-usage__empty">${text('admin.dashboard.usage.empty')}</p>`;
  return `${list}<p class="admin-usage__note">${text('admin.dashboard.usage.basis', { count: { format: 'number', value: usage.gifts }, time: usageTime(usage.computedAt) })}
    ${kind === 'topic' ? ' ' + text('admin.dashboard.usage.topicNote') : ''}</p>`;
}

function usagePanel(usage, kind) {
  return `<section class="admin-dashboard__panel admin-usage" data-usage>
    <div class="admin-usage__head"><h2>${text('admin.dashboard.usage.title')}</h2>
      <div class="admin-segmented" role="group" aria-label="${e(t('admin.dashboard.usage.kinds'))}">
        ${USAGE_KINDS.map(value => `<button type="button" data-usage-kind="${value}" aria-pressed="${value === kind}">${text('admin.studioCatalog.kind.' + value)}</button>`).join('')}
      </div></div>
    <div data-usage-body aria-live="polite">${usageBody(usage, kind)}</div>
  </section>`;
}

// CSP không cho thuộc tính style trong HTML: độ dài thanh đặt qua CSSOM.
function applyUsageBars(root) {
  for (const bar of root.querySelectorAll('.admin-usage__bar[data-ratio]')) bar.style.setProperty('--value', bar.dataset.ratio);
}

function render(host, { overview, data, days, error, usage, usageKind }) {
  const totals = data?.totals;
  // Lượt đăng nhập chỉ có từ khi chạy migration 040; trước đó máy chủ trả null.
  const loginsReady = Number.isSafeInteger(totals?.loginUsers);
  // Người làm thiệp chỉ có từ khi chạy migration 041.
  const creatorsReady = Number.isSafeInteger(totals?.creators);
  const revenue = totals ? moneyText(totals.revenueVnd) : '–';
  const rows = data?.series ?? [];
  host.innerHTML = `<section class="admin-overview admin-dashboard">
    <header class="admin-dashboard__head">
      <div><h1>${text('admin.workspace.overview')}</h1><p>${text('admin.dashboard.lead')}</p></div>
      <div class="admin-dashboard__tools">
        ${data ? planStatus(data) : ''}
        <div class="admin-segmented" role="group" aria-label="${e(t('admin.dashboard.period'))}">
          ${PERIODS.map(value => `<button type="button" data-period="${value}" aria-pressed="${value === days}">${text('admin.dashboard.days', { count: value })}</button>`).join('')}
        </div>
      </div>
    </header>
    <dl class="admin-overview__metrics admin-kpis" aria-live="polite">
      ${overviewMetric('admin.workspace.accountsTotal', overview ? overview.accounts : undefined)}
      ${kpi('admin.dashboard.revenue', revenue, text('admin.dashboard.inDays', { count: days }), 'receipt', 'accent')}
      ${totals?.testRevenueVnd ? kpi('admin.dashboard.testRevenue', moneyText(totals.testRevenueVnd), text('admin.dashboard.inDays', { count: days }), 'receipt') : ''}
      ${totals?.refundedVnd ? kpi('cardPlan.case.amount', moneyText(totals.refundedVnd), text('admin.dashboard.inDays', { count: days }), 'receipt') : ''}
      ${kpi('cardPlan.case.heldFunds', moneyText(totals?.pendingReviewVnd), text('cardPlan.case.heldFundsHint'), 'receipt')}
      ${kpi('admin.dashboard.orders', totals ? number(totals.paidOrders) : '–', totals ? text('admin.dashboard.activePlans', { count: totals.activePlans }) : '', 'crown')}
      ${kpi('admin.dashboard.gifts', totals ? number(totals.gifts) : '–', text('admin.dashboard.inDays', { count: days }), 'send')}
      ${kpi('admin.dashboard.loginUsers', loginsReady ? number(totals.loginUsers) : '–', loginsReady
        ? text('admin.dashboard.loginsHint', { count: totals.logins }) : totals ? text('admin.dashboard.loginsUnavailable') : '', 'log-in')}
      ${kpi('admin.dashboard.creators', creatorsReady ? number(totals.creators) : '–', creatorsReady
        ? text('admin.dashboard.creatorsHint') : totals ? text('admin.dashboard.creatorsUnavailable') : '', 'pencil')}
      ${kpi('admin.dashboard.senders', totals ? number(totals.senders) : '–', text('admin.dashboard.sendersHint', { count: days }), 'users')}
      ${kpi('admin.dashboard.accounts', totals ? number(totals.accounts) : '–', text('admin.dashboard.inDays', { count: days }), 'users')}
      ${kpi('admin.dashboard.recipients', totals ? `${number(totals.recipientsUsed)}/${number(totals.recipientsCapacity)}` : '–', text('admin.dashboard.recipientsHint'), 'mail')}
    </dl>
    ${error ? `<p role="alert" class="admin-dashboard__error">${text('admin.dashboard.unavailable')}</p>` : ''}
    ${rows.length ? `<div class="admin-dashboard__charts">
      ${barChart({ id: 'revenue', title: 'admin.dashboard.revenueChart', rows, key: 'revenueVnd', format: formatCurrency, color: '#6b3d8a' })}
      ${barChart({ id: 'gifts', title: 'admin.dashboard.giftsChart', rows, key: 'gifts', format: number, color: '#c0508f' })}
      ${loginsReady ? barChart({ id: 'logins', title: 'admin.dashboard.loginsChart', rows, key: 'loginUsers', format: number, color: '#3d6f9e',
        total: totals.loginUsers }) : ''}
      ${creatorsReady ? barChart({ id: 'creators', title: 'admin.dashboard.creatorsChart', rows, key: 'creators', format: number, color: '#2f7d6b',
        total: totals.creators }) : ''}
    </div>${seriesTable(rows, loginsReady, creatorsReady)}` : ''}
    <div class="admin-dashboard__grid">
      ${attention(overview, data)}
      ${usagePanel(usage, usageKind)}
    </div>
  </section>`;
  // CSP không cho thuộc tính style trong HTML: đặt biến CSS qua CSSOM.
  for (const figure of host.querySelectorAll('.admin-chart[data-color]')) {
    figure.style.setProperty('--chart-color', figure.dataset.color);
    figure.style.setProperty('--bars', figure.dataset.bars);
  }
  for (const bar of host.querySelectorAll('.admin-chart__bar[data-ratio]')) bar.style.setProperty('--value', bar.dataset.ratio);
  applyUsageBars(host);
}

// Chú thích nổi theo cột: rê chuột, chạm hoặc dùng phím mũi tên trong một biểu đồ.
function bindCharts(host, signal) {
  const show = bar => {
    const plot = bar.closest('.admin-chart__plot');
    const tip = plot.querySelector('.admin-chart__tooltip');
    tip.replaceChildren();
    const value = document.createElement('strong');
    value.textContent = bar.dataset.value;
    const label = document.createElement('span');
    label.textContent = bar.dataset.label;
    tip.append(value, label);
    tip.hidden = false;
    const box = plot.getBoundingClientRect();
    const rect = bar.getBoundingClientRect();
    tip.style.left = `${Math.min(Math.max(rect.left - box.left + rect.width / 2, 48), box.width - 48)}px`;
    for (const item of plot.querySelectorAll('.admin-chart__bar.is-active')) item.classList.remove('is-active');
    bar.classList.add('is-active');
  };
  const hide = plot => {
    plot.querySelector('.admin-chart__tooltip').hidden = true;
    for (const item of plot.querySelectorAll('.admin-chart__bar.is-active')) item.classList.remove('is-active');
  };
  host.addEventListener('pointerover', event => {
    const bar = event.target.closest('.admin-chart__bar');
    if (bar) show(bar);
  }, { signal });
  host.addEventListener('pointerleave', event => {
    if (event.target.classList?.contains('admin-chart__plot')) hide(event.target);
  }, { signal, capture: true });
  host.addEventListener('focusin', event => {
    const bar = event.target.closest('.admin-chart__bar');
    if (bar) show(bar);
  }, { signal });
  host.addEventListener('keydown', event => {
    const bar = event.target.closest('.admin-chart__bar');
    if (!bar || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const bars = [...bar.parentElement.children];
    const index = bars.indexOf(bar);
    const next = bars[event.key === 'Home' ? 0 : event.key === 'End' ? bars.length - 1
      : Math.min(bars.length - 1, Math.max(0, index + (event.key === 'ArrowRight' ? 1 : -1)))];
    bar.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  }, { signal });
}

export function mountAdminDashboard(host, { api, summary }) {
  const life = new AbortController();
  let days = 30;
  let overview;
  let pending;
  // Top mục dùng nhiều nhất không phụ thuộc khoảng ngày: tải một lần, hiện khi có (lần đầu máy chủ phải đọc mọi thiệp).
  let usage;
  let usageKind = USAGE_KINDS[0];
  const showUsage = () => {
    const body = host.querySelector('[data-usage-body]');
    if (!body) return;
    body.innerHTML = usageBody(usage, usageKind);
    applyUsageBars(body);
    for (const button of host.querySelectorAll('[data-usage-kind]')) button.setAttribute('aria-pressed', String(button.dataset.usageKind === usageKind));
  };
  render(host, { days, usage, usageKind });
  bindCharts(host, life.signal);
  // The period filter owns only the series request. Keep focused links in place.
  void (summary ?? api.get('/auth/admin/overview', { signal: life.signal })).catch(() => null).then(value => {
    if (life.signal.aborted) return;
    overview = value ?? { accounts: null, queues: null };
    host.querySelector('.admin-overview__metric').outerHTML = overviewMetric('admin.workspace.accountsTotal', overview.accounts);
    for (const key of ['support', 'privacy', 'reports']) {
      const count = overview.queues?.[key];
      const number = host.querySelector(`[data-queue="${key}"] strong`);
      number.classList.toggle('is-due', count > 0);
      number.innerHTML = Number.isSafeInteger(count)
        ? text('admin.workspace.metricCount', { count: { format: 'number', value: count } })
        : text('admin.workspace.metricUnavailable');
    }
  });
  void api.get('/designs/admin/dashboard/catalog-usage', { signal: life.signal }).catch(() => null).then(value => {
    if (life.signal.aborted) return;
    usage = value ?? null;
    showUsage();
  });
  async function load() {
    pending?.abort();
    pending = new AbortController();
    const signal = AbortSignal.any([life.signal, pending.signal]);
    const data = await api.get(`/designs/admin/dashboard?days=${days}`, { signal }).catch(() => null);
    if (signal.aborted) return;
    render(host, { overview, data, days, error: !data, usage, usageKind });
  }
  host.addEventListener('click', event => {
    const kind = event.target.closest('[data-usage-kind]');
    if (kind) {
      usageKind = kind.dataset.usageKind;
      showUsage();
      return;
    }
    const period = event.target.closest('[data-period]');
    if (!period || Number(period.dataset.period) === days) return;
    days = Number(period.dataset.period);
    void load();
  }, { signal: life.signal });
  return { ready: load(), dispose: () => { pending?.abort(); life.abort(); } };
}
