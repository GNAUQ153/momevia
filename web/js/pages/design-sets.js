import { escapeHtml as e } from '../core/api.js';
import { attr, message, setAttr, setText, text } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { CARD_TEMPLATES } from '../shared/card-studio/index.js';

// Trang Khám phá: chỉ còn các bộ thiết kế của Card Studio (Envelope Studio bản nâng cấp).
// Mỗi bộ được vẽ bằng đúng bộ render của Studio, bấm vào là mở Studio với bộ đó.

export const designSetUrl = id => `/design/new?selectedSet=${encodeURIComponent(id)}`;

export function cardTypeOptions() {
  const choices = MODES.map(mode => {
    const sample = CARD_TEMPLATES.find(template => template.mode === mode);
    return `<article class="card-type-option" data-mode="${mode}">
      <h2>${text(`shell.nav.exploreMenu.${mode}`)}</h2>
      <p>${text(`designSets.choose.${mode}`)}</p>
      <div class="design-set__art" data-design-set-art="${e(sample.id)}" aria-hidden="true"></div>
      <h3>${text(`cardStudio.template.${sample.id}.name`)}</h3>
      <div class="card-type-actions">
        <a class="btn btn--dark" href="${designSetUrl(sample.id)}&amp;type=${mode}" data-link>${text('designSets.use')}</a>
        <a href="/design/new?type=${mode}" data-link>${text('designSets.choose.blank')}</a>
      </div>
    </article>`;
  }).join('');
  return `<div class="card-type-options">${choices}</div>`;
}

export function cardTypePage() {
  return `<section class="card-type-page" aria-labelledby="card-type-title">
    <header class="card-type-heading">
      <h1 id="card-type-title">${text('designSets.choose.title')}</h1>
      <a class="card-type-explore" href="/explore" data-link>${text('shell.nav.explore')} ${icon('arrow', 15)}</a>
    </header>
    ${cardTypeOptions()}
  </section>`;
}

// Số bộ tối đa trên băng chuyền trang chủ và số bộ mỗi trang ở Khám phá (3 cột × 3 hàng).
export const CAROUSEL_LIMIT = 10;
export const EXPLORE_PAGE_SIZE = 9;

export function designSetsGrid(templates = CARD_TEMPLATES, className = 'design-sets') {
  return `<div class="${className}">${templates.map(template => `
    <article class="design-set" data-mode="${e(template.mode)}" data-themes="${e(template.themes.join(' '))}">
      <div class="design-set__art" data-design-set-art="${e(template.id)}" aria-hidden="true"></div>
      <div class="design-set__body">
        <p class="design-set__mode">${template.themes.map(theme => text(`cardStudio.theme.${theme}`)).join(' · ')}</p>
        <h3 class="design-set__name">${text(`cardStudio.template.${template.id}.name`)}</h3>
        <p class="design-set__note">${text(`cardStudio.template.${template.id}.note`)}</p>
        <a class="btn btn--dark design-set__use" href="${designSetUrl(template.id)}" data-link>${text('designSets.use')}</a>
      </div>
    </article>`).join('')}</div>`;
}

// Bộ lọc của trang Khám phá: dịp và phong cách (chọn nhiều, khớp một là đủ). Không lọc theo loại thiệp:
// bộ nào cũng dùng được cho thiệp chúc lẫn thiệp mời, loại thiệp được chọn ở bước tạo thiết kế.
const MODES = ['greeting', 'invitation'];
const THEMES = [...new Set(CARD_TEMPLATES.flatMap(template => template.themes))];
// Chủ đề là dịp tặng (menu "Thiệp theo dịp" chọn sẵn nhóm này); còn lại là phong cách.
const OCCASIONS = ['wedding', 'birthday', 'graduation', 'meetup', 'christmas'].filter(theme => THEMES.includes(theme));
const STYLES = THEMES.filter(theme => !OCCASIONS.includes(theme));
const themeOption = theme => filterOption('checkbox', 'theme', theme, text(`cardStudio.theme.${theme}`), countBy(item => item.themes.includes(theme)));
const countBy = test => CARD_TEMPLATES.filter(test).length;

function filterOption(type, name, value, label, count, checked = false) {
  return `<label class="design-filter">
    <input type="${type}" name="${name}" value="${value}" ${checked ? 'checked' : ''} />
    <span class="design-filter__label">${label}</span>
    <span class="design-filter__count" aria-hidden="true">${count}</span>
  </label>`;
}

