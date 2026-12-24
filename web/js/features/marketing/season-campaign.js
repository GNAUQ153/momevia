import { attr, message, setText, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { vietnamDay } from '../catalog/seasonal.js';
import {
  activeSeason, adventDay, christmasCountdown, seasonCampaign, seasonCatalogUrl, seasonDateEvent,
  watchSeasonMotion,
} from './season-theme.js';

export { seasonCampaign };

export function renderSeasonBanner(date = new Date()) {
  const season = activeSeason(date);
  return `<div class="moments-season">
    <div class="festival-banner-copy">
      <a href="${seasonCatalogUrl(season, date)}" data-link data-season-link class="moments-season__link">${icon('sparkles', 18)}<span data-season-title>${text('moments.season.' + season)}</span></a>
      <span class="festival-countdown" data-season-countdown ${season === 'christmas' ? '' : 'hidden'}></span>
    </div>
  </div>`;
}

export function renderChristmasTree() {
  return `<button type="button" class="festival-tree" data-festival-tree aria-pressed="false" hidden
      ${attr('aria-label', 'festival.tree')} ${attr('title', 'festival.tree')}>
    <span class="festival-tree__art" aria-hidden="true"><i></i></span>
    <span>${text('festival.tree')}</span>
  </button>`;
}

export function renderAdvent() {
  return `<details class="festival-advent" data-festival-advent hidden>
    <summary>${icon('calendar', 19)} ${text('festival.advent.title')}</summary>
    <p>${text('festival.advent.intro')}</p>
    <div class="festival-advent__grid">${Array.from({ length: 24 }, (_, index) =>
      `<button type="button" data-advent-day="${index + 1}" ${attr('aria-label', 'festival.advent.door', { day: index + 1 })} aria-pressed="false" disabled>${index + 1}</button>`).join('')}</div>
    <p data-advent-result role="status"></p>
    <a data-link href="${seasonCatalogUrl('christmas')}">${text('festival.collection')}</a>
  </details>`;
}

export function mountSeasonCampaign(root, { signal } = {}) {
  const hero = root?.querySelector('[data-season-campaign], .moments-hero');
  if (!hero || signal?.aborted) return () => {};
  const doc = hero.ownerDocument;
  const view = doc.defaultView;
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const link = hero.querySelector('[data-season-link]');
  const title = hero.querySelector('[data-season-title]');
  const countdown = hero.querySelector('[data-season-countdown]');
  const tree = hero.querySelector('[data-festival-tree]');
  const advent = root.querySelector('[data-festival-advent]');
  // Thiếu cây thông hoặc lịch Advent (bố cục khác) thì bỏ qua thay vì làm hỏng cả trang chủ.
  if (!tree || !advent) return () => {};
  const doors = [...advent.querySelectorAll('[data-advent-day]')];
  let preferences;
  let visible = !view.IntersectionObserver;
  let layer;
  let loading;
  const compact = view.matchMedia('(max-width: 680px)');
  const canAnimate = () => preferences && !preferences.reduced &&
    !preferences.hidden && visible && hero.dataset.season !== 'everyday';

  function syncMotion() {
    if (!preferences) return;
    hero.dataset.seasonStill = String(!canAnimate());
    if (!canAnimate() || layer || loading) return;
    loading = import('./season-particles.js').then(({ createSeasonParticles }) => {
      if (lifetime.signal.aborted || !canAnimate()) return;
      layer = createSeasonParticles(doc, compact.matches);
      hero.prepend(layer);
    }).catch(() => {}).finally(() => { loading = null; });
  }

  function syncDate() {
    const now = new Date();
    const campaign = activeSeason(now, view);
    hero.dataset.season = campaign;
    // Nội dung theo mùa (tiêu đề hero, dải chữ chạy) đổi cùng lúc với giao diện.
    for (const node of root.querySelectorAll('[data-season-copy]'))
      setText(node, message(`home.horizon.${campaign}.${node.dataset.seasonCopy}`));
    if (!hero.hasAttribute('data-season-campaign')) {
      link.href = seasonCatalogUrl(campaign, now);
      setText(title, message('moments.season.' + campaign));
    }
    const christmas = campaign === 'christmas';
    countdown.hidden = tree.hidden = advent.hidden = !christmas;
    if (christmas) {
      const time = christmasCountdown(now);
      const day = adventDay(now);
      const year = vietnamDay(now).slice(0, 4);
      const count = time.days + time.hours + time.minutes;
      setText(countdown, message(count ? 'festival.countdown' : 'festival.arrived', count ? time : undefined));
      for (const door of doors) {
        const number = Number(door.dataset.adventDay);
        door.disabled = number > day;
        try {
          door.dataset.opened = String(view.localStorage.getItem(`momevia-advent-${year}-${number}`) === 'open');
        } catch { /* Vẫn có thể mở ô khi bộ nhớ bị chặn. */ }
      }
    }
    syncMotion();
  }

  tree.addEventListener('click', () => {
    tree.setAttribute('aria-pressed', String(tree.getAttribute('aria-pressed') !== 'true'));
  }, options);
  advent.addEventListener('click', event => {
    const door = event.target.closest('[data-advent-day]');
    if (!door || door.disabled) return;
    const day = Number(door.dataset.adventDay);
    const year = vietnamDay().slice(0, 4);
    try { view.localStorage.setItem(`momevia-advent-${year}-${day}`, 'open'); } catch { /* Chỉ giữ trong DOM. */ }
    for (const item of doors) item.setAttribute('aria-pressed', String(item === door));
    door.dataset.opened = 'true';
    setText(advent.querySelector('[data-advent-result]'), message('festival.advent.idea.' + ((day - 1) % 6 + 1), { day }));
  }, options);
  compact.addEventListener('change', () => {
    layer?.remove();
    layer = null;
    syncMotion();
  }, options);
  view.addEventListener(seasonDateEvent, syncDate, options);
  // Bản ghi cuối là trạng thái mới nhất khi trình duyệt gom nhiều bản ghi vào một lần gọi.
  const observer = view.IntersectionObserver ? new view.IntersectionObserver(entries => {
    visible = entries.at(-1)?.isIntersecting ?? true;
    syncMotion();
  }) : null;
  observer?.observe(hero);
  syncDate();
  watchSeasonMotion(view, value => { preferences = value; syncMotion(); }, options);
  const timer = view.setInterval(() => { if (!doc.hidden) syncDate(); }, 30000);
  function dispose() {
    lifetime.abort();
    view.clearInterval(timer);
    observer?.disconnect();
    layer?.remove();
    signal?.removeEventListener('abort', dispose);
  }
  signal?.addEventListener('abort', dispose, { once: true });
  return dispose;
}

export function mountSeasonSnow(section, signal) {
  if (!section || signal.aborted) return;
  const doc = section.ownerDocument;
  const view = doc.defaultView;
  const compact = view.matchMedia('(max-width: 680px)');
  let visible = !view.IntersectionObserver;
  let canAnimate = false;
  let layer;
  let loading;
  function sync() {
    section.toggleAttribute('data-snow-playing', visible && canAnimate);
    if (!visible || !canAnimate || layer || loading) return;
    loading = import('./season-particles.js').then(({ createSeasonParticles }) => {
      if (signal.aborted || !visible || !canAnimate) return;
      layer = createSeasonParticles(doc, compact.matches, { snowOnly: true });
      section.prepend(layer);
    }).catch(() => {}).finally(() => { loading = null; });
  }
  const observer = view.IntersectionObserver ? new view.IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting;
    sync();
  }) : null;
  observer?.observe(section);
  watchSeasonMotion(view, ({ reduced, hidden }) => {
    canAnimate = !reduced && !hidden;
    sync();
  }, { signal });
  signal.addEventListener('abort', () => {
    observer?.disconnect();
    layer?.remove();
  }, { once: true });
}
