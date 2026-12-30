import { escapeHtml } from '../../core/api.js';
import { designSetUrl } from '../../core/design-set-url.js';
import { attr, currentLocale, onLocaleChange, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';

const gallerySize = 8;
const tetSetIds = ['60a4e904-6d3f-4e25-9e3b-0805407fe943', 'tet-homecoming'];

export function renderTetCollection() {
  return `<section class="tet-collection" aria-labelledby="tet-collection-title" data-tet-collection hidden>
    <div class="container wrap">
      <div class="tet-collection__header">
        <div>
          <h2 id="tet-collection-title">${text('home.tet.collection.title')}</h2>
          <p>${text('home.tet.collection.lead')}</p>
        </div>
      </div>
      <div class="tet-collection__carousel">
        <button type="button" data-tet-previous aria-controls="tet-collection-track" ${attr('aria-label', 'home.tet.collection.previous')}>${icon('material-chevron-left', 22)}</button>
        <div class="tet-collection__track" id="tet-collection-track"></div>
        <button type="button" data-tet-next aria-controls="tet-collection-track" ${attr('aria-label', 'home.tet.collection.next')}>${icon('material-chevron-right', 22)}</button>
      </div>
    </div>
  </section>`;
}

export async function mountTetCollection(section, catalog, signal) {
  if (!section) return;
  const result = await catalog;
  const sets = result?.sets ?? [];
  if (signal.aborted) return;
  const byId = new Map(sets.map(set => [set.id, set]));
  const selected = [
    ...tetSetIds.map(id => byId.get(id)).filter(Boolean),
    ...sets.filter(set => !tetSetIds.includes(set.id) && set.topics?.includes('tet')),
  ].slice(0, gallerySize);
  const [{ setPreviewSample }, { openCardPreview }, { CardView, fitCard }, { cardText }] = await Promise.all([
    import('../card-studio/preview.js'),
    import('../card-studio/preview-dialog.js'),
    import('../card-studio/render/card.js'),
    import('../card-studio/card-text.js'),
  ]);
  if (signal.aborted) return;

  const track = section.querySelector('.tet-collection__track');
  const previous = section.querySelector('[data-tet-previous]');
  const next = section.querySelector('[data-tet-next]');
  const sync = () => {
    previous.disabled = track.scrollLeft < 2;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
  };
  const move = direction => {
    const [first, second] = track.children;
    if (second) track.scrollBy({ left: direction * (second.offsetLeft - first.offsetLeft) });
  };
  previous.addEventListener('click', () => move(-1), { signal });
  next.addEventListener('click', () => move(1), { signal });
  track.addEventListener('scroll', sync, { signal, passive: true });
  const resize = new ResizeObserver(sync);
  resize.observe(track);

  const rotationDelay = 4500;
  const reducedMotion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let lastInteraction = 0;
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  }, { threshold: .5 });
  visibility.observe(section);
  section.addEventListener('pointerdown', () => {
    lastInteraction = Date.now();
  }, { signal, passive: true });
  const timer = setInterval(() => {
    if (!visible || section.ownerDocument.hidden || reducedMotion.matches ||
        section.matches(':hover, :focus-within') || Date.now() - lastInteraction < rotationDelay ||
        previous.disabled && next.disabled) return;
    if (next.disabled) track.scrollTo({ left: 0, behavior: 'instant' });
    else move(1);
  }, rotationDelay);

  let rendering;
  function render() {
    rendering?.abort();
    rendering = new AbortController();
    const lifetime = AbortSignal.any([signal, rendering.signal]);
    const offset = track.scrollLeft;
    track.innerHTML = selected.map(set => {
      const name = set.name?.[currentLocale()] || set.name?.vi || set.id;
      return `<article class="tet-collection__card">
        <div class="tet-collection__art" aria-hidden="true"></div>
        <h3>${escapeHtml(name)}</h3>
        <div class="tet-collection__actions">
          <a href="${designSetUrl(set.id)}" data-link>${text('designSets.use')}</a>
          <button type="button" aria-haspopup="dialog" ${attr('aria-label', 'catalog.detail.previewLabel', { title: name })}>${text('home.tet.collection.preview')}</button>
        </div>
      </article>`;
    }).join('') + '<div class="tet-collection__placeholder" aria-hidden="true"></div>'.repeat(gallerySize - selected.length);
    selected.forEach((set, index) => {
      const card = track.children[index];
      const use = card.querySelector('a');
      const art = card.querySelector('.tet-collection__art');
      const sample = setPreviewSample(set);
      const view = new CardView({ assetUrl: sample.assetUrl, thumbnail: true, text: element => cardText(sample.document, element) });
      const face = view.render(sample.document.cardStudio);
      art.inert = true;
      art.append(face);
      const fit = new ResizeObserver(([{ contentRect }]) => {
        if (!contentRect.width || !contentRect.height) return;
        fitCard(face, contentRect);
      });
      fit.observe(art);
      lifetime.addEventListener('abort', () => fit.disconnect(), { once: true });
      card.querySelector('button[aria-haspopup]').addEventListener('click', () => openCardPreview({
        ...setPreviewSample(set),
        signal: lifetime,
        catalogPreview: { name: card.querySelector('h3').textContent, onUse: () => use.click() },
      }), { signal: lifetime });
    });
    section.hidden = false;
    track.scrollTo({ left: offset, behavior: 'instant' });
    sync();
  }
  render();
  const clearLocale = onLocaleChange(render);
  signal.addEventListener('abort', () => {
    clearInterval(timer);
    visibility.disconnect();
    resize.disconnect();
    clearLocale();
  }, { once: true });
}