import { icon } from '../../ui/icons.js';
import { buttonMarkup, inputMarkup } from '../../ui/controls.js';
import { attr, message, onLocaleChange, setText, t, text } from '../../core/i18n.js';
import { mountDraftThumbnails } from './draft-thumbnails.js';

// Chế độ Tất cả (không tìm kiếm) chỉ xem trước vài mục đầu của mỗi nhóm; CSS ẩn phần còn lại theo data-studio-view.
export const STUDIO_OVERVIEW_ITEMS = 3;

export const studioSpaceFilters = Object.freeze([
  { id: 'all', key: 'studio.space.filter.all', symbol: 'layers' },
  { id: 'drafts', endpoint: 'drafts', key: 'studio.space.filter.drafts', symbol: 'pencil' },
  { id: 'gifts', endpoint: 'gifts', key: 'studio.space.filter.gifts', symbol: 'send' },
  { id: 'plans', endpoint: 'card-plan-orders', key: 'studio.plans.title', symbol: 'credit-card' },
  { id: 'trash', endpoint: 'trash', key: 'studio.trash.title', symbol: 'trash' },
]);

// Danh sách mục của Không gian (không phải bộ lọc): mỗi mục có biểu tượng, tên và số lượng.
function filtersMarkup() {
  return `<aside class="studio-space__sidebar">
    <h2 class="studio-space__sidebar-title">${text('studio.space.nav.title')}</h2>
    <div class="studio-space__filters" role="group" ${attr('aria-label', 'studio.space.filter.label')}>
      ${studioSpaceFilters.map(({ id, key, symbol }) => `<button type="button" class="studio-space__filter" data-studio-filter="${id}" aria-pressed="${id === 'all'}">
        <span class="studio-space__filter-icon" aria-hidden="true">${icon(symbol, 20)}</span>
        <span class="studio-space__filter-text"><span class="studio-space__filter-label">${text(key)}</span></span>
        <span class="studio-space__count" data-studio-count hidden></span>
      </button>`).join('')}
    </div>
  </aside>`;
}

function toolsMarkup() {
  return `<div class="studio-space__tools">
    <p class="studio-space__result" role="status" aria-live="polite" data-studio-results>${text('studio.space.results.initial')}</p>
    <label class="studio-space__search">
      <span class="visually-hidden">${text('studio.space.search.label')}</span>
      ${icon('search', 19)}
      ${inputMarkup({ type: 'search', autocomplete: 'off', maxlength: 100,
        placeholder: message('studio.space.search.placeholder'), 'data-studio-search': true })}
    </label>
  </div>
    <div class="studio-space__no-results" data-studio-empty hidden>
      ${icon('search', 24)}
      <div><strong>${text('studio.space.empty.title')}</strong><p>${text('studio.space.empty.body')}</p></div>
      ${buttonMarkup({ class: 'btn btn--outline', 'data-studio-reset': true }, text('studio.space.empty.clear'))}
    </div>`;
}

function paginationMarkup(section, { page, totalPages }) {
  if (totalPages <= 1) return '';
  return `<nav class="studio-pagination" ${attr('aria-label', 'studio.page.label', { section: { format: 'message', key: section.key } })}>
    <button type="button" class="btn btn--outline" data-studio-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>
      ${icon('arrow-left', 16)} ${text('catalog.pagination.prev')}
    </button>
    <span>${text('studio.page.position', { page, totalPages })}</span>
    <button type="button" class="btn btn--outline" data-studio-page="${page + 1}" ${page === totalPages ? 'disabled' : ''}>
      ${text('catalog.pagination.next')} ${icon('arrow', 16)}
    </button>
  </nav>`;
}

async function showPendingDrafts(results, ownerId, recoverDraft, signal) {
  if (!ownerId || !recoverDraft) return;
  const { findOwnedGuestDrafts } = await import('../card-studio/guest-storage.js');
  const drafts = await findOwnedGuestDrafts(ownerId);
  if (signal.aborted || !drafts.length) return;
  const notice = document.createElement('section');
  notice.className = 'studio-pending-drafts';
  notice.innerHTML = `<strong>${text('guestDraft.awaitingSync')}</strong>`;
  for (const draft of drafts) {
    if (!['greeting', 'invitation'].includes(draft.cardMode)) continue;
    const type = { format: 'message', key: 'cardStudio.mode.' + draft.cardMode };
    const date = { format: 'date', value: draft.savedAt, options: { dateStyle: 'short', timeStyle: 'short' } };
    const row = document.createElement('div');
    row.innerHTML = `<span>${text('guestDraft.syncItem', { type, date })}</span>
      ${buttonMarkup({ class: 'btn btn--outline', 'data-guest-recover': true }, text('guestDraft.retrySave'))}`;
    row.querySelector('button').addEventListener('click', () => recoverDraft(draft), { signal });
    notice.append(row);
  }
  if (notice.childElementCount > 1) results.prepend(notice);
}

