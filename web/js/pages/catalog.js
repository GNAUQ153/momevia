import { attr, message, setText, text } from "../core/i18n.js";
import { escapeHtml as e } from "../core/api.js";
import { icon } from "../ui/icons.js";
import { templateMetaKey } from "../shared/template-copy.js";
import { personalizationText, templateCover, templateField, templateSearchFields, templateValue } from "../features/catalog/template-copy.js";
import { seasonCatalogUrl } from '../features/marketing/season-theme.js';
import { canonicalText } from '../shared/locale.js';
import { featuredSeasons, seasonStatus, vietnamDay } from "../features/catalog/seasonal.js";
import { templatePreviewDialog } from "../features/catalog/template-preview.js";
import { templateCreateUrl } from "../features/catalog/template-create-url.js";
import { templatePriceText, templatePriceTier } from "../features/catalog/price.js";
import { CARD_TYPES, templateCardType } from '../shared/card-type.js';
import { prioritizeTemplates } from '../shared/template-order.js';
import { preserveLoadedCovers } from '../core/cover-loading.js';
import { supportsGuestTrial } from '../shared/guest-trial.js';
import { trialPath } from '../features/catalog/guest-trial-store.js';
import { SEASONAL_COVER_SIZES } from '../shared/cover-images.js';
import {
  activeCatalogFilters,
  filterTemplates,
  styleOptions,
  paginateTemplates,
} from "../features/catalog/filter.js";

export async function mountExploreGuestTrial(host, api) {
  const slot = host.querySelector('[data-explore-trial]');
  if (!slot) return;
  try {
    const [{ template }, { capabilities }] = await Promise.all([
      api.get('/catalog/templates/confetti'),
      api.get('/designs/health'),
    ]);
    if (!capabilities?.edit || template?.id !== 'confetti' || !supportsGuestTrial(template)) return;
    slot.innerHTML = `<a class="btn btn--outline" href="${trialPath(template.id)}" data-link>${text('trial.explore', {
      template: { format: 'message', key: 'templates.confetti.title' },
    })}</a>`;
  } catch {
    // The rest of Explore stays usable when trial availability cannot be confirmed.
  }
}

