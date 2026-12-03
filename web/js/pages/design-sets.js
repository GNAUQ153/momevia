import { escapeHtml as e } from '../core/api.js';
import { message, setText, text } from '../core/i18n.js';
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

export function designSetsGrid() {
  return `<div class="design-sets">${CARD_TEMPLATES.map(template => `
    <article class="design-set" data-mode="${e(template.mode)}" data-themes="${e(template.themes.join(' '))}">
      <div class="design-set__art" data-design-set-art="${e(template.id)}" aria-hidden="true"></div>
      <div class="design-set__body">
        <p class="design-set__mode">${text(`cardStudio.mode.${template.mode}`)}</p>
        <h3 class="design-set__name">${text(`cardStudio.template.${template.id}.name`)}</h3>
        <p class="design-set__note">${text(`cardStudio.template.${template.id}.note`)}</p>
        <a class="btn btn--dark design-set__use" href="${designSetUrl(template.id)}" data-link>${text('designSets.use')}</a>
      </div>
    </article>`).join('')}</div>`;
}

// Bộ lọc của trang Khám phá: loại thiệp (chọn một) và phong cách/dịp (chọn nhiều, khớp một là đủ).
const MODES = ['greeting', 'invitation'];
const THEMES = [...new Set(CARD_TEMPLATES.flatMap(template => template.themes))];
// Chủ đề là dịp tặng (menu "Thiệp theo dịp" chọn sẵn nhóm này); còn lại là phong cách.
const OCCASIONS = ['birthday', 'graduation', 'meetup'].filter(theme => THEMES.includes(theme));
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
        <legend>${text('catalog.cardType.label')}</legend>
        ${filterOption('radio', 'mode', 'all', text('catalog.cardType.all'), CARD_TEMPLATES.length, true)}
        ${MODES.map(mode => filterOption('radio', 'mode', mode, text(`catalog.cardType.${mode}`), countBy(item => item.mode === mode))).join('')}
      </fieldset>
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
 * (?type=…&style=…) để chia sẻ hoặc quay lại đúng kết quả.
 */
export function mountDesignSetFilters(root, signal) {
  const form = root?.querySelector('[data-design-filters]');
  if (!form) return;
  const cards = [...root.querySelectorAll('.design-sets-results .design-set')];
  const count = root.querySelector('[data-design-sets-count]');
  const empty = root.querySelector('[data-design-sets-empty]');
  const reset = form.querySelector('[data-design-filters-reset]');
  const params = new URLSearchParams(location.search);
  const type = MODES.includes(params.get('type')) ? params.get('type') : 'all';
  const styles = (params.get('style') ?? '').split(',').filter(theme => THEMES.includes(theme));
  form.querySelector(`input[name="mode"][value="${type}"]`).checked = true;
  for (const box of form.querySelectorAll('input[name="theme"]')) box.checked = styles.includes(box.value);

  function apply({ writeUrl = true } = {}) {
    const mode = form.querySelector('input[name="mode"]:checked')?.value ?? 'all';
    const themes = [...form.querySelectorAll('input[name="theme"]:checked')].map(box => box.value);
    let shown = 0;
    for (const card of cards) {
      const cardThemes = card.dataset.themes.split(' ');
      const visible = (mode === 'all' || card.dataset.mode === mode) &&
        (!themes.length || themes.some(theme => cardThemes.includes(theme)));
      card.hidden = !visible;
      if (visible) shown++;
    }
    setText(count, message('designSets.results', { count: shown }));
    empty.hidden = shown > 0;
    reset.hidden = mode === 'all' && !themes.length;
    if (!writeUrl) return;
    const next = new URLSearchParams(location.search);
    if (mode === 'all') next.delete('type');
    else next.set('type', mode);
    if (themes.length) next.set('style', themes.join(','));
    else next.delete('style');
    const query = next.toString();
    history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}`);
  }

  form.addEventListener('change', () => apply(), { signal });
  // Sự kiện reset phát ra trước khi các ô trở về mặc định. Microtask có thể chạy ngay sau listener
  // (khi người dùng bấm nút), nên chờ hẳn một nhịp của event loop rồi mới áp dụng.
  form.addEventListener('reset', () => setTimeout(() => { if (!signal?.aborted) apply(); }), { signal });
  root.querySelector('[data-design-filters-clear]')?.addEventListener('click', () => {
    form.reset();
    form.querySelector('input[name="mode"]').focus();
  }, { signal });
  apply({ writeUrl: false });
}

/** Hero trang chủ: phong thư thật của Studio (bộ mặc định), bấm để mở với âm thanh và hiệu ứng. */
export async function mountHeroCard(host, signal) {
  if (!host) return;
  const { renderSetExperience } = await import('../features/card-studio/preview.js');
  if (!signal?.aborted) renderSetExperience(host, 'cherry-post', { signal });
}

/** Vẽ phong thư mở sẵn của từng bộ; tải lười bộ render để trang hiện ngay. */
export async function mountDesignSets(root, signal) {
  const slots = [...root.querySelectorAll('[data-design-set-art]')];
  if (!slots.length) return;
  const { renderSetPreview } = await import('../features/card-studio/preview.js');
  if (signal?.aborted) return;
  for (const slot of slots) renderSetPreview(slot, slot.dataset.designSetArt, signal);
}
