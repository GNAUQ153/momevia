import { currentLocale, onLocaleChange } from '../../core/i18n.js';
import { designSetUrl, editDesignSetUrl } from '../../core/design-set-url.js';
import { mountOccasionMotion } from './occasion-motion.js';

const featuredByOccasion = {
  birthday: [
    'y2k-starlight', 'birthday-cherry-cake', 'birthday-photo-keepsake', 'birthday-disco-ticket',
    'birthday-balloon-post', 'birthday-editorial', 'birthday-dinner-bouquet', 'birthday-candlelight',
  ],
  graduation: [
    'grad-tassel', 'grad-yearbook', 'graduation-editorial', 'grad-compass',
    'grad-family', 'grad-front-row', 'grad-afterparty', 'graduation-keepsake',
  ],
  christmas: [
    'christmas-classic', 'christmas-snowglobe', 'christmas-ribbon-post', 'christmas-sleigh-editorial',
    'christmas-photo-album', 'christmas-santa-garden', 'christmas-starlight-bear', 'christmas-tree-ticket',
  ],
  meetup: [
    'editorial-noir', 'mid-autumn-table', 'cherry-post', 'new-year-ticket',
    'tet-homecoming', 'meetup-rooftop-garden', 'meetup-coffee-afterparty', 'meetup-garden-keepsake',
  ],
  anniversary: [
    'anniversary-ivory', 'anniversary-ring-post', 'valentine-post', 'anniversary-garden',
    'anniversary-swans', 'anniversary-evening', 'anniversary-velvet', 'anniversary-tea',
  ],
  other: [
    'tet-homecoming', 'march-bouquet', 'october-flower-cart', 'teachers-keepsake',
    'new-year-ticket', 'mid-autumn-table', 'valentine-post', 'cherry-post',
  ],
};

const topicsByOccasion = {
  anniversary: ['wedding', 'cutout-romance'],
  other: ['cutout-vietnam', 'cutout-flowers', 'cutout-romance'],
};

function setsForOccasion(sets, occasion) {
  const featured = featuredByOccasion[occasion];
  const topics = topicsByOccasion[occasion] ?? [occasion];
  const byId = new Map(sets.map(set => [set.id, set]));
  return [
    ...featured.map(id => byId.get(id)).filter(Boolean),
    ...sets.filter(set => !featured.includes(set.id) && set.topics.some(topic => topics.includes(topic))),
  ].slice(0, 8);
}

export function mountOccasionCards(root, signal, catalog, { editCatalog = false } = {}) {
  const section = root.querySelector('[data-occasions]');
  if (!section) return;
  const compact = matchMedia('(max-width: 720px), (hover: none), (pointer: coarse)');
  const refreshMotion = mountOccasionMotion(section.querySelector('.landing-occasions__list'), compact, signal);
  let modules;
  async function render(row) {
    const art = row.querySelector('.landing-occasion__art');
    if (art.dataset.cardPreview) return;
    art.dataset.cardPreview = 'loading';
    try {
      const [published, edit] = await Promise.all([catalog, editCatalog]);
      const sets = setsForOccasion(published?.sets ?? [], row.dataset.occasion);
      if (signal.aborted) return;
      if (sets.length) {
        modules ??= Promise.all([
          import('../card-studio/preview.js'),
          import('../card-studio/render/card.js'),
          import('../card-studio/card-text.js'),
        ]);
        const [{ setPreviewSample }, { CardView }, { cardText }] = await modules;
        if (signal.aborted) return;
        const middle = Math.ceil(sets.length / 2);
        const groups = [sets.slice(0, middle), sets.slice(middle)].map(entries => {
          const group = root.ownerDocument.createElement('span');
          group.className = 'landing-occasion__side';
          for (const set of entries) {
            const holder = root.ownerDocument.createElement('a');
            const name = set.name[currentLocale()];
            holder.className = 'occasion-card';
            holder.href = (edit ? editDesignSetUrl : designSetUrl)(set.id);
            holder.dataset.link = '';
            holder.dataset.designSetName = name;
            holder.setAttribute('aria-label', name);
            const { document, assetUrl } = setPreviewSample(set);
            const view = new CardView({ assetUrl, text: element => cardText(document, element), thumbnail: true });
            const face = view.render(document.cardStudio);
            face.setAttribute('aria-hidden', 'true');
            holder.append(face);
            group.append(holder);
          }
          return group;
        });
        art.replaceChildren(...groups);
        art.removeAttribute('aria-hidden');
      }
      art.dataset.cardPreview = 'ready';
      refreshMotion();
    } catch {
      delete art.dataset.cardPreview;
    }
  }
  const activate = event => {
    if (compact.matches && !event.target.closest('.landing-occasion__preview')) return;
    const row = event.target.closest('[data-occasion]');
    if (!row) return;
    if (event.type === 'pointerover' && event.target.closest('.landing-occasion') && !row.hasAttribute('data-occasion-focus')) {
      section.querySelector('[data-occasion-focus]')?.removeAttribute('data-occasion-focus');
    }
    void render(row);
  };
  // occasionselect: dịp được chọn tự động khi lướt trang trên mobile/tablet.
  for (const type of ['pointerover', 'click', 'occasionselect']) section.addEventListener(type, activate, { signal });
  section.addEventListener('focusin', event => {
    const row = event.target.closest('[data-occasion]');
    if (row && !compact.matches && event.target.matches(':focus-visible')) row.setAttribute('data-occasion-focus', '');
    activate(event);
  }, { signal });
  section.addEventListener('focusout', event => {
    const row = event.target.closest('[data-occasion]');
    const next = event.relatedTarget;
    // Keep the card focusable for the create dialog's focus restoration on close.
    if (row && !row.contains(next) && !next?.closest?.('dialog.create-dialog')) {
      row.removeAttribute('data-occasion-focus');
    }
  }, { signal });
  const view = section.ownerDocument.defaultView;
  let nearby = !view.IntersectionObserver;
  const syncCompactPreview = () => {
    if (!compact.matches || !nearby) return;
    section.querySelector('[data-occasion-focus]')?.removeAttribute('data-occasion-focus');
    const row = section.querySelector('.landing-occasion__preview[aria-pressed="true"]')?.parentElement;
    if (row) void render(row);
  };
  const stopLocale = onLocaleChange(() => {
    for (const art of section.querySelectorAll('.landing-occasion__art[data-card-preview="ready"]')) {
      delete art.dataset.cardPreview;
      void render(art.parentElement);
    }
  });
  signal.addEventListener('abort', stopLocale, { once: true });
  compact.addEventListener('change', syncCompactPreview, { signal });
  if (!nearby) {
    const observer = new view.IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      nearby = true;
      observer.disconnect();
      syncCompactPreview();
    }, { rootMargin: '160px' });
    observer.observe(section);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  }
  syncCompactPreview();
}