export function createCatalogViews({
  state,
  buttonLink,
  artwork,
  favoriteButton,
  templateCard,
  paginationMarkup,
}) {
  function matchingTemplates() {
    return prioritizeTemplates(filterTemplates(state.templates, {
      style: state.filter,
      cardType: state.cardType,
      search: state.search,
      freeOnly: state.freeOnly,
      photoOnly: state.photoOnly,
      category: state.occasion || "all",palette:state.palette || "all",
      searchFields: templateSearchFields,
    }));
  }
  // Điều hướng trang dùng chung cho danh sách mẫu và danh sách yêu thích.

  function catalogResultMarkup() {
    const result = paginateTemplates(matchingTemplates(), state.catalogPage);
    state.catalogPage = result.page;
    const cards = result.total
      ? result.items.map(templateCard).join("")
      : `<div class="empty-state">${icon("search", 32)}<h3>${text("catalog.results.emptyTitle")}</h3><p>${text("catalog.results.emptyHelp")}</p><button class="btn btn--outline" data-action="clear-filters" data-clear-search>${text("catalog.filters.clear")}</button></div>`;
    return { result, cards };
  }

  function hasFilters() {
    return activeCatalogFilters(state).length > 0;
  }

  function filterChipLabel(key) {
    const value = state[key];
    if (key === 'search') return `${text('catalog.search.label')}: ${e(value.trim())}`;
    if (key === 'cardType') return `${text('catalog.cardType.label')}: ${text(`catalog.cardType.${value}`)}`;
    if (key === 'freeOnly') return text('catalog.price.freeOnly');
    if (key === 'photoOnly') return text('catalog.filters.photo');
    if (key === 'palette') {
      const template = state.templates.find(item => item.palette === value);
      return `${text('catalog.filters.palette')}: ${template ? templateField(template, 'paletteLabel') : e(value)}`;
    }
    const style = key === 'filter';
    const translation = templateMetaKey(style ? 'style' : 'category', value);
    return `${text(style ? 'catalog.filters.style' : 'catalog.filters.occasion')}: ${translation ? text(translation) : e(value)}`;
  }

  function activeFilterMarkup() {
    return activeCatalogFilters(state).map(key =>
      `<button type="button" class="catalog-filter-chip" data-action="remove-catalog-filter" data-filter="${key}"><span class="visually-hidden">${text('catalog.filters.remove')} </span><span class="catalog-filter-chip__label">${filterChipLabel(key)}</span>${icon('close', 16)}</button>`
    ).join('');
  }

  function syncCatalogResults() {
    const grid = document.getElementById("catalog-grid");
    const count = document.getElementById("catalog-count");
    const navigation = document.getElementById("catalog-pagination");
    const range = document.getElementById("catalog-range");
    const clear = document.getElementById("template-search-clear");
    if (clear) clear.disabled = !state.search.length;
    if (!grid) return;
    const active = document.getElementById('catalog-active-filters');
    if (active) {
      const markup = activeFilterMarkup();
      if (active.innerHTML !== markup) active.innerHTML = markup;
      active.hidden = !markup;
    }
    const shelf = document.querySelector('.seasonal-shelf');
    if (shelf) shelf.hidden = hasFilters();
    const { result, cards } = catalogResultMarkup();
    const fragment = document.createElement("template");
    fragment.innerHTML = cards;
    const retained = new Map([...grid.children].map(node => [node.dataset.templateId, node]));
    grid.classList.add("catalog-grid--updated");
    const next = [...fragment.content.children].map(candidate => {
      const current = retained.get(candidate.dataset.templateId);
      if(current)preserveLoadedCovers(current,candidate);
      return current?.isEqualNode(candidate) ? current : candidate;
    });
    const keep = new Set(next);
    for (const child of [...grid.children]) if (!keep.has(child)) child.remove();
    for (const [index, child] of next.entries()) {
      const atIndex = grid.children[index] || null;
      if (child === atIndex) continue;
      if (child.parentNode === grid && grid.moveBefore) grid.moveBefore(child, atIndex);
      else grid.insertBefore(child, atIndex);
    }
    if (count) setText(count, message("catalog.results.count", { count: result.total }));
    if (range) setText(range, result.total ? message("catalog.results.range", result) : message("catalog.results.empty"));
    if (navigation) navigation.innerHTML = paginationMarkup(result, "catalog");
  }

  function seasonalShelf() {
    // Dùng cùng một ngày cho cả thứ tự và nhãn, kể cả khi render qua nửa đêm.
    const day = vietnamDay();
    const seasonal = featuredSeasons(state.templates, day);
    if (!seasonal.length) return '';
    return `<details class="seasonal-shelf" aria-labelledby="seasonal-shelf-title" ${hasFilters() ? 'hidden' : ''} ${globalThis.matchMedia?.('(max-width: 680px)').matches ? '' : 'open'}>
      <summary class="seasonal-shelf__heading">
        <h2 id="seasonal-shelf-title" class="seasonal-shelf__summary">
          ${text("catalog.seasonal.title")}
          <span class="seasonal-shelf__summary-copy">${text('catalog.seasonal.count', { count: seasonal.length })}</span>
        </h2>
        ${icon("chevron-down", 18)}
      </summary>
      <p class="seasonal-shelf__intro">${text('catalog.seasonal.intro')}</p>
      ${state.templates.some(item => item.category === canonicalText('templates.meta.category.christmas'))
        ? `<a class="festival-collection-link" data-link href="${seasonCatalogUrl('christmas')}">${icon('gift', 18)} ${text('festival.collection')}</a>` : ''}
      <button type="button" class="seasonal-shelf__hint" data-action="filter-seasonal">${text("catalog.seasonal.action")}</button>
      <div class="seasonal-shelf__grid">${seasonal.map(template => {
        const status = seasonStatus(template, day);
        return `<a class="seasonal-shelf__card" data-season-status="${status}" href="/template/${encodeURIComponent(template.id)}" data-link>
        <img ${templateCover(template,{defer:true,variant:'seasonal',responsive:true,sizes:SEASONAL_COVER_SIZES})} width="390" height="466" loading="lazy" ${attr('alt', 'catalog.seasonal.cover', { title: templateValue(template, 'title') })}/>
        <div class="seasonal-shelf__meta">
          <span class="seasonal-shelf__status">${text(`catalog.seasonal.${status}`)}</span>
          ${template.season ? `<span class="seasonal-shelf__occasion">${templateField(template, 'season')}</span>` : ''}
          <strong>${templateField(template, 'title')}</strong>
          <span class="seasonal-shelf__price" data-price-tier="${templatePriceTier(template.price)}">${templatePriceText(template.price)}</span>
        </div>
      </a>`;
      }).join('')}</div>
    </details>`;
  }

  function filterGroup(label, control, active = false) {
    return `<details class="catalog-filter-group" ${active ? 'open' : ''}>
      <summary>${text(label)}${icon('chevron-down', 17)}</summary>
      <div class="catalog-filter-group__body">${control}</div>
    </details>`;
  }

  function filterSelect(id, label, options) {
    return `<div class="catalog-style-select">
      <select id="${id}" ${attr('aria-label', label)}>${options}</select>
      ${icon('chevron-down', 17)}
    </div>`;
  }

  function filterCheckbox(id, label, checked) {
    return `<label class="catalog-free-filter">
      <input id="${id}" type="checkbox" ${checked ? 'checked' : ''}/>
      <span>${text(label)}</span>
    </label>`;
  }

  function explore({ catalogFailed = false } = {}) {
    // Tùy chọn phong cách lấy từ dữ liệu, không tạo hàng chip có thể tràn ngang.
    const styles = styleOptions(state.templates);
    const { result, cards } = catalogResultMarkup();
    const options = styles.map(({ style, count }) => {
      const key = templateMetaKey('style', style);
      return `<option value="${e(style)}" ${state.filter === style ? 'selected' : ''}>${text('catalog.filters.option', {
        style: key ? { format: 'message', key } : style, count,
      })}</option>`;
    });
    const occasions = [...new Set(state.templates.map(template => template.category))];
    const palettes = new Map(state.templates.filter(template => template.palette).map(template => [template.palette, template.paletteLabel]));
    const occasionOptions = occasions.map(value => {
      const key = templateMetaKey('category', value);
      return `<option value="${e(value)}" ${state.occasion === value ? 'selected' : ''}>${key ? text(key) : e(value)}</option>`;
    });
    const paletteOptions = [...palettes].map(([value, label]) =>
      `<option value="${e(value)}" ${state.palette === value ? 'selected' : ''}>${text(`templates.meta.palette.${value}`) || e(label)}</option>`
    );
    const typeOptions = CARD_TYPES.map(type =>
      `<option value="${type}" ${state.cardType === type ? 'selected' : ''}>${text(`catalog.cardType.${type}`)}</option>`
    );
    return `<section class="section catalog-section catalog-compact"><div class="container">
      <div class="catalog-toolbar"><div class="catalog-title"><h1>${text("shell.pages.catalog")}</h1><p class="catalog-intro">${text('catalog.intro')}</p>
        ${!state.user && !catalogFailed ? '<div data-explore-trial></div>' : ''}</div>
        <div class="catalog-toolbar__actions"><div class="search-field"><label class="search-field__label">${icon("search", 19)}<span class="visually-hidden">${text("catalog.search.label")}</span><input type="search" id="template-search" ${attr("placeholder", "catalog.search.placeholder")} value="${e(state.search)}"/></label><button type="button" id="template-search-clear" class="search-field__clear" data-action="clear-catalog-search" ${attr("aria-label", "catalog.search.clear")} ${state.search.length ? "" : "disabled"}>${icon("close", 18)}</button></div>
          <a class="btn btn--dark catalog-create-cta" href="/design/new" data-link data-catalog-create-cta referrerpolicy="no-referrer">${icon('pencil', 18)} ${text('floatingCta.create')}</a></div></div>
      <div class="catalog-layout">
      <aside class="catalog-filters" ${attr('aria-label', 'catalog.filters.group')}>
        <div class="catalog-filters__heading">
          <h2>${icon('filter', 19)} ${text('catalog.filters.group')}</h2>
          <button type="button" class="catalog-filters__toggle" data-action="toggle-catalog-filters" aria-controls="catalog-filter-groups" aria-expanded="false">
            ${icon('filter', 19)} ${text('catalog.filters.group')} ${icon('chevron-down', 17)}
          </button>
          <button type="button" class="catalog-reset" data-action="clear-filters">${icon('close', 15)} ${text('catalog.filters.reset')}</button>
        </div>
        <div class="catalog-filters__groups" id="catalog-filter-groups">
          ${filterGroup('catalog.filters.occasion', filterSelect('occasion-filter', 'catalog.filters.occasion',
            `<option value="all">${text('catalog.filters.allOccasions')}</option>${occasionOptions.join('')}`), state.occasion && state.occasion !== 'all')}
          ${filterGroup('catalog.filters.palette', filterSelect('palette-filter', 'catalog.filters.palette',
            `<option value="all">${text('catalog.filters.allPalettes')}</option>${paletteOptions.join('')}`), state.palette && state.palette !== 'all')}
          ${filterGroup('catalog.filters.photos', filterCheckbox('photo-filter', 'catalog.filters.photo', state.photoOnly), state.photoOnly)}
          ${filterGroup('catalog.filters.style', filterSelect('style-filter', 'catalog.filters.byStyle',
            `<option value="all">${text('catalog.filters.all', { count: state.templates.length })}</option>${options.join('')}`), state.filter !== 'all')}
          ${filterGroup('catalog.price.label', filterCheckbox('free-filter', 'catalog.price.freeOnly', state.freeOnly), state.freeOnly)}
          ${filterGroup('catalog.cardType.label', filterSelect('card-type-filter', 'catalog.cardType.label',
            `<option value="all">${text('catalog.cardType.all')}</option>${typeOptions.join('')}`), state.cardType && state.cardType !== 'all')}
        </div>
      </aside>
      <div class="catalog-results">
      ${catalogFailed ? `<div role="alert"><p>${text('catalog.results.failed')}</p><button class="btn btn--outline" type="button" data-action="retry-catalog">${text('common.actions.retry')}</button></div>` : `
      <div class="catalog-active-filters" id="catalog-active-filters" role="group" ${attr('aria-label', 'catalog.filters.active')} ${hasFilters() ? '' : 'hidden'}>${activeFilterMarkup()}</div>
      <div class="catalog-results__toolbar">
        <span id="catalog-count" aria-live="polite" aria-atomic="true">${text('catalog.results.count', { count: result.total })}</span>
        <div class="catalog-range" id="catalog-range" tabindex="-1">${result.total ? text('catalog.results.range', result) : text('catalog.results.empty')}</div>
      </div>
      <div class="template-grid catalog-grid" id="catalog-grid">${cards}</div>
      <div id="catalog-pagination">${paginationMarkup(result, "catalog")}</div>
      ${seasonalShelf()}`}
      </div>
      </div>
    </div></section>`;
  }

  function templateDetail(template, { catalogReturn } = {}) {
    const version = template.versionId ? `&version=${encodeURIComponent(template.versionId)}` : "";
    return `<section class="detail-section"><div class="container">
      <div class="breadcrumb"><a href="${e(catalogReturn?.startsWith('/explore?') ? catalogReturn : '/explore')}" data-link>${icon("arrow-left", 17)} ${text("shell.footer.library")}</a></div>
      <div class="detail-grid"><div class="detail-info">
        <h1>${templateField(template, 'title')}</h1>
        <div class="detail-price-row"><div class="catalog-price-summary" data-price-tier="${templatePriceTier(template.price)}"><small>${text("catalog.price.label")}</small><strong>${templatePriceText(template.price)}</strong></div></div>
        <div class="detail-art">${artwork(template, "artwork--detail",{eager:true})}</div>
        <div class="detail-body">
        <p class="catalog-price-note">${text("catalog.price.scope")}</p>
        <div class="detail-start-actions">
          <a class="btn btn--dark" href="${e(templateCreateUrl(template))}" data-link data-template-create-cta>${text("catalog.detail.use")}</a>
          <button class="btn btn--outline" type="button" data-template-preview aria-haspopup="dialog">${text("catalog.detail.preview")} ${icon('eye', 17)}</button>
        </div>
        <p>${text('catalog.cardType.detail', { type: { format: 'message', key: `catalog.cardType.${templateCardType(template)}` } })}</p>
        <p>${personalizationText(template.personalization)}</p>
        <p class="detail-palette">${template.palette ? text(`templates.meta.palette.${template.palette}`) : ""}</p><p class="detail-subtitle">${templateField(template, 'subtitle')}</p>
        <p class="detail-meta">${text('catalog.detail.meta', { creator: template.creator, count: template.scenes })}</p>
        <div class="detail-secondary-actions">
          <div class="detail-favorite-row">${favoriteButton(template.id, "favorite-button--inline")}<span>${text("catalog.detail.favoriteHint")}</span></div>
          ${buttonLink(`/create/${encodeURIComponent(template.id)}?mode=layout${version}`, template.personalization?.layout === false ? text("catalog.detail.viewLayout") : text("catalog.detail.editLayout"), "detail-text-action", false)}
          <button type="button" class="btn detail-text-action" data-action="report-content" data-kind="template" data-id="${e(template.id)}">${text("catalog.detail.report")}</button>
        </div>
        </div></div>
      </div>
      ${templatePreviewDialog(template)}
    </div></section>`;
  }

  function favoritesPage() {
    const templates = state.templates.filter((item) =>
      state.favorites.has(item.id),
    );
    const pageData = paginateTemplates(templates, state.favoritePage);
    state.favoritePage = pageData.page;
    return `<section class="page-banner"><div class="container page-banner__inner">
      <span class="eyebrow">${text("catalog.saved.eyebrow")}</span><h1>${text("catalog.saved.title")} <em>${text("catalog.saved.emphasis")}</em></h1>
      <p>${text("catalog.saved.description")}</p>
    </div></section><section class="section"><div class="container">
      <div class="dashboard-heading"><h2>${text('catalog.saved.count', { count: templates.length })}</h2>${buttonLink("/explore", text("catalog.saved.explore"))}</div>
      ${templates.length
        ? `<p class="catalog-range" id="catalog-range" tabindex="-1">${text('catalog.results.range', pageData)}</p>
        <div class="template-grid">${pageData.items.map(templateCard).join("")}</div>${paginationMarkup(pageData, "favorites")}`
        : `<div class="empty-state empty-state--panel">${icon("heart", 36)}<h3>${text("catalog.saved.empty")}</h3>
        <p>${text("catalog.saved.emptyHelp")}</p>${buttonLink("/explore", text("catalog.saved.browse"))}</div>`
      }
    </div></section>`;
  }

  return {
    matchingTemplates,
    catalogResultMarkup,
    syncCatalogResults,
    explore,
    templateDetail,
    favoritesPage,
  };
}
