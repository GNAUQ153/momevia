import { api, escapeHtml as e } from '../core/api.js';
import { designSetUrl } from '../core/design-set-url.js';
import { attr, currentLocale, message, onLocaleChange, setAttr, setText, t, text } from '../core/i18n.js';
import { icon } from '../ui/icons.js';
import { CARD_TEMPLATES } from '../shared/card-studio/index.js';
import { occasions as calendar } from '../features/marketing/season-theme.js';
import { exploreShell } from '../shared/marketing/public-markup.js';

// Card Studio sets and reviewed community versions share the Explore result grid.
// Mỗi bộ được vẽ bằng đúng bộ render của Studio, bấm vào là mở Studio với bộ đó.

export { designSetUrl };

const localized = value => e(value?.[currentLocale()] ?? '');
const setName = template => template.name ? localized(template.name) : text(`cardStudio.template.${template.id}.name`);

export function cardTypeOptions(templates = CARD_TEMPLATES) {
  const choices = MODES.map(mode => {
    const sample = templates.find(template => template.mode === mode);
    return `<article class="card-type-option" data-mode="${mode}">
      <h2>${text(`shell.nav.exploreMenu.${mode}`)}</h2>
      <p>${text(`designSets.choose.${mode}`)}</p>
      ${sample ? setArt(sample) + `<h3>${setName(sample)}</h3>` : ''}
      <div class="card-type-actions">
        ${sample ? `<a class="btn btn--dark" href="${designSetUrl(sample.id)}&amp;type=${mode}" data-link>${text('designSets.use')}</a>` : ''}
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

const themesOf = template => template.topics ?? template.themes;
// Kho đã xuất bản có thể chỉ gắn phong cách cho mẫu lịch. Bổ sung dịp khi tìm
// trong chính các bộ được trả về, không thêm lại mẫu quản trị viên đã ẩn.
const calendarBySet = new Map(calendar.map(({ template, id }) => [template, id]));
const calendarIds = new Set(calendarBySet.values());

function withCalendarOccasion(template) {
  const id = calendarBySet.get(template.definition?.templateId ?? template.id);
  const themes = themesOf(template);
  return id && !themes.includes(id) ? { ...template, topics: [id, ...themes] } : template;
}

function themeLabel(theme, topics) {
  if (topics?.get(theme)?.name) return localized(topics.get(theme).name);
  return calendarIds.has(theme) && theme !== 'christmas'
    ? text(`home.horizon.year.${theme}.name`) : text(`cardStudio.theme.${theme}`);
}
const setArt = (template, useCover = true) => useCover && template.cover?.src
  ? `<div class="design-set__art" aria-hidden="true"><img class="design-set__cover" src="${e(template.cover.src)}" alt="" loading="lazy"></div>`
  : `<div class="design-set__art" data-design-set-art="${e(template.id)}" aria-hidden="true"></div>`;

export function designSetsGrid(templates = CARD_TEMPLATES, className = 'design-sets', topics, featuredGroups, { useCover = true, showPreview = false } = {}) {
  return `<div class="${className}">${templates.map(template => `
    <article class="design-set" data-mode="${e(template.mode)}" data-themes="${e(themesOf(template).join(' '))}">
      ${setArt(template, useCover)}
      <div class="design-set__body">
        <p class="design-set__mode">${[localized(featuredGroups?.[template.id]), ...themesOf(template).map(theme => themeLabel(theme, topics))].filter(Boolean).join(' · ')}</p>
        <h3 class="design-set__name">${setName(template)}</h3>
        <p class="design-set__note">${template.description ? localized(template.description) : text(`cardStudio.template.${template.id}.note`)}</p>
        <div class="design-set__actions">
          <a class="btn btn--dark design-set__use" href="${designSetUrl(template.id)}" data-link${template.name ? ` data-design-set-name="${localized(template.name)}"` : ''}>${text('designSets.use')}</a>
          ${showPreview ? `<button type="button" class="btn btn--outline" data-set-preview aria-haspopup="dialog" disabled
            ${attr('aria-label', 'catalog.detail.previewLabel', { title: template.name?.[currentLocale()] ?? { format: 'message', key: `cardStudio.template.${template.id}.name` } })}>${text('catalog.detail.preview')}</button>` : ''}
        </div>
      </div>
    </article>`).join('')}</div>`;
}

// Mẫu phải khớp loại thiệp và tất cả dịp, phong cách đã chọn.
const MODES = ['greeting', 'invitation'];
// Chủ đề là dịp tặng (menu "Thiệp theo dịp" chọn sẵn nhóm này); còn lại là phong cách.
const OCCASIONS = new Set(['wedding', 'birthday', 'graduation', 'meetup', ...calendarIds]);
const FILTER_LABELS = new Map([
  ['meetup', 'designSets.filters.meetup'], ['graduation', 'designSets.filters.graduation'],
  ['vintage', 'designSets.filters.vintage'], ['y2k', 'designSets.filters.y2k'],
  ['cutout-vietnam', 'designSets.filters.vietnam'], ['cutout-flowers', 'designSets.filters.floral'],
]);

function themeOption(theme, templates, topics) {
  const copy = FILTER_LABELS.get(theme);
  const catalogName = topics?.get(theme)?.name?.[currentLocale()];
  const label = copy && (!catalogName || catalogName === t(`cardStudio.theme.${theme}`))
    ? text(copy) : themeLabel(theme, topics);
  return filterOption('checkbox', 'theme', theme, label, templates.filter(item => themesOf(item).includes(theme)).length);
}

function filterOption(type, name, value, label, count) {
  const isType = type === 'radio';
  return `<label class="design-filter ${isType ? 'design-filter--type' : 'design-filter--topic'}">
    <input type="${type}" name="${name}" value="${e(value)}" />
    <span class="design-filter__label">${label}</span>
    <span class="design-filter__count" aria-hidden="true">${count}</span>
    ${isType ? `<small class="design-filter__adapt" hidden>${text('designSets.filters.adaptable')}</small>` : ''}
    ${isType ? icon(value === 'invitation' ? 'calendar' : 'heart', 18) : ''}
  </label>`;
}

function filtersMarkup(templates = CARD_TEMPLATES, topics) {
  const availableTopics = topics ?? new Set(CARD_TEMPLATES.flatMap(themesOf));
  // Giữ bộ lọc đã chọn trong URL kể cả khi dịp đó vừa hết mẫu công khai.
  const themes = [...new Set([...templates.flatMap(themesOf), ...OCCASIONS])]
    .filter(id => availableTopics.has(id) || OCCASIONS.has(id));
  const byOccasion = value => topics?.get(value)?.definition?.occasion ?? OCCASIONS.has(value);
  const occasions = themes.filter(byOccasion);
  const styles = themes.filter(value => !byOccasion(value));
  return `<aside class="design-sets-filters" aria-labelledby="design-sets-filters-title">
    <form class="design-sets-filters__panel" data-design-filters>
      <div class="design-sets-filters__header">
        <h2 id="design-sets-filters-title">
          <span class="design-sets-filters__title">${icon('sliders', 18)} ${text('designSets.filters.title')}</span>
          <button type="button" class="design-sets-filters__toggle" aria-expanded="false" aria-controls="design-topics">
            ${icon('sliders', 18)} <span></span> ${icon('chevron-down', 16)}
          </button>
        </h2>
        <button type="reset" class="design-sets-filters__reset" data-design-filters-reset hidden>${text('catalog.filters.reset')}</button>
      </div>
      <fieldset>
        <legend>${text('catalog.cardType.label')}</legend>
        <div class="design-sets-filters__types">
          ${MODES.map(mode => filterOption('radio', 'cardType', mode, text(`catalog.cardType.${mode}`),
            templates.filter(template => template.mode === mode).length)).join('')}
        </div>
      </fieldset>
      <div id="design-topics" class="design-sets-filters__more">
      <fieldset>
        <legend>${text('designSets.filters.occasion')}</legend>
        <div class="design-sets-filters__topics">${occasions.map(theme => themeOption(theme, templates, topics)).join('')}</div>
      </fieldset>
      <fieldset>
        <legend>${text('designSets.filters.style')}</legend>
        <div class="design-sets-filters__topics">${styles.map(theme => themeOption(theme, templates, topics)).join('')}</div>
      </fieldset>
      </div>
    </form>
  </aside>`;
}

export function explorePage(templates = CARD_TEMPLATES, topics, featuredGroups) {
  return exploreShell(text, exploreContent(templates, topics, featuredGroups));
}

export function mountInitialExploreCatalog(root, signal, onUrlChange) {
  const host = root.querySelector('[data-explore-content]');
  host.innerHTML = exploreContent(CARD_TEMPLATES);
  host.removeAttribute('aria-busy');
  mountDesignSetFilters(root, signal, null, onUrlChange);
}

function exploreContent(templates, topics, featuredGroups) {
  const discoverable = templates.map(withCalendarOccasion);
  return `<div class="design-sets-layout">
      ${filtersMarkup(discoverable, topics)}
      <div class="design-sets-results">
        <p class="design-sets-results__count">
          <span role="status" data-design-sets-count>${text('designSets.results', { count: templates.length })}</span>
          <a href="/design/new" data-design-blank data-link hidden>${text('home.openMe.blank')}</a>
        </p>
        <div class="design-sets-results__empty" data-design-sets-empty hidden>
          <p>${text('designSets.empty')}</p>
          <button type="button" class="btn btn--outline" data-design-filters-clear>${text('catalog.filters.clear')}</button>
        </div>
        ${designSetsGrid(discoverable, 'design-sets', topics, featuredGroups, { useCover: false, showPreview: true })}
        <nav class="pagination design-pagination" data-design-pagination ${attr('aria-label', 'designSets.pagination.label')} hidden></nav>
      </div>
    </div>`;
}

/**
 * Lọc bộ thiết kế ngay trên trang (ẩn/hiện thẻ, không tải lại). Trạng thái lọc ghi vào URL
 * (?cardType=…, ?style=…) để chia sẻ hoặc quay lại đúng kết quả.
 */
export function mountDesignSetFilters(root, signal, discovery, onUrlChange) {
  const form = root?.querySelector('[data-design-filters]');
  if (!form) return;
  let cards = [...root.querySelectorAll('.design-sets-results .design-set')];
  let source;
  const cardThemes = new Map(cards.map(card => [card, new Set(card.dataset.themes.split(' '))]));
  const count = root.querySelector('[data-design-sets-count]');
  const blank = root.querySelector('[data-design-blank]');
  const empty = root.querySelector('[data-design-sets-empty]');
  const reset = form.querySelector('[data-design-filters-reset]');
  const toggle = form.querySelector('.design-sets-filters__toggle');
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
  }, { signal });
  const pagination = root.querySelector('[data-design-pagination]');
  const params = new URLSearchParams(location.search);
  const styles = (params.get('style') ?? '').split(',');
  const actions = root.querySelectorAll('.design-sets-results .design-set__use');
  const radios = [...form.querySelectorAll('input[name="cardType"]')];
  const boxes = [...form.querySelectorAll('input[name="theme"]')];
  let appliedCardType;
  for (const radio of radios) radio.checked = radio.value === params.get('cardType');
  for (const box of boxes) box.checked = styles.includes(box.value);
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
    const cardType = radios.find(radio => radio.checked)?.value;
    const selected = boxes.filter(box => box.checked);
    const themes = selected.map(box => box.value);
    const toggleLabel = toggle.querySelector('span');
    if (selected.length) setText(toggleLabel, selected.map(box => box.parentElement.querySelector('.design-filter__label').textContent.trim()).join(' · '));
    else setText(toggleLabel, message('designSets.filters.mobile'));
    const candidates = source ? cards.filter(source.matches) : cards;
    const matchingThemes = candidates.filter(card => themes.every(theme => cardThemes.get(card).has(theme)));
    // Studio có thể dùng cùng một bố cục cho cả hai loại thiệp. Ưu tiên mẫu
    // đúng loại, chỉ gợi ý đổi loại khi lọc đúng một dịp và chưa có mẫu riêng.
    const occasions = themes.filter(theme => OCCASIONS.has(theme));
    const canAdapt = mode => occasions.length === 1 &&
      !candidates.some(card => card.dataset.mode === mode && cardThemes.get(card).has(occasions[0])) &&
      matchingThemes.some(card => !card.dataset.workId);
    const adapt = cardType && matchingThemes.length > 0 && canAdapt(cardType);
    const matchMode = (card, mode, adaptSet) => card.dataset.mode === mode || (adaptSet && !card.dataset.workId);
    const matching = !cardType ? matchingThemes : matchingThemes.filter(card => matchMode(card, cardType, adapt));
    for (const radio of radios) {
      const adapted = canAdapt(radio.value);
      const total = matchingThemes.filter(card => matchMode(card, radio.value, adapted)).length;
      radio.parentElement.querySelector('.design-filter__count').textContent = total;
      radio.parentElement.querySelector('.design-filter__adapt').hidden = !adapted || !total;
    }
    const shown = matching.length;
    page = Math.min(page, Math.max(1, Math.ceil(shown / EXPLORE_PAGE_SIZE)));
    const start = (page - 1) * EXPLORE_PAGE_SIZE;
    const onPage = new Set(matching.slice(start, start + EXPLORE_PAGE_SIZE));
    for (const card of cards) card.hidden = !onPage.has(card);
    if (source) for (const card of onPage) source.reveal(card);
    renderPagination(shown);
    setText(count, adapt
      ? message(cardType === 'invitation' ? 'designSets.adapt.invitation' : 'designSets.adapt.greeting', { count: shown })
      : message('designSets.results', { count: shown }));
    empty.hidden = shown > 0;
    blank.hidden = !adapt && shown > 0;
    blank.href = cardType ? '/design/new?type=' + cardType : '/design/new';
    reset.hidden = !cardType && !themes.length && !source?.filtered();
    const topicCounts = new Map();
    for (const card of matching) {
      for (const theme of cardThemes.get(card)) topicCounts.set(theme, (topicCounts.get(theme) ?? 0) + 1);
    }
    for (const box of boxes) {
      const total = topicCounts.get(box.value) ?? 0;
      const option = box.parentElement;
      option.querySelector('.design-filter__count').textContent = total;
      option.hidden = total === 0 && !box.checked;
      if (option.hidden && box === document.activeElement) form.querySelector('input[name="cardType"]:checked')?.focus();
    }
    if (cardType !== appliedCardType) {
      for (const action of actions) {
        const url = new URL(action.href);
        if (cardType) url.searchParams.set('type', cardType);
        else url.searchParams.delete('type');
        action.href = url.pathname + url.search;
      }
      appliedCardType = cardType;
    }
    if (!writeUrl) return;
    const next = new URLSearchParams(location.search);
    // Liên kết cũ có ?type= (lọc theo loại thiệp) không còn ý nghĩa: bỏ khỏi địa chỉ.
    const previousCardType = next.get('cardType');
    next.delete('type');
    if (cardType) next.set('cardType', cardType);
    else next.delete('cardType');
    if (themes.length) next.set('style', themes.join(','));
    else next.delete('style');
    source?.write(next);
    if (page > 1) next.set('page', String(page));
    else next.delete('page');
    const query = next.toString();
    history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}`);
    onUrlChange?.({ cardTypeChanged: previousCardType !== (cardType ?? null) });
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
  form.addEventListener('reset', () => setTimeout(() => {
    if (signal?.aborted || !root.contains(form)) return;
    source?.reset();
    page = 1;
    apply();
  }), { signal });
  root.querySelector('[data-design-filters-clear]')?.addEventListener('click', () => {
    form.reset();
    form.querySelector('input[name="cardType"]')?.focus();
  }, { signal });
  apply({ writeUrl: false });
  if (discovery) {
    void discovery.ready.then(async flags => {
      if (!flags.publish || signal.aborted) return;
      const { mountDiscovery } = await import('../features/creator/discovery.js');
      if (signal.aborted) return;
      source = mountDiscovery(root, { ...discovery, signal, boxes, cards,
        filter() { page = 1; apply(); },
        insert(items, offset) {
          const grid = root.querySelector('.design-sets-results .design-sets');
          if (!offset) for (const card of cards) if (card.dataset.workId) {
            cardThemes.delete(card);
            card.remove();
          }
          const system = cards.filter(card => !card.dataset.workId);
          items.forEach(({ card, themes }, i) => {
            cardThemes.set(card, themes);
            grid.insertBefore(card, system[(offset + i + 1) * 2] ?? null);
          });
          cards = [...grid.querySelectorAll('.design-set')];
          page = Math.max(1, Number.parseInt(new URLSearchParams(location.search).get('page') ?? '1', 10) || 1);
          apply({ writeUrl: false });
        },
      });
      await source.load();
    }).catch(() => { /* The system catalog remains usable without the community module. */ });
  }
}

/** Băng chuyền trang chủ: một hàng tối đa CAROUSEL_LIMIT bộ, tự trượt phải → trái, có nút ‹ ›. */
export function designSetsCarousel(templates = CARD_TEMPLATES, topics, featuredGroups) {
  return `<div class="design-carousel" data-design-carousel>
    <div class="design-carousel__viewport" data-carousel-viewport tabindex="0" role="region" ${attr('aria-label', 'designSets.carousel.label')}>
      ${designSetsGrid(templates.slice(0, CAROUSEL_LIMIT), 'design-sets design-sets--carousel', topics, featuredGroups)}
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
  const experience = renderSetExperience(host, templateId, { signal, cardPhoto: host.dataset.cardPhoto });
  // Chỉ bỏ nền của bản demo Hero để phong thư đứng trên nền chung của trang.
  experience.element.style.background = 'none';
  return experience;
}

// Thẻ kiểu Khám phá: phong thư thật và nút "Xem thử" mở khung xem trước, "Dùng bộ này" ngay trong khung.
function hydrateExploreCard(slot, template, { renderExploreSetPreview, setPreviewSample }, previewDialog, signal) {
  renderExploreSetPreview?.(slot, template, signal);
  const card = slot.closest('.design-set');
  const trigger = card.querySelector('[data-set-preview]');
  const use = card.querySelector('.design-set__use');
  trigger.disabled = false;
  trigger.addEventListener('click', () => previewDialog.openCardPreview({
    ...setPreviewSample(template, new URL(use.href).searchParams.get('type') ?? undefined), signal,
    catalogPreview: {
      name: card.querySelector('.design-set__name').textContent,
      onUse: () => use.click(),
    },
  }), { signal });
}

// Số mẫu gợi ý trên trang theo dịp và bài viết SEO.
export const SUGGESTED_LIMIT = 3;

/**
 * Hàng "Mẫu gợi ý" của trang SEO: lấy mẫu khớp loại thiệp và dịp của trang (cùng cách lọc với Khám phá),
 * tối đa 3 bộ. Không tải được kho hoặc không có mẫu khớp thì giữ hàng ẩn, trang vẫn đọc được bình thường.
 */
export async function mountSuggestedSets(host, signal, {
  style = null, cardType = null,
  loadSets = options => api.get('/designs/studio-catalog?kind=set', options),
  loadTopics = options => api.get('/designs/studio-catalog?kind=topic', options),
} = {}) {
  const grid = host?.querySelector('[data-seo-suggested-grid]');
  if (!grid || signal?.aborted) return;
  const [catalog, topicCatalog, preview, previewDialog] = await Promise.all([
    loadSets({ signal }).catch(() => null),
    loadTopics({ signal }).catch(() => null),
    import('../features/card-studio/preview.js'),
    import('../features/card-studio/preview-dialog.js'),
  ]);
  if (signal?.aborted || !catalog?.sets) return;
  const sets = catalog.sets.map(withCalendarOccasion)
    .filter(set => (!cardType || set.mode === cardType) && (!style || themesOf(set).includes(style)))
    .slice(0, SUGGESTED_LIMIT);
  if (!sets.length) return;
  const topics = topicCatalog ? new Map(topicCatalog.topics.map(topic => [topic.id, topic])) : null;
  const byId = new Map(sets.map(set => [set.id, set]));
  let rendering;
  const render = () => {
    rendering?.abort();
    rendering = new AbortController();
    const lifetime = signal ? AbortSignal.any([signal, rendering.signal]) : rendering.signal;
    grid.innerHTML = designSetsGrid(sets, 'design-sets seo-suggested__grid', topics, undefined, { useCover: false, showPreview: true });
    for (const slot of grid.querySelectorAll('[data-design-set-art]')) {
      hydrateExploreCard(slot, byId.get(slot.dataset.designSetArt), preview, previewDialog, lifetime);
    }
  };
  render();
  host.hidden = false;
  const clearLocale = onLocaleChange(render);
  signal?.addEventListener('abort', () => { clearLocale(); rendering?.abort(); }, { once: true });
}

/** Tải bộ mẫu và ảnh xem trước sau khi trang đã hiện. */
export async function mountDesignSets(root, signal, {
  loadSets = options => api.get('/designs/studio-catalog?kind=set', options),
  loadTopics = options => api.get('/designs/studio-catalog?kind=topic', options),
  featuredIds = [], featuredGroups, featuredOnly = false, showDrafts = false, discovery = null, creatorEntry = null, onUrlChange,
} = {}) {
  if (!root || signal?.aborted) return;
  const active = { signal };
  const exploreContentHost = !featuredOnly && root.querySelector('[data-explore-content]');
  const isExplore = Boolean(exploreContentHost);
  const [catalog, topicCatalog, { renderExploreSetPreview, renderSetPreview, setPreviewSample }, previewDialog] = await Promise.all([
    loadSets(active).catch(() => null),
    loadTopics(active).catch(() => null),
    import('../features/card-studio/preview.js'),
    isExplore ? import('../features/card-studio/preview-dialog.js') : null,
  ]);
  if (signal?.aborted) return;
  const sets = catalog?.sets ?? CARD_TEMPLATES;
  const topics = topicCatalog ? new Map(topicCatalog.topics.map(topic => [topic.id, topic])) : null;
  const catalogById = new Map(sets.map(set => [set.id, set]));
  const featured = [...new Set(featuredIds)].map(id => catalogById.get(id)).filter(Boolean);
  if (featuredOnly && !featured.length) return;
  const selected = featuredOnly ? featured : [...featured, ...sets.filter(set => !featured.includes(set))];
  let rendering;
  const render = () => {
    rendering?.abort();
    rendering = new AbortController();
    const lifetime = signal ? AbortSignal.any([signal, rendering.signal]) : rendering.signal;
    if (featuredOnly) {
      root.innerHTML = `<section class="landing-section" aria-labelledby="mkt-featured-title">
        <div class="container wrap">
          <div class="landing-heading">
            <h2 id="mkt-featured-title">${text('home.landing.collection')}</h2>
            <a class="landing-button landing-button--secondary" href="/explore" data-link>${text('home.landing.collectionAction')} ${icon('arrow-up-right', 17)}</a>
          </div>
          <div id="home-featured-gifts">${designSetsCarousel(selected, topics, featuredGroups)}</div>
        </div>
      </section>`;
      mountDesignCarousel(root, lifetime);
    } else if (isExplore) {
      exploreContentHost.innerHTML = exploreContent(selected, topics, featuredGroups);
      mountDesignSetFilters(root, lifetime, discovery, onUrlChange);
      if (creatorEntry) void creatorEntry.then(record => {
        if (lifetime.aborted || !record?.flags.profiles) return;
        const entry = root.querySelector('[data-explore-creator]');
        setText(entry, message(record.profile ? 'creator.entry' : 'creator.join'));
        entry.hidden = false;
      });
      if (showDrafts) {
        const layout = root.querySelector('.design-sets-layout');
        void import('../features/studio/explore-drafts.js')
          .then(({ mountExploreDrafts }) => mountExploreDrafts(layout, lifetime))
          .catch(() => { /* The template catalogue remains usable if Studio is unavailable. */ });
      }
    } else {
      const types = root.querySelector('.card-type-options');
      if (types) types.outerHTML = cardTypeOptions(sets);
    }
    // Bind actions immediately, but keep only nearby full-resolution scenes alive.
    const scenes = new Map();
    const observer = isExplore && globalThis.IntersectionObserver ? new IntersectionObserver(entries => {
      if (lifetime.aborted) return;
      for (const { target, isIntersecting } of entries) {
        const scene = scenes.get(target);
        if (!isIntersecting) {
          scene.controller?.abort();
          scene.controller = null;
        } else if (!scene.controller) {
          scene.controller = new AbortController();
          renderExploreSetPreview(target, scene.template, scene.controller.signal);
        }
      }
    }, { rootMargin: matchMedia('(max-width: 760px)').matches ? '180px 0px' : '800px 0px' }) : null;
    if (observer) lifetime.addEventListener('abort', () => {
      observer.disconnect();
      for (const scene of scenes.values()) scene.controller?.abort();
      scenes.clear();
    }, { once: true });
    for (const slot of root.querySelectorAll('[data-design-set-art]')) {
      const item = catalog && catalogById.get(slot.dataset.designSetArt);
      if (!item && !CARD_TEMPLATES.some(template => template.id === slot.dataset.designSetArt)) continue;
      const template = item || slot.dataset.designSetArt;
      if (isExplore) {
        hydrateExploreCard(slot, template, { setPreviewSample }, previewDialog, lifetime);
        if (observer) {
          scenes.set(slot, { template, controller: null });
          observer.observe(slot);
        } else renderExploreSetPreview(slot, template, lifetime);
        continue;
      }
      const experience = renderSetPreview(slot, template, lifetime);
      if (slot.hasAttribute('data-clear-background')) experience.element.style.background = 'none';
    }
  };
  render();
  const clearLocale = onLocaleChange(render);
  signal?.addEventListener('abort', clearLocale, { once: true });
}