export function mountStudioSpace(root, { get, views, ownerId, recoverDraft }) {
  const content = root.querySelector('.studio-space__content');
  const results = content.querySelector('.studio-space__results');
  content.insertAdjacentHTML('afterbegin', filtersMarkup());
  results.insertAdjacentHTML('afterbegin', toolsMarkup());
  const sidebar = content.querySelector('.studio-space__sidebar');
  const buttons = [...sidebar.querySelectorAll('[data-studio-filter]')];
  const search = results.querySelector('[data-studio-search]');
  const result = results.querySelector('[data-studio-results]');
  const empty = results.querySelector('[data-studio-empty]');
  const reset = results.querySelector('[data-studio-reset]');
  const resume = root.querySelector('[data-studio-resume]');
  const recentTitle = root.querySelector('[data-studio-next-title]');
  const sections = studioSpaceFilters.slice(1).map(type => {
    const data = root.querySelector('#studio-' + type.id + '-section');
    const wrapper = data.closest('section');
    return { ...type, data, wrapper, heading: wrapper.querySelector('h2'), status: 'loading', page: 1,
      count: wrapper.querySelector('[data-studio-section-count]'), seeAll: wrapper.querySelector('[data-studio-show]') };
  });
  const drafts = sections[0];
  const plans = sections.find(section => section.id === 'plans');
  // Bộ lọc đơn (trạng thái, thứ tự) chỉ áp dụng khi xem riêng nhóm Đơn Gói thiệp; về Tất cả thì trả về mặc định.
  const planFilter = { status: '', sort: 'newest' };
  const planTools = plans.wrapper.querySelector('[data-plan-tools]');
  const planSort = planTools.querySelector('[data-plan-sort]');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let currentType = 'all';
  let query = '';
  let latestDraft;
  let searchTimer;
  const showThumbnails = mountDraftThumbnails({ get, signal });
  // Studio remains usable if temporary storage is unavailable.
  void showPendingDrafts(results, ownerId, recoverDraft, signal).catch(() => {});

  function updateRecentDraft() {
    resume.hidden = !latestDraft;
    if (latestDraft) resume.href = '/design/' + encodeURIComponent(latestDraft.id);
    recentTitle.textContent = latestDraft?.title ?? t('studio.space.next.' + (drafts.status === 'ready' ? 'empty' : drafts.status));
  }

  function updateControls() {
    const included = sections.filter(section => currentType === 'all' ? section.id !== 'trash' : currentType === section.id);
    const overview = currentType === 'all' && !query;
    results.dataset.studioView = overview ? 'overview' : 'list';
    for (const section of sections) {
      section.wrapper.hidden = !included.includes(section) ||
        Boolean(query && section.status === 'ready' && section.payload.pagination.total === 0);
      const sectionTotal = section.payload?.pagination?.total;
      section.count.hidden = sectionTotal === undefined;
      section.count.textContent = sectionTotal ?? '';
      section.seeAll.hidden = !(overview && sectionTotal > STUDIO_OVERVIEW_ITEMS);
    }
    const pending = included.some(section => section.status === 'loading');
    const failed = included.some(section => section.status === 'error');
    const total = included.reduce((sum, section) => sum + (section.payload?.pagination?.total || 0), 0);
    // Số ở cột trái không đổi theo bộ lọc trạng thái đơn: dùng tổng lần tải gần nhất chưa lọc.
    const navTotal = section => section === plans && planFilter.status ? plans.allTotal : section.payload?.pagination?.total;
    for (const button of buttons) {
      const type = button.dataset.studioFilter;
      button.setAttribute('aria-pressed', String(type === currentType));
      // "Tất cả" hiện tổng số mục (không tính Thùng rác) khi các khu vực đó đã tải xong.
      const listed = sections.filter(section => section.id !== 'trash');
      const count = type === 'all'
        ? (listed.every(section => navTotal(section) !== undefined) ? listed.reduce((sum, section) => sum + navTotal(section), 0) : undefined)
        : navTotal(sections.find(section => section.id === type));
      const badge = button.querySelector('[data-studio-count]');
      badge.hidden = count === undefined;
      badge.textContent = count ?? '';
    }
    let summary;
    if (failed) summary = t('studio.space.results.error');
    else if (pending) summary = t('studio.space.results.loading');
    else if (query) summary = t('studio.space.results.matching', { count: total, query });
    else summary = t('studio.space.results.count', { count: total });
    if (summary !== result.textContent) result.textContent = summary;
    empty.hidden = !(query && !total && !pending && !failed);
    updateRecentDraft();
  }

  // Khung chờ: vài dòng xám cùng nhịp với dòng thật để trang không nhảy khi dữ liệu về; câu trạng thái chỉ dành cho trình đọc màn hình.
  function showLoading(section) {
    section.status = 'loading';
    section.data.setAttribute('aria-busy', 'true');
    section.data.innerHTML = `<p role="status" class="visually-hidden">${text('studio.loading', section.label)}</p>
      <div class="studio-skeleton" aria-hidden="true">${'<span class="studio-skeleton__row"><span></span><span></span></span>'.repeat(STUDIO_OVERVIEW_ITEMS)}</div>`;
  }

  async function load(section, page, focus = false) {
    section.request?.abort();
    const request = section.request = new AbortController();
    section.page = page;
    showLoading(section);
    updateControls();
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (query) params.set('q', query);
      if (section === plans) {
        if (planFilter.status) params.set('status', planFilter.status);
        if (planFilter.sort !== 'newest') params.set('sort', planFilter.sort);
      }
      const payload = await get('/studio/' + section.endpoint + '?' + params, { signal: request.signal });
      if (request.signal.aborted) return;
      const list = views[section.id](payload, { searching: Boolean(query), filtered: section === plans && Boolean(planFilter.status) });
      section.data.innerHTML = list + paginationMarkup(section, payload.pagination);
      section.payload = payload;
      if (section === plans && !planFilter.status) plans.allTotal = payload.pagination.total;
      if (section === drafts) {
        latestDraft = payload.latestDraft;
        showThumbnails(section.data);
      }
      section.page = payload.pagination.page;
      section.status = 'ready';
    } catch {
      if (request.signal.aborted) return;
      section.status = 'error';
      section.data.innerHTML = `<p role="alert">${text('studio.loadFailed', section.label)}</p>
        <button type="button" class="btn btn--outline" data-studio-retry>${text('common.actions.retry')}</button>`;
    } finally {
      if (!request.signal.aborted) {
        section.data.removeAttribute('aria-busy');
        updateControls();
        if (focus && !section.wrapper.hidden) {
          const target = section.data.querySelector('[data-studio-retry]') || section.heading;
          target.focus();
        }
      }
    }
  }

  function refresh(...types) {
    return Promise.all(sections.filter(section => !types.length || types.includes(section.id))
      .map(section => load(section, section.page)));
  }

  function changePlanFilter(next) {
    if (next.status === planFilter.status && next.sort === planFilter.sort) return;
    Object.assign(planFilter, next);
    for (const chip of planTools.querySelectorAll('[data-plan-status]'))
      chip.setAttribute('aria-pressed', String(chip.dataset.planStatus === planFilter.status));
    planSort.value = planFilter.sort;
    void load(plans, 1);
  }

  function changeQuery(immediate = false) {
    const term = search.value.trim();
    if (term === query) return;
    query = term;
    clearTimeout(searchTimer);
    for (const section of sections) {
      section.request?.abort();
      section.page = 1;
      section.payload = undefined;
      showLoading(section);
    }
    plans.allTotal = undefined;
    updateControls();
    if (immediate) void refresh();
    else searchTimer = setTimeout(refresh, 280);
  }

  for (const section of sections) {
    section.label = { section: { format: 'message', key: 'studio.sections.' + section.id } };
    section.heading.tabIndex = -1;
    section.data.addEventListener('click', event => {
      const button = event.target.closest('[data-studio-page], [data-studio-retry]');
      if (!button || button.disabled) return;
      void load(section, Number(button.dataset.studioPage || section.page), true);
    }, { signal });
  }
  // Chọn nhiều bản nháp: đồng bộ ô "chọn tất cả", số đã chọn và nút xóa.
  results.addEventListener('change', event => {
    const section = event.target.closest('.studio-space__section');
    if (!section || !event.target.matches('[data-draft-select], [data-draft-select-all]')) return;
    const boxes = [...section.querySelectorAll('[data-draft-select]')];
    const all = section.querySelector('[data-draft-select-all]');
    if (event.target === all) for (const box of boxes) box.checked = all.checked;
    const count = boxes.filter(box => box.checked).length;
    if (all) {
      all.checked = count > 0 && count === boxes.length;
      all.indeterminate = count > 0 && count < boxes.length;
    }
    const summary = section.querySelector('[data-draft-selected]');
    if (summary) setText(summary, count ? message('studio.drafts.selected', { count }) : '');
    const bulk = section.querySelector('[data-draft-bulk]');
    if (bulk) bulk.hidden = count === 0;
    const remove = bulk?.querySelector('button');
    if (remove) remove.disabled = count === 0;
    for (const box of boxes) box.closest('.studio-row')?.classList.toggle('is-selected', box.checked);
  }, { signal });
  search.addEventListener('input', () => changeQuery(), { signal });

  // Menu "Thao tác khác" (bảng nổi): mỗi lần chỉ mở một menu; đóng khi bấm ra ngoài, khi chọn một mục
  // hoặc nhấn Esc (focus về nút ba chấm); lật lên trên khi bảng bị cắt ở đáy màn hình.
  const openMenus = () => [...results.querySelectorAll('.studio-row__more[open]')];
  results.addEventListener('toggle', event => {
    const menu = event.target;
    if (!menu.matches?.('.studio-row__more') || !menu.open) return;
    for (const other of openMenus()) if (other !== menu) other.open = false;
    menu.classList.remove('is-up');
    const panel = menu.querySelector('.studio-row__options').getBoundingClientRect();
    const room = menu.getBoundingClientRect().top - (globalThis.document.getElementById('site-header')?.getBoundingClientRect().bottom ?? 0);
    if (panel.bottom > globalThis.innerHeight - 8 && room > panel.height + 8) menu.classList.add('is-up');
  }, { capture: true, signal });
  globalThis.document.addEventListener('click', event => {
    for (const menu of openMenus()) {
      if (!menu.contains(event.target) || event.target.closest('.studio-row__options :is(a, button)')) menu.open = false;
    }
  }, { signal });
  globalThis.document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    for (const menu of openMenus()) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  }, { signal });
  sidebar.addEventListener('click', event => {
    const button = event.target.closest('[data-studio-filter]');
    if (!button) return;
    currentType = button.dataset.studioFilter;
    if (currentType !== 'plans') changePlanFilter({ status: '', sort: 'newest' });
    updateControls();
  }, { signal });
  plans.wrapper.addEventListener('click', event => {
    const chip = event.target.closest('[data-plan-status]');
    if (!chip) return;
    changePlanFilter({ status: chip.dataset.planStatus, sort: planFilter.sort });
    // Nút "Xem tất cả đơn" trong khung trống sẽ biến mất khi tải lại, nên chuyển focus về chip Tất cả.
    if (!planTools.contains(chip)) planTools.querySelector('[data-plan-status=""]').focus();
  }, { signal });
  planSort.addEventListener('change', () => changePlanFilter({ status: planFilter.status, sort: planSort.value }), { signal });
  // "Xem tất cả" ở một nhóm: chuyển sang riêng nhóm đó (như bấm mục bên trái) rồi đưa tiêu đề nhóm vào tầm nhìn.
  results.addEventListener('click', event => {
    const button = event.target.closest('[data-studio-show]');
    if (!button) return;
    const section = sections.find(item => item.id === button.dataset.studioShow);
    currentType = section.id;
    updateControls();
    section.heading.focus({ preventScroll: true });
    section.wrapper.scrollIntoView({ block: 'start' });
  }, { signal });
  reset.addEventListener('click', () => {
    search.value = '';
    if (currentType !== 'trash') currentType = 'all';
    if (currentType === 'all') changePlanFilter({ status: '', sort: 'newest' });
    changeQuery(true);
    search.focus();
  }, { signal });

  const disposeLocale = onLocaleChange(updateControls);
  return {
    ready: refresh(),
    refresh,
    dispose() {
      clearTimeout(searchTimer);
      lifetime.abort();
      for (const section of sections) section.request?.abort();
      disposeLocale();
    },
  };
}
