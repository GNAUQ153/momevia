// Thiệp đã gửi dạng bảng: thẻ trạng thái kèm số đếm, tìm và lọc tự áp dụng, sắp xếp theo cột, chọn số dòng mỗi trang
// và phân trang có số trang. Mỗi hàng chỉ hiện thông tin cần để quét nhanh; bấm vào hàng mở phần chi tiết ngay bên dưới
// (người nhận, mã thiệp, giới hạn chỉnh sửa, chặn hoặc mở lại link). Lọc, sắp xếp và chia trang đều làm ở server.
// Chặn/mở dùng chung luồng kiểm duyệt với báo cáo vi phạm, có lý do và số phiên bản để không ghi đè thao tác khác.
import { escapeHtml as e } from '../../core/api.js';
import { attr, message, setText, text, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { giftEditFilters, giftPageSizes, giftRecipientFilters, giftSearchText, giftSortDirections, giftSorts } from '../../shared/admin-gift-search.js';

const STATUSES = ['', 'active', 'expired', 'revoked', 'blocked'];
const REASONS = ['policy_violation', 'requested_by_user', 'security_review', 'operational_correction', 'other'];
// Gõ tìm kiếm thì chờ người dùng dừng tay rồi mới gọi server.
const SEARCH_DELAY = 350;
const COLUMNS = 10;
const dateAs = options => value => value ? text('common.values.date', { date: {
  format: 'date', value, options: { ...options, timeZone: 'Asia/Ho_Chi_Minh' } } }) : '–';
const date = dateAs({ dateStyle: 'medium' });
// Ô ngày trong bảng dùng dạng số ngắn (27/12/2026) để cột hẹp và hàng không xuống dòng.
const shortDate = dateAs({ day: '2-digit', month: '2-digit', year: 'numeric' });

// Các số trang cần hiện: trang đầu, trang cuối và hai bên trang hiện tại. null là chỗ rút gọn "…".
export function pageWindow(page, total) {
  const keep = new Set([1, total, page - 1, page, page + 1]);
  if (page <= 3) for (const value of [2, 3, 4]) keep.add(value);
  if (page >= total - 2) for (const value of [total - 1, total - 2, total - 3]) keep.add(value);
  const pages = [...keep].filter(value => value >= 1 && value <= total).sort((a, b) => a - b);
  const result = [];
  let previous = 0;
  for (const value of pages) {
    if (value - previous === 2) result.push(previous + 1);
    else if (value - previous > 2) result.push(null);
    result.push(value);
    previous = value;
  }
  return result;
}

function planCell(item) {
  if (!item.plan?.paid) return `<span class="admin-gift__plan is-free">${text('admin.gifts.free')}</span>`;
  return `<span class="admin-gift__plan">${icon('crown', 14)} ${text('admin.gifts.planUsage', { used: item.plan.used, capacity: item.plan.capacity })}</span>`;
}

function giftRow(item, open) {
  const blocked = item.moderation?.status === 'blocked';
  const status = blocked ? 'blocked' : item.status;
  const edit = item.contentEdit;
  const id = e(item.id);
  const title = item.title || t('admin.gifts.untitled');
  const owner = item.ownerName || item.ownerEmail || item.ownerId;
  const recipients = text('admin.gifts.mode.' + (item.mode || 'manual')) + (item.recipients ? ' · ' + text('admin.gifts.recipients', { count: item.recipients }) : '');
  const openLink = item.status === 'active' && !blocked;
  const ownerLink = `<a href="/admin/accounts?id=${encodeURIComponent(item.ownerId)}" data-link>${e(owner)}</a>`;
  return `<tbody class="admin-gift-row" data-gift="${id}">
    <tr class="admin-gift-row__main">
      <td class="admin-gift-row__toggle"><button type="button" data-gift-toggle aria-expanded="${open}" aria-controls="gift-detail-${id}"
        ${attr('aria-label', 'admin.gifts.details', { title })}>${icon('chevron-down', 16)}</button></td>
      <th scope="row" class="admin-gift-row__title"><strong>${e(title)}</strong><small class="admin-gift-row__slug">${e(item.slug)}</small>
        <small class="admin-gift-row__by">${e(owner)}</small></th>
      <td class="admin-gift-row__owner is-optional">${ownerLink}
        ${item.ownerEmail && item.ownerName ? `<small title="${e(item.ownerEmail)}">${e(item.ownerEmail)}</small>` : ''}</td>
      <td><span class="admin-status admin-status--${e(status)}">${text('admin.gifts.status.' + status)}</span></td>
      <td class="is-optional">${planCell(item)}</td>
      <td class="is-number is-optional">${edit ? `${Number(edit.edited)}/${Number(edit.available_edit)}` : '–'}</td>
      <td class="is-number is-secondary">${shortDate(item.createdAt)}</td>
      <td class="is-number is-optional">${shortDate(item.expiresAt)}</td>
      <td class="is-number is-optional">${Number(item.replies) || 0}</td>
      <td class="admin-gift-row__open">${openLink ? `<a class="admin-gift-row__link" href="/g/${encodeURIComponent(item.slug)}" target="_blank" rel="noopener"
        ${attr('aria-label', 'admin.gifts.openTitle', { title })} ${attr('title', 'admin.gifts.open')}>${icon('eye', 16)}</a>` : ''}</td>
    </tr>
    <tr class="admin-gift-row__detail" id="gift-detail-${id}"${open ? '' : ' hidden'}>
      <td colspan="${COLUMNS}"><div class="admin-gift-detail">
        <dl class="admin-gift-detail__facts">
          <div><dt>${text('admin.gifts.mode')}</dt><dd>${recipients}</dd></div>
          <div><dt>${text('admin.gifts.slug')}</dt><dd><code>${e(item.slug)}</code></dd></div>
          <div class="is-narrow"><dt>${text('admin.gifts.column.plan')}</dt><dd>${planCell(item)}</dd></div>
          <div class="is-narrow"><dt>${text('admin.gifts.expires')}</dt><dd>${date(item.expiresAt)}</dd></div>
          <div class="is-narrow"><dt>${text('admin.gifts.replies')}</dt><dd>${Number(item.replies) || 0}</dd></div>
          <div class="is-narrow"><dt>${text('admin.gifts.column.owner')}</dt><dd>${ownerLink}${item.ownerEmail && item.ownerName ? ` · ${e(item.ownerEmail)}` : ''}</dd></div>
          <div class="is-compact"><dt>${text('admin.gifts.sent')}</dt><dd>${date(item.createdAt)}</dd></div>
        </dl>
        <div class="admin-gift-detail__controls">
          ${edit ? `<form data-edit-limit class="admin-gift__limit">
            <label class="field"><span>${text('admin.gifts.availableEdit')} · ${text('admin.gifts.editCount', { edited: edit.edited, limit: edit.available_edit })}</span>
              <input type="number" name="available_edit" min="${Number(edit.available_edit)}" value="${Number(edit.available_edit)}" required></label>
            <button class="btn btn--outline" type="submit">${text('admin.gifts.saveEditLimit')}</button>
          </form>` : ''}
          <div class="admin-gift__actions">
            ${openLink ? `<a class="btn btn--outline" href="/g/${encodeURIComponent(item.slug)}" target="_blank" rel="noopener">${icon('eye', 15)} ${text('admin.gifts.open')}</a>` : ''}
            ${item.moderation ? `<button type="button" class="btn btn--outline${blocked ? '' : ' admin-gift__block'}" data-moderate="${blocked ? 'restore' : 'block'}"
              data-revision="${Number(item.moderation.revision)}">${icon(blocked ? 'unlock' : 'ban', 15)} ${text(blocked ? 'admin.gifts.restore' : 'admin.gifts.block')}</button>` : ''}
          </div>
        </div>
      </div></td>
    </tr>
  </tbody>`;
}

export function mountAdminGifts(host, { api }) {
  const life = new AbortController();
  const { signal } = life;
  const params = new URLSearchParams(location.search);
  const pick = (list, value, fallback = '') => list.includes(value) ? value : fallback;
  const query = {
    status: pick(STATUSES, params.get('status')),
    q: giftSearchText(params.get('q') || '').slice(0, 160),
    mode: pick(giftRecipientFilters, params.get('mode')),
    edits: pick(giftEditFilters, params.get('edits')),
    size: pick(giftPageSizes, Number(params.get('size')), giftPageSizes[0]),
    sort: pick(giftSorts, params.get('sort'), giftSorts[0]),
    dir: pick(giftSortDirections, params.get('dir'), giftSortDirections[0]),
    page: Math.max(1, Number.parseInt(params.get('page'), 10) || 1),
  };
  // Các hàng đang mở chi tiết, giữ nguyên khi danh sách tải lại sau một thao tác.
  const expanded = new Set();
  let pending, settings, searchTimer;

  host.innerHTML = `<section class="admin-module admin-module-ui admin-gifts">
    <header class="admin-gifts__heading">
      <h1>${text('admin.gifts.title')}</h1>
      <div class="admin-gifts__settings">
        <button type="button" class="admin-gifts__settings-toggle" data-limit-toggle aria-expanded="false" aria-controls="system-edit-panel">
          ${icon('chevron-down', 16)} ${text('admin.gifts.systemEditTitle')} <span data-system-edit-current hidden></span>
        </button>
        <div class="admin-gifts__settings-panel" id="system-edit-panel">
          <form class="admin-gift__limit" data-system-edit-limit>
            <label class="field">
              <span class="admin-gifts__settings-title">${text('admin.gifts.systemEditTitle')}</span>
              <span class="admin-gifts__settings-caption">${text('admin.gifts.systemEditDefault')}</span>
              <input type="number" name="available_edit" min="1" required disabled></label>
            <button class="btn btn--dark" type="submit" disabled>${text('admin.gifts.systemEditSave')}</button>
          </form>
          <p data-system-edit-unavailable hidden>${text('admin.gifts.systemEditUnavailable')}</p>
        </div>
      </div>
    </header>
    <div class="admin-segmented admin-gifts__status" role="group" ${attr('aria-label', 'admin.gifts.statusFilter')}>
      ${STATUSES.map(status => `<button type="button" data-status="${status}" aria-pressed="${status === query.status}">
        ${text(status ? 'admin.gifts.status.' + status : 'admin.gifts.all')} <span class="admin-gifts__count" data-count="${status || 'all'}"></span></button>`).join('')}
    </div>
    <form class="admin-gifts__filters" data-gifts-search role="search" ${attr('aria-label', 'admin.gifts.search')}>
      <label class="field admin-gifts__search"><span>${text('admin.gifts.search')}</span>
        <input type="search" name="q" maxlength="160" value="${e(query.q)}" placeholder="${e(t('admin.gifts.searchHint'))}"></label>
      <label class="field admin-gifts__mode"><span>${text('admin.gifts.mode')}</span>
        <select name="mode">${giftRecipientFilters.map(value => `<option value="${value}"${value === query.mode ? ' selected' : ''}>${text(value ? 'admin.gifts.mode.' + value : 'admin.gifts.all')}</option>`).join('')}</select></label>
      <label class="field admin-gifts__edit-filter"><span>${text('admin.gifts.editFilter')}</span>
        <select name="edits">${giftEditFilters.map(value => `<option value="${value}"${value === query.edits ? ' selected' : ''}>${text(value ? 'admin.gifts.editFilter.' + value : 'admin.gifts.all')}</option>`).join('')}</select></label>
      <div class="admin-gifts__filter-actions">
        <button type="button" class="btn btn--outline" data-clear-gift-filters hidden>${icon('close', 15)} ${text('admin.gifts.clearFilters')}</button>
      </div>
    </form>
    <div class="admin-gifts__results">
      <p data-gifts-total role="status"></p>
      <p data-gifts-feedback role="status"></p>
      <label class="admin-gifts__size"><span>${text('admin.gifts.pageSize')}</span>
        <select name="size" data-gifts-size>${giftPageSizes.map(value => `<option value="${value}"${value === query.size ? ' selected' : ''}>${value}</option>`).join('')}</select></label>
    </div>
    <div data-gifts-list aria-live="polite"></div>
  </section>`;
  const list = host.querySelector('[data-gifts-list]');
  const resultTotal = host.querySelector('[data-gifts-total]');
  const feedback = host.querySelector('[data-gifts-feedback]');
  const searchForm = host.querySelector('[data-gifts-search]');
  const settingsForm = host.querySelector('[data-system-edit-limit]');
  const systemValue = settingsForm.elements.available_edit;
  const systemSubmit = settingsForm.querySelector('button');
  const clearFilters = searchForm.querySelector('[data-clear-gift-filters]');
  const sizeSelect = host.querySelector('[data-gifts-size]');

  function renderSettings(data) {
    if (!data) return;
    const changed = settings?.revision !== data.revision;
    settings = data;
    if (changed) systemValue.value = data.available_edit;
    systemValue.disabled = !data.writable;
    systemSubmit.disabled = !data.writable;
    const current = host.querySelector('[data-system-edit-current]');
    current.textContent = data.available_edit;
    current.hidden = false;
    host.querySelector('[data-system-edit-unavailable]').hidden = data.writable;
  }

  function renderCounts(counts) {
    for (const node of host.querySelectorAll('[data-count]')) {
      const value = counts?.[node.dataset.count];
      node.textContent = Number.isFinite(value) ? String(value) : '';
    }
    for (const button of host.querySelectorAll('.admin-gifts__status [data-status]')) {
      button.setAttribute('aria-pressed', String(button.dataset.status === query.status));
    }
  }

  function syncUrl() {
    const next = new URLSearchParams();
    if (query.status) next.set('status', query.status);
    if (query.q) next.set('q', query.q);
    if (query.mode) next.set('mode', query.mode);
    if (query.edits) next.set('edits', query.edits);
    if (query.size !== giftPageSizes[0]) next.set('size', String(query.size));
    if (query.sort !== giftSorts[0]) next.set('sort', query.sort);
    if (query.dir !== giftSortDirections[0]) next.set('dir', query.dir);
    if (query.page > 1) next.set('page', String(query.page));
    const url = location.pathname + (next.size ? '?' + next : '');
    if (url !== location.pathname + location.search) history.replaceState(history.state, '', url);
    clearFilters.hidden = !(query.q || query.status || query.mode || query.edits);
  }

  function header() {
    const plain = (key, cls = '') => `<th scope="col"${cls ? ` class="${cls}"` : ''}>${text(key)}</th>`;
    const sortable = (sort, key, cls) => {
      const active = query.sort === sort;
      const state = active ? (query.dir === 'asc' ? 'ascending' : 'descending') : 'none';
      return `<th scope="col" class="${cls}" aria-sort="${state}"><button type="button" data-sort="${sort}">${text(key)} ${icon('chevron-down', 14)}</button></th>`;
    };
    return `<thead><tr>
      <th scope="col" class="admin-gift-row__toggle"><span class="visually-hidden">${text('admin.gifts.detailsColumn')}</span></th>
      ${plain('admin.gifts.column.gift')}${plain('admin.gifts.column.owner', 'is-optional')}${plain('admin.gifts.statusFilter')}
      ${plain('admin.gifts.column.plan', 'is-optional')}${plain('admin.gifts.column.edits', 'is-number is-optional')}
      ${sortable('created', 'admin.gifts.sent', 'is-number is-secondary')}${sortable('expires', 'admin.gifts.expires', 'is-number is-optional')}
      ${sortable('replies', 'admin.gifts.replies', 'is-number is-optional')}
      <th scope="col" class="admin-gift-row__open"><span class="visually-hidden">${text('admin.gifts.open')}</span></th>
    </tr></thead>`;
  }

  function pager(page, totalPages) {
    if (totalPages <= 1) return '';
    const numbers = pageWindow(page, totalPages).map(value => value === null
      ? '<li class="admin-gifts__gap" aria-hidden="true">…</li>'
      : `<li><button type="button" class="admin-gifts__page" data-page="${value}"${value === page ? ' aria-current="page"' : ''}
          ${attr('aria-label', 'admin.gifts.pageNumber', { page: value })}>${value}</button></li>`).join('');
    return `<nav class="admin-pager admin-gifts__pager" ${attr('aria-label', 'admin.planOrders.pages')}>
      <button type="button" class="btn btn--outline admin-gifts__step is-previous" data-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>${icon('chevron-down', 16)}<span>${text('admin.featured.previous')}</span></button>
      <ol>${numbers}</ol>
      <button type="button" class="btn btn--outline admin-gifts__step is-next" data-page="${page + 1}"${page >= totalPages ? ' disabled' : ''}><span>${text('admin.featured.next')}</span>${icon('chevron-down', 16)}</button>
    </nav>`;
  }

  async function load() {
    pending?.abort();
    pending = new AbortController();
    const requestSignal = AbortSignal.any([signal, pending.signal]);
    syncUrl();
    renderCounts(null);
    const search = new URLSearchParams({ page: String(query.page), size: String(query.size), sort: query.sort, dir: query.dir });
    if (query.status) search.set('status', query.status);
    if (query.q) search.set('q', query.q);
    if (query.mode) search.set('mode', query.mode);
    if (query.edits) search.set('edits', query.edits);
    list.setAttribute('aria-busy', 'true');
    try {
      const data = await api.get('/designs/admin/gifts?' + search, { signal: requestSignal });
      if (requestSignal.aborted) return;
      renderSettings(data.editSettings);
      renderCounts(data.counts);
      const { page, totalPages, total, pageSize } = data.pagination;
      query.page = page;
      syncUrl();
      const from = (page - 1) * pageSize + 1;
      setText(resultTotal, total ? message('admin.gifts.range', { from, to: from + data.items.length - 1, total }) : '');
      list.innerHTML = data.items.length ? `<div class="admin-table-scroll"><table class="admin-table admin-gifts__table">
          ${header()}${data.items.map(item => giftRow(item, expanded.has(item.id))).join('')}
        </table></div>${pager(page, totalPages)}`
        : `<p class="admin-empty">${icon('inbox', 22)} ${text('admin.gifts.empty')}</p>`;
    } catch (error) {
      if (!requestSignal.aborted) {
        setText(resultTotal, '');
        list.innerHTML = `<p role="alert">${e(error.translation || error.message)}</p>`;
      }
    } finally {
      if (!requestSignal.aborted) list.removeAttribute('aria-busy');
    }
  }

  // Đọc ô tìm kiếm và các bộ lọc; chỉ tải lại khi có gì thay đổi.
  function applyFilters() {
    clearTimeout(searchTimer);
    const { q, mode, edits } = searchForm.elements;
    const next = { q: giftSearchText(q.value).slice(0, 160), mode: mode.value, edits: edits.value };
    if (next.q === query.q && next.mode === query.mode && next.edits === query.edits) return;
    Object.assign(query, next, { page: 1 });
    feedback.textContent = '';
    void load();
  }

  function toggleRow(row) {
    const button = row.querySelector('[data-gift-toggle]');
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    row.querySelector('.admin-gift-row__detail').hidden = !open;
    if (open) expanded.add(row.dataset.gift);
    else expanded.delete(row.dataset.gift);
  }

  // Hỏi lý do ngay trong phần chi tiết của thiệp: chặn là thao tác ảnh hưởng người nhận nên cần xác nhận rõ.
  function askReason(row, action, revision) {
    const detail = row.querySelector('.admin-gift-detail');
    detail.querySelector('.admin-gift__confirm')?.remove();
    const form = document.createElement('form');
    form.className = 'admin-gift__confirm';
    form.innerHTML = `<p>${text(action === 'block' ? 'admin.gifts.confirmBlock' : 'admin.gifts.confirmRestore')}</p>
      <label class="field"><span>${text('admin.audit.reason')}</span><select name="reason" required>
        <option value="">${text('admin.cardPlan.chooseReason')}</option>
        ${REASONS.map(code => `<option value="${code}">${text('admin.audit.reason.' + code)}</option>`).join('')}</select></label>
      <div class="admin-module__toolbar">
        <button type="submit" class="btn ${action === 'block' ? 'btn--danger' : 'btn--dark'}">${text(action === 'block' ? 'admin.gifts.block' : 'admin.gifts.restore')}</button>
        <button type="button" class="btn btn--outline" data-confirm-cancel>${text('common.actions.close')}</button></div>`;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      try {
        await api.post(`/designs/admin/gifts/${encodeURIComponent(row.dataset.gift)}/moderation`,
          { action, expectedRevision: revision, reason: form.elements.reason.value }, { signal });
        feedback.textContent = t(action === 'block' ? 'admin.gifts.blocked' : 'admin.gifts.restored');
        void load();
      } catch (error) {
        if (signal.aborted) return;
        feedback.textContent = error.status === 409 ? t('admin.gifts.stale') : (error.translation || error.message);
        submit.disabled = false;
        if (error.status === 409) void load();
      }
    }, { signal });
    form.querySelector('[data-confirm-cancel]').addEventListener('click', () => form.remove(), { signal });
    detail.append(form);
    form.elements.reason.focus();
  }

  host.addEventListener('click', event => {
    const page = event.target.closest('[data-page]');
    const moderate = event.target.closest('[data-moderate]');
    const settingsToggle = event.target.closest('[data-limit-toggle]');
    const status = event.target.closest('.admin-gifts__status [data-status]');
    const sort = event.target.closest('[data-sort]');
    const rowToggle = event.target.closest('[data-gift-toggle]');
    if (page && !page.disabled) {
      query.page = Number(page.dataset.page);
      void load().then(() => {
        if (signal.aborted) return;
        host.querySelector('.admin-gifts__results')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        host.querySelector('.admin-gifts__page[aria-current="page"]')?.focus({ preventScroll: true });
      });
    } else if (moderate) {
      askReason(moderate.closest('[data-gift]'), moderate.dataset.moderate, Number(moderate.dataset.revision));
    } else if (settingsToggle) {
      const open = settingsToggle.getAttribute('aria-expanded') === 'true';
      settingsToggle.setAttribute('aria-expanded', String(!open));
      if (!open) document.getElementById(settingsToggle.getAttribute('aria-controls'))?.querySelector('input')?.focus();
    } else if (status) {
      if (status.dataset.status === query.status) return;
      Object.assign(query, { status: status.dataset.status, page: 1 });
      feedback.textContent = '';
      void load();
    } else if (sort) {
      const same = query.sort === sort.dataset.sort;
      Object.assign(query, { sort: sort.dataset.sort, dir: same && query.dir === 'desc' ? 'asc' : 'desc', page: 1 });
      void load().then(() => host.querySelector(`[data-sort="${query.sort}"]`)?.focus());
    } else if (rowToggle) {
      toggleRow(rowToggle.closest('[data-gift]'));
    } else if (event.target.closest('.admin-gift-row__main') && !event.target.closest('a, button, input, select, label')) {
      // Bấm vào chỗ trống của hàng cũng mở/đóng chi tiết, trừ khi đang bôi đen chữ để sao chép.
      if (!getSelection()?.toString()) toggleRow(event.target.closest('[data-gift]'));
    } else if (event.target.closest('[data-clear-gift-filters]')) {
      clearTimeout(searchTimer);
      Object.assign(query, { status: '', q: '', mode: '', edits: '', page: 1 });
      for (const field of ['q', 'mode', 'edits']) searchForm.elements[field].value = '';
      feedback.textContent = '';
      void load();
      searchForm.elements.q.focus();
    }
  }, { signal });

  searchForm.addEventListener('submit', event => {
    event.preventDefault();
    applyFilters();
  }, { signal });
  searchForm.elements.q.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applyFilters, SEARCH_DELAY);
  }, { signal });
  for (const field of ['mode', 'edits']) searchForm.elements[field].addEventListener('change', applyFilters, { signal });
  sizeSelect.addEventListener('change', () => {
    query.size = pick(giftPageSizes, Number(sizeSelect.value), giftPageSizes[0]);
    query.page = 1;
    void load();
  }, { signal });

  settingsForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (systemSubmit.disabled || !settings?.writable) return;
    systemSubmit.disabled = true;
    try {
      const result = await api.post('/designs/admin/gifts/content-edit-settings',
        { available_edit: systemValue.valueAsNumber, expectedRevision: settings.revision }, { signal });
      if (signal.aborted) return;
      renderSettings(result.editSettings);
      feedback.textContent = t('admin.gifts.systemEditSaved');
      void load();
    } catch (error) {
      if (signal.aborted) return;
      feedback.textContent = error.translation || error.message;
      if (error.status === 409) void load();
    } finally { systemSubmit.disabled = !settings?.writable; }
  }, { signal });

  list.addEventListener('submit', async event => {
    const form = event.target.closest('[data-edit-limit]');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const id = form.closest('[data-gift]').dataset.gift;
      await api.post(`/designs/admin/gifts/${encodeURIComponent(id)}/content-edit-limit`,
        { available_edit: form.elements.available_edit.valueAsNumber }, { signal });
      if (signal.aborted) return;
      feedback.textContent = t('admin.gifts.editLimitSaved');
      void load();
    } catch (error) {
      if (signal.aborted) return;
      feedback.textContent = error.translation || error.message;
      if (error.status === 409) void load();
    } finally {
      button.disabled = false;
    }
  }, { signal });

  return { ready: load(), dispose: () => { clearTimeout(searchTimer); pending?.abort(); life.abort(); } };
}