function filtersMarkup() {
  return `<aside class="design-sets-filters" aria-labelledby="design-sets-filters-title">
    <form class="design-sets-filters__panel" data-design-filters>
      <h2 id="design-sets-filters-title">${icon('filter', 19)} ${text('catalog.filters.group')}</h2>
      <fieldset>
        <legend>${text('catalog.filters.occasion')}</legend>
        ${OCCASIONS.map(themeOption).join('')}
      </fieldset>
      <fieldset>
        <legend>${text('catalog.filters.style')}</legend>
        ${STYLES.map(themeOption).join('')}
      </fieldset>
      <button type="reset" class="design-sets-filters__reset" data-design-filters-reset hidden>${text('catalog.filters.clear')}</button>
    </form>
  </aside>`;
}

export function explorePage() {
  return `<section class="design-sets-page"><div class="container wrap">
    <header class="design-sets-page__header">
      <p class="design-sets-page__kicker">${text('designSets.kicker')}</p>
      <h1>${text('designSets.title')}</h1>
      <p class="design-sets-page__lead">${text('designSets.lead')}</p>
    </header>
    <div class="design-sets-layout">
      ${filtersMarkup()}
      <div class="design-sets-results">
        <p class="design-sets-results__count" role="status" data-design-sets-count>${text('designSets.results', { count: CARD_TEMPLATES.length })}</p>
        ${designSetsGrid()}
        <nav class="pagination design-pagination" data-design-pagination ${attr('aria-label', 'designSets.pagination.label')} hidden></nav>
        <div class="design-sets-results__empty" data-design-sets-empty hidden>
          <p>${text('designSets.empty')}</p>
          <button type="button" class="btn btn--outline" data-design-filters-clear>${text('catalog.filters.clear')}</button>
        </div>
      </div>
    </div>
  </div></section>`;
}

/**
 * Lọc bộ thiết kế ngay trên trang (ẩn/hiện thẻ, không tải lại). Trạng thái lọc ghi vào URL
 * (?style=…) để chia sẻ hoặc quay lại đúng kết quả.
 */
