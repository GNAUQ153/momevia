import {isInSeason,vietnamDay} from '../catalog/seasonal.js';
import {prioritizeTemplates} from '../../shared/template-order.js';
import { message, setText } from '../../core/i18n.js';
import {loadCoverImage} from '../../core/cover-loading.js';
import {marketingConnection,marketingShouldShowStatic} from './motion-preferences.js';

import { ORIGINAL_IDS } from '../../shared/canvas/originals-data.js';

export function selectFeaturedTemplates(templates,day=vietnamDay()) {
  // Chỉ dùng bản ghi do API trả về, giữ nguyên giá và phiên bản được duyệt.
  const launch = ORIGINAL_IDS.flatMap(id => {
    const template = templates.find(item => item.id === id && (item.systemOwned === true || item.creatorId === "system") && !item.versionId && !item.creatorDesignId);
    return template ? [template] : [];
  });
  if (launch.length) return launch;
  const seen=new Set();
  return prioritizeTemplates(templates.slice().sort((a,b)=>Number(isInSeason(b,day))-Number(isInSeason(a,day))||Number(Boolean(b.featured))-Number(Boolean(a.featured))))
    .filter(template=>{if(seen.has(template.id))return false;seen.add(template.id);return true;}).slice(0,15);
}

export function mountFeaturedCarousel(host) {
  const root = host.querySelector('[data-featured-carousel]');
  if (!root) return { dispose() {} };
  const viewport = root.querySelector('[data-featured-viewport]');
  const track = root.querySelector('[data-featured-track]');
  const previous = root.querySelector('[data-featured-previous]');
  const next = root.querySelector('[data-featured-next]');
  const status = root.querySelector('[data-featured-status]');
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const reducedData = matchMedia('(prefers-reduced-data: reduce)');
  const connection = marketingConnection(globalThis.navigator);
  let timer = null, animation = null, backwardsCard = null, moveKind = null;
  let queued = 0, visible = false, pressed = false, disposed = false, generation = 0;
  let start = 0, count = 3, width = 0;
  const cards = () => [...track.children];
  const focused = () => Boolean(root.querySelector(':focus-visible'));
  const canMove = () => !disposed && track.children.length > count;
  const staticMode = () => marketingShouldShowStatic({
    reducedMotion: reduce.matches, reducedData: reducedData.matches, saveData: connection?.saveData,
  });
  function allowed() {
    return canMove() && visible && !document.hidden && !pressed && !focused() &&
      !root.closest('[data-home-construction-running]') && !document.querySelector('dialog[open]') &&
      !document.getElementById('modal-root')?.hasChildNodes() && !staticMode();
  }

  function setWindow() {
    const all = cards();
    all.forEach((card, index) => {
      card.inert = index >= count;
      card.setAttribute('aria-hidden', String(index >= count));
    });
    root.dataset.featuredStart = String(start);
    root.dataset.featuredVisible = String(count);
    root.dataset.featuredWindow = all.slice(0, count).map(card => card.dataset.templateId).join(',');
  }

  async function preload(card, explicit = false) {
    if (!card || (!explicit && !allowed())) return;
    await Promise.all([...card.querySelectorAll('img')].map(async img => {
      if (img.hasAttribute('data-cover-lazy')) loadCoverImage(img);
      img.loading = 'eager';
      img.fetchPriority = 'low';
      try { await img.decode(); } catch { /* Giữ thẻ và ảnh dự phòng khi không giải mã được ảnh bìa. */ }
    }));
  }

  function stopTimer() {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }
  function cancelMove() {
    ++generation;
    animation?.cancel();
    if (backwardsCard) track.append(backwardsCard);
    backwardsCard = animation = moveKind = null;
    queued = 0;
    root.dataset.featuredPhase = 'idle';
  }
  function sync() {
    if (disposed) return;
    const running = allowed() && moveKind !== 'manual';
    root.dataset.featuredRunning = String(running);
    if (!running) {
      stopTimer();
      if (moveKind === 'auto') animation?.pause();
      return;
    }
    if (animation?.playState === 'paused') animation.play();
    if (timer === null) timer = setInterval(() => { void move(1); }, 5000);
  }

  function commitMove(direction, manual) {
    if (direction > 0) track.append(track.firstElementChild);
    else if (!backwardsCard) track.prepend(track.lastElementChild);
    backwardsCard = null;
    const total = track.children.length;
    start = (start + direction + total) % total;
    setWindow();
    if (manual && status) setText(status, message('home.featured.position', { position: start + 1, total }));
  }

  async function move(direction, manual = false) {
    if (!canMove() || (!manual && (moveKind || !allowed()))) return;
    if (manual && moveKind === 'manual') {
      queued = direction;
      return;
    }
    if (manual) {
      stopTimer();
      if (moveKind) cancelMove();
    }
    moveKind = manual ? 'manual' : 'auto';
    if (manual) sync();
    const request = ++generation;
    try {
      const all = cards();
      const incoming = direction > 0 ? all[count] : all.at(-1);
      if (manual) void preload(incoming, true);
      else await preload(incoming);
      if (request !== generation || (!manual && !allowed())) return;
      if (staticMode() || !track.animate) {
        commitMove(direction, manual);
        return;
      }
      const step = all[1].offsetLeft - all[0].offsetLeft;
      const resting = 'translateX(0)';
      const shifted = `translateX(-${step}px)`;
      if (direction < 0) {
        // Đặt thẻ trước vào ngoài khung để trượt phải. Nếu dừng, trả thẻ về cuối.
        backwardsCard = incoming;
        track.prepend(backwardsCard);
      }
      root.dataset.featuredPhase = 'sliding';
      const motion = animation = track.animate(
        (direction > 0 ? [resting, shifted] : [shifted, resting]).map(transform => ({ transform })),
        { duration: manual ? 430 : 650, easing: 'cubic-bezier(.22,.68,.2,1)', fill: 'forwards' },
      );
      await motion.finished;
      if (request !== generation || disposed) return;
      commitMove(direction, manual);
      animation = null;
      motion.cancel();
      void preload(cards()[count]);
    } catch {
      if (request === generation) cancelMove();
    } finally {
      if (request === generation) {
        moveKind = null;
        root.dataset.featuredPhase = 'idle';
        const direction = queued;
        queued = 0;
        if (direction) void move(direction, true);
        else sync();
      } else if (!moveKind) sync();
    }
  }

  function measure() {
    if (disposed) return;
    const columns = Math.min(Number(getComputedStyle(root).getPropertyValue('--featured-columns')) || 3, cards().length);
    if (width === viewport.clientWidth && count === columns) return;
    cancelMove();
    count = columns;
    const navigable = canMove();
    root.dataset.featuredNavigable = String(navigable);
    if (previous) previous.hidden = !navigable;
    if (next) next.hidden = !navigable;
    width = viewport.clientWidth;
    setWindow();
    sync();
  }

  previous?.addEventListener('click', () => { void move(-1, true); }, options);
  next?.addEventListener('click', () => { void move(1, true); }, options);
  root.addEventListener('focusin', () => {
    if (focused() && moveKind === 'auto') cancelMove();
    sync();
  }, options);
  root.addEventListener('focusout', () => queueMicrotask(sync), options);
  root.addEventListener('pointerdown', () => { pressed = true; sync(); }, options);
  for (const name of ['pointerup', 'pointercancel']) {
    document.addEventListener(name, () => { pressed = false; sync(); }, options);
  }
  document.addEventListener('visibilitychange', sync, options);
  const syncPreference = () => { cancelMove(); setWindow(); sync(); };
  for (const preference of [reduce, reducedData]) preference.addEventListener('change', syncPreference, options);
  connection?.addEventListener?.('change', syncPreference, options);

  const resize = new ResizeObserver(measure);
  resize.observe(viewport);
  const intersection = new IntersectionObserver(entries => {
    if (disposed || !entries.length) return;
    visible = entries[0].isIntersecting && entries[0].intersectionRatio >= .15;
    if (allowed()) void preload(cards()[count]);
    sync();
  }, { threshold: [0, .15] });
  intersection.observe(viewport);
  const dialogs = new MutationObserver(sync);
  const main = root.closest('main');
  if (main) dialogs.observe(main, { subtree: true, attributes: true, attributeFilter: ['open'] });
  main?.addEventListener('home-construction:complete', sync, options);
  const modal = document.getElementById('modal-root');
  if (modal) dialogs.observe(modal, { subtree: true, childList: true });
  measure();
  setWindow();
  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      lifetime.abort();
      stopTimer();
      cancelMove();
      root.dataset.featuredRunning = 'false';
      resize.disconnect();
      intersection.disconnect();
      dialogs.disconnect();
    },
  };
}