export function mountDesignSetFilters(root, signal) {
  const form = root?.querySelector('[data-design-filters]');
  if (!form) return;
  const cards = [...root.querySelectorAll('.design-sets-results .design-set')];
  const count = root.querySelector('[data-design-sets-count]');
  const empty = root.querySelector('[data-design-sets-empty]');
  const reset = form.querySelector('[data-design-filters-reset]');
  const pagination = root.querySelector('[data-design-pagination]');
  const params = new URLSearchParams(location.search);
  const styles = (params.get('style') ?? '').split(',').filter(theme => THEMES.includes(theme));
  const cardType = params.get('cardType');
  if (MODES.includes(cardType)) {
    for (const action of root.querySelectorAll('.design-set__use')) {
      const url = new URL(action.href);
      url.searchParams.set('type', cardType);
      action.href = url.pathname + url.search;
    }
  }
  for (const box of form.querySelectorAll('input[name="theme"]')) box.checked = styles.includes(box.value);
  let page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);

  // Phân trang 3 × 3: chỉ hiện các bộ khớp bộ lọc thuộc trang hiện tại.
  function renderPagination(total) {
    const pages = Math.ceil(total / EXPLORE_PAGE_SIZE);
    pagination.hidden = pages <= 1;
    if (pages <= 1) return pagination.replaceChildren();
    const button = (label, target, { current = false, disabled = false, arrow = '' } = {}) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = arrow ? 'pagination__arrow' : 'pagination__number' + (current ? ' is-current' : '');
      node.disabled = disabled;
      node.dataset.page = String(target);
      if (current) node.setAttribute('aria-current', 'page');
      if (arrow) node.innerHTML = arrow === 'prev' ? `${icon('arrow-left', 15)} ${text('catalog.pagination.prev')}` : `${text('catalog.pagination.next')} ${icon('arrow', 15)}`;
      else {
        node.textContent = String(target);
        setAttr(node, 'aria-label', message('designSets.pagination.page', { page: target }));
      }
      return node;
    };
    const numbers = document.createElement('div');
    numbers.className = 'pagination__pages';
    numbers.append(...Array.from({ length: pages }, (_, index) => button(String(index + 1), index + 1, { current: index + 1 === page })));
    pagination.replaceChildren(button('', page - 1, { disabled: page === 1, arrow: 'prev' }), numbers,
      button('', page + 1, { disabled: page === pages, arrow: 'next' }));
  }

  function apply({ writeUrl = true } = {}) {
    const themes = [...form.querySelectorAll('input[name="theme"]:checked')].map(box => box.value);
    const matching = cards.filter(card => !themes.length || themes.some(theme => card.dataset.themes.split(' ').includes(theme)));
    const shown = matching.length;
    page = Math.min(page, Math.max(1, Math.ceil(shown / EXPLORE_PAGE_SIZE)));
    const start = (page - 1) * EXPLORE_PAGE_SIZE;
    const onPage = new Set(matching.slice(start, start + EXPLORE_PAGE_SIZE));
    for (const card of cards) card.hidden = !onPage.has(card);
    renderPagination(shown);
    setText(count, message('designSets.results', { count: shown }));
    empty.hidden = shown > 0;
    reset.hidden = !themes.length;
    if (!writeUrl) return;
    const next = new URLSearchParams(location.search);
    // Liên kết cũ có ?type= (lọc theo loại thiệp) không còn ý nghĩa: bỏ khỏi địa chỉ.
    next.delete('type');
    if (themes.length) next.set('style', themes.join(','));
    else next.delete('style');
    if (page > 1) next.set('page', String(page));
    else next.delete('page');
    const query = next.toString();
    history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}`);
  }

  form.addEventListener('change', () => { page = 1; apply(); }, { signal });
  pagination.addEventListener('click', event => {
    const target = event.target.closest('button[data-page]');
    if (!target || target.disabled) return;
    page = Number(target.dataset.page);
    apply();
    root.querySelector('.design-sets-results')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
  }, { signal });
  // Sự kiện reset phát ra trước khi các ô trở về mặc định. Microtask có thể chạy ngay sau listener
  // (khi người dùng bấm nút), nên chờ hẳn một nhịp của event loop rồi mới áp dụng.
  form.addEventListener('reset', () => setTimeout(() => { if (!signal?.aborted) { page = 1; apply(); } }), { signal });
  root.querySelector('[data-design-filters-clear]')?.addEventListener('click', () => {
    form.reset();
    form.querySelector('input[name="theme"]')?.focus();
  }, { signal });
  apply({ writeUrl: false });
}

/** Băng chuyền trang chủ: một hàng tối đa CAROUSEL_LIMIT bộ, tự trượt phải → trái, có nút ‹ ›. */
export function designSetsCarousel() {
  return `<div class="design-carousel" data-design-carousel>
    <div class="design-carousel__viewport" data-carousel-viewport tabindex="0" role="region" ${attr('aria-label', 'designSets.carousel.label')}>
      ${designSetsGrid(CARD_TEMPLATES.slice(0, CAROUSEL_LIMIT), 'design-sets design-sets--carousel')}
    </div>
    <button type="button" class="design-carousel__button design-carousel__button--prev" data-carousel-step="-1" ${attr('aria-label', 'designSets.carousel.previous')}>${icon('chevron', 22)}</button>
    <button type="button" class="design-carousel__button design-carousel__button--next" data-carousel-step="1" ${attr('aria-label', 'designSets.carousel.next')}>${icon('chevron', 22)}</button>
  </div>`;
}

const CAROUSEL_INTERVAL = 4000;
const CAROUSEL_DURATION = 520;

/**
 * Băng chuyền xoay vòng: mỗi 4 giây trượt sang trái một bộ; bộ vừa ra khỏi khung được chuyển xuống cuối
 * hàng nên không bao giờ "tua về đầu". Nút ‹ › và vuốt ngang trượt theo hai chiều. Tự trượt dừng khi rê
 * chuột/focus vào băng chuyền, khi tab ẩn hoặc khi hệ thống bật giảm chuyển động.
 */
export function mountDesignCarousel(root, signal) {
  const carousel = root?.querySelector('[data-design-carousel]');
  if (!carousel) return;
  const viewport = carousel.querySelector('[data-carousel-viewport]');
  const track = viewport.querySelector('.design-sets--carousel');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let hovering = false;
  let busy = false;
  let timer = null;
  const cards = () => [...track.children];
  const step = () => {
    const [first, second] = cards();
    return second ? second.offsetLeft - first.offsetLeft : 0;
  };
  // Bộ nằm ngoài khung không nhận focus/đọc màn hình, tránh tab vào thẻ bị che.
  function syncVisible() {
    const box = viewport.getBoundingClientRect();
    for (const card of cards()) {
      const rect = card.getBoundingClientRect();
      card.inert = rect.left < box.left - 2 || rect.right > box.right + 2;
    }
  }
  const canLoop = () => track.scrollWidth > viewport.clientWidth + 2 && cards().length > 1;
  function slide(offset, done) {
    if (reduced.matches) { done(); return; }
    track.style.transition = `transform ${CAROUSEL_DURATION}ms cubic-bezier(.4, 0, .2, 1)`;
    track.style.transform = `translateX(${offset}px)`;
    setTimeout(done, CAROUSEL_DURATION);
  }
  function move(direction) {
    if (busy || !canLoop()) return;
    busy = true;
    const distance = step();
    const finish = () => { busy = false; syncVisible(); };
    if (direction > 0) {
      slide(-distance, () => {
        track.style.transition = 'none';
        track.append(track.firstElementChild);
        track.style.transform = '';
        finish();
      });
    } else {
      track.style.transition = 'none';
      track.prepend(track.lastElementChild);
      track.style.transform = `translateX(${-distance}px)`;
      void track.offsetWidth;
      slide(0, () => {
        track.style.transition = 'none';
        track.style.transform = '';
        finish();
      });
    }
  }
  function schedule() {
    clearInterval(timer);
    timer = null;
    const still = hovering || reduced.matches || document.hidden || carousel.contains(document.activeElement);
    carousel.toggleAttribute('data-still', still);
    if (!still) timer = setInterval(() => move(1), CAROUSEL_INTERVAL);
  }
  carousel.addEventListener('click', event => {
    const button = event.target.closest('[data-carousel-step]');
    if (button) move(Number(button.dataset.carouselStep));
  }, { signal });
  viewport.addEventListener('keydown', event => {
    if (event.target !== viewport || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  }, { signal });
  // Vuốt ngang trên màn hình cảm ứng.
  let startX = null;
  viewport.addEventListener('pointerdown', event => { if (event.pointerType !== 'mouse') startX = event.clientX; }, { signal });
  viewport.addEventListener('pointerup', event => {
    if (startX === null) return;
    const delta = event.clientX - startX;
    startX = null;
    if (Math.abs(delta) > 40) move(delta < 0 ? 1 : -1);
  }, { signal });
  viewport.addEventListener('pointercancel', () => { startX = null; }, { signal });
  carousel.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { hovering = true; schedule(); } }, { signal });
  carousel.addEventListener('pointerleave', () => { hovering = false; schedule(); }, { signal });
  carousel.addEventListener('focusin', schedule, { signal });
  carousel.addEventListener('focusout', () => setTimeout(schedule), { signal });
  document.addEventListener('visibilitychange', schedule, { signal });
  reduced.addEventListener('change', schedule, { signal });
  addEventListener('resize', syncVisible, { signal });
  signal?.addEventListener('abort', () => clearInterval(timer), { once: true });
  syncVisible();
  schedule();
}

/** Hero trang chủ: phong thư thật của Studio (bộ mặc định), bấm để mở với âm thanh và hiệu ứng. */
export async function mountHeroCard(host, signal, templateId = 'cherry-post') {
  if (!host) return;
  const { renderSetExperience } = await import('../features/card-studio/preview.js');
  if (signal?.aborted) return;
  const experience = renderSetExperience(host, templateId, { signal });
  // Chỉ bỏ nền của bản demo Hero để phong thư đứng trên nền chung của trang.
  experience.element.style.background = 'none';
  return experience;
}

/** Vẽ phong thư mở sẵn của từng bộ; tải lười bộ render để trang hiện ngay. */
export async function mountDesignSets(root, signal) {
  const slots = [...root.querySelectorAll('[data-design-set-art]')];
  if (!slots.length) return;
  const { renderSetPreview } = await import('../features/card-studio/preview.js');
  if (signal?.aborted) return;
  for (const slot of slots) {
    const experience = renderSetPreview(slot, slot.dataset.designSetArt, signal);
    if (slot.hasAttribute('data-clear-background')) experience.element.style.background = 'none';
  }
}
