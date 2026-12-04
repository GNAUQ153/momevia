import { attr, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { seasonDateEvent, upcomingOccasions } from './season-theme.js';

// Giao diện "Horizon" của trang chủ: bầu trời theo mùa, dải chữ chạy và lịch dịp.
// Chỉ dùng HTML/CSS và CSSOM; không tải thư viện chuyển động bên ngoài.

/** Bầu trời, mặt trời/trăng và đường chân trời phía sau hero; thuần trang trí. */
export function renderHorizonSky() {
  return `<div class="hz-sky" aria-hidden="true">
    <span class="hz-sky__stars"></span>
    <span class="hz-sky__orb"></span>
    <span class="hz-sky__ridge hz-sky__ridge--far"></span>
    <span class="hz-sky__ridge hz-sky__ridge--near"></span>
    <span class="hz-sky__line"></span>
  </div>`;
}

/** Nội dung có thể đổi theo mùa mà không dựng lại trang (xem season-campaign.js). */
export function seasonCopy(season, field, tag = 'span', className = '') {
  const classes = className ? ` class="${className}"` : '';
  return `<${tag}${classes} data-season-copy="${field}">${text(`home.horizon.${season}.${field}`)}</${tag}>`;
}

/** Dải chữ chạy kiểu GenZ; bản sao thứ hai chỉ để nối vòng nên ẩn khỏi trình đọc màn hình. */
export function renderHorizonTicker(season) {
  const items = [1, 2, 3, 4].map(index => `<li>${seasonCopy(season, `ticker${index}`)}</li>`).join('');
  return `<section class="hz-ticker" ${attr('aria-label', 'home.horizon.tickerLabel')}>
    <div class="hz-ticker__track">
      <ul class="hz-ticker__list" role="list">${items}</ul>
      <ul class="hz-ticker__list" aria-hidden="true">${items}</ul>
    </div>
    <button type="button" class="hz-ticker__toggle" data-hz-ticker-toggle aria-pressed="false" ${attr('aria-label', 'home.horizon.tickerPause')}>${icon('pause', 16)}</button>
  </section>`;
}

const stickers = '/assets/card-studio/reference-stickers/';
const occasionArt = {
  christmas: ['/assets/card-studio/christmas-stickers/christmas-santa-with-tree.png'],
  newYear: [stickers + 'sheet-87-lunar-firework.webp'],
  tet: [stickers + 'sheet-88-yellow-blossom-branch.webp', stickers + 'sheet-88-red-lucky-envelopes.webp'],
  valentine: [stickers + 'sheet-73-paper-heart-wax-seal.webp'],
  womensDay: [stickers + 'sheet-77-pink-tulips-lilac-ribbon.webp'],
  midAutumn: [stickers + '07-red-lantern.webp'],
  vietnameseWomensDay: [stickers + 'sheet-77-cream-kraft-roses.webp'],
  teachersDay: ['/assets/event-cards/natural-v4/element-3d-notebook-thumbnail-cf4a96dc5de4.webp',
    stickers + 'sheet-77-small-kraft-sunflowers.webp'],
};

function occasionFrame(occasion) {
  const label = `${occasion.date.slice(8)}.${occasion.date.slice(5, 7)}`;
  const countdown = occasion.days
    ? text('home.horizon.year.countdown', { count: occasion.days })
    : text('home.horizon.year.today');
  return `<li class="hz-frame" data-occasion="${occasion.id}">
    <div class="hz-frame__face">
      <div class="hz-frame__surface">
        <p class="hz-frame__date"><time datetime="${occasion.date}">${label}</time><span>${countdown}</span></p>
        <h3>${text(`home.horizon.year.${occasion.id}.name`)}</h3>
        <p class="hz-frame__line">${text(`home.horizon.year.${occasion.id}.line`)}</p>
        <div class="hz-frame__art" aria-hidden="true">${occasionArt[occasion.id].map(src =>
          `<img src="${src}" alt="" loading="lazy" decoding="async" draggable="false">`).join('')}</div>
        <a class="hz-frame__cta" href="/design/new?type=${occasion.type ?? 'greeting'}" data-link>${text('home.horizon.year.cta')} ${icon('arrow', 16)}</a>
      </div>
    </div>
  </li>`;
}

export function renderYearFrames(date = new Date()) {
  return upcomingOccasions(date).map(occasionFrame).join('');
}

/** Lịch dịp trong năm: tự chuyển và hỗ trợ vuốt ngang. */
export function renderHorizonYear() {
  return `<section class="hz-year" data-hz-year aria-labelledby="hz-year-title">
    <div class="hz-year__body">
      <div class="container wrap hz-year__heading">
        <div>
          <span class="hz-kicker">${text('home.horizon.year.kicker')}</span>
          <h2 id="hz-year-title">${text('home.horizon.year.title')} <em>${text('home.horizon.year.emphasis')}</em></h2>
          <p>${text('home.horizon.year.intro')}</p>
        </div>
        <div class="hz-year__controls">
          <button type="button" class="hz-year__button" data-hz-step="-1" ${attr('aria-label', 'home.horizon.year.previous')}>${icon('chevron', 20)}</button>
          <button type="button" class="hz-year__button" data-hz-step="1" ${attr('aria-label', 'home.horizon.year.next')}>${icon('chevron', 20)}</button>
          <button type="button" class="hz-year__button hz-year__autoplay" data-hz-year-toggle hidden aria-pressed="false" ${attr('aria-label', 'home.horizon.year.pause')}>${icon('pause', 18)}</button>
        </div>
      </div>
      <div class="hz-year__viewport" data-hz-viewport tabindex="0" role="region" ${attr('aria-label', 'home.horizon.year.region')}>
        <ol class="hz-year__track" data-hz-track role="list">${renderYearFrames()}</ol>
      </div>
    </div>
  </section>`;
}

/** Gắn cuộn tự động và xếp thẻ theo bậc dựa trên vị trí cuộn. */
export function mountHorizon(root, { signal } = {}) {
  const section = root?.querySelector('[data-hz-year]');
  if (!section || signal?.aborted) return () => {};
  // Dải chữ chạy luôn có nút tạm dừng (WCAG 2.2.2), ngoài tùy chọn giảm chuyển động của hệ thống.
  const ticker = root.querySelector('.hz-ticker');
  const toggle = ticker?.querySelector('[data-hz-ticker-toggle]');
  const view = section.ownerDocument.defaultView;
  const viewport = section.querySelector('[data-hz-viewport]');
  const track = section.querySelector('[data-hz-track]');
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  const canPreview = view.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const rotationToggle = section.querySelector('[data-hz-year-toggle]');
  let cards;
  let faces;
  let count;
  let stride;
  let frame = 0;
  let rotationFrame = 0;
  let timer;
  let settleTimer;
  let visible = false;
  let hovered = false;
  let touching = false;
  let paused = false;
  let previewCard;
  let drag;

  function paint() {
    frame = 0;
    const position = viewport.scrollLeft / stride;
    faces.forEach((face, index) => {
      const step = Math.min(4, Math.max(0, index - position));
      const inset = Math.max(0, step - 1) * 9;
      face.style.transform = reduced.matches ? '' :
        `translate(${-inset}px, calc(var(--year-step-rise) * ${4 - step})) skewY(6deg) scale(${1 - step * .03})`;
    });
  }
  const schedule = () => { if (!frame) frame = view.requestAnimationFrame(paint); };

  function layout() {
    setPreview(null);
    stopRotation();
    const index = stride ? Math.round(viewport.scrollLeft / stride) : count;
    const [first, second] = cards;
    stride = Math.max(1, second.getBoundingClientRect().left - first.getBoundingClientRect().left);
    viewport.scrollTo({ left: index * stride, behavior: 'instant' });
    rotationToggle.hidden = reduced.matches;
    if (reduced.matches) viewport.removeAttribute('data-free-scroll');
    schedule();
    restartRotation();
  }

  function buildLoop() {
    const originals = Array.from(track.children);
    count = originals.length;
    const copy = card => {
      const clone = card.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      clone.querySelector('a').tabIndex = -1;
      return clone;
    };
    track.prepend(...originals.map(copy));
    track.append(...originals.map(copy));
    cards = Array.from(track.children);
    faces = cards.map(card => card.firstElementChild);
    track.style.setProperty('--year-front-layer', String(cards.length + 1));
    cards.forEach((card, index) => {
      card.style.setProperty('--year-layer', String(cards.length - index));
    });
    stride = 0;
    layout();
  }

  function normalizeLoop() {
    if (drag || touching || viewport.hasAttribute('data-free-scroll')) return;
    const index = Math.round(viewport.scrollLeft / stride);
    if (index < count || index >= 2 * count) {
      viewport.scrollTo({ left: (count + index % count) * stride, behavior: 'instant' });
      schedule();
    }
  }

  function move(step, instant = false) {
    setPreview(null);
    stopRotation();
    normalizeLoop();
    const index = Math.round(viewport.scrollLeft / stride);
    viewport.removeAttribute('data-free-scroll');
    viewport.scrollTo({
      left: (index + step) * stride,
      behavior: instant || reduced.matches ? 'instant' : 'smooth',
    });
  }

  function stopRotation() {
    view.clearTimeout(timer);
    view.cancelAnimationFrame(rotationFrame);
    rotationFrame = 0;
  }

  function setPreview(card) {
    if (card === previewCard) return;
    previewCard?.removeAttribute('data-year-preview');
    previewCard = card;
    previewCard?.setAttribute('data-year-preview', '');
    restartRotation();
  }

  function restartRotation() {
    view.clearTimeout(timer);
    if (!visible || paused || previewCard || touching || drag || reduced.matches ||
        section.ownerDocument.hidden || viewport.matches(':focus-within') ||
        section.querySelector('[data-hz-step]:focus-visible')) {
      stopRotation();
      return;
    }
    if (!rotationFrame) timer = view.setTimeout(startRotation, 1000);
  }

  function startRotation() {
    view.clearTimeout(settleTimer);
    viewport.setAttribute('data-free-scroll', '');
    if (frame) view.cancelAnimationFrame(frame);
    let position = viewport.scrollLeft / stride;
    let previousTime;
    let speed = hovered ? .24 : 1;
    function advance(time) {
      if (previousTime !== undefined) {
        const elapsed = Math.min(50, time - previousTime);
        const targetSpeed = hovered ? .24 : 1;
        speed += (targetSpeed - speed) * (elapsed / 150);
        position += elapsed * speed / 2400;
      }
      previousTime = time;
      position = count + ((position % count + count) % count);
      viewport.scrollLeft = position * stride;
      paint();
      rotationFrame = view.requestAnimationFrame(advance);
    }
    rotationFrame = view.requestAnimationFrame(advance);
  }

  const observer = new view.IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= .45;
    restartRotation();
  }, { threshold: .45 });
  observer.observe(viewport);

  toggle?.addEventListener('click', () => {
    const paused = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.innerHTML = icon(paused ? 'play' : 'pause', 16);
    ticker.toggleAttribute('data-paused', paused);
  }, options);
  section.addEventListener('click', event => {
    const button = event.target.closest('[data-hz-step]');
    if (!button) return;
    move(Number(button.dataset.hzStep), event.detail === 0);
    restartRotation();
  }, options);
  rotationToggle.addEventListener('click', () => {
    paused = !paused;
    rotationToggle.setAttribute('aria-pressed', String(paused));
    rotationToggle.innerHTML = icon(paused ? 'play' : 'pause', 18);
    restartRotation();
  }, options);
  viewport.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1, true);
  }, options);
  track.addEventListener('focusin', event => {
    const item = event.target.closest('.hz-frame');
    if (item && event.target.matches(':focus-visible')) {
      viewport.scrollTo({ left: cards.indexOf(item) * stride, behavior: 'instant' });
    }
  }, options);
  section.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') hovered = true;
    restartRotation();
  }, options);
  section.addEventListener('pointerleave', () => {
    hovered = false;
    restartRotation();
  }, options);
  viewport.addEventListener('pointerleave', () => setPreview(null), options);
  canPreview.addEventListener('change', () => setPreview(null), options);
  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') {
      touching = true;
    } else if (event.button === 0) {
      drag = { id: event.pointerId, start: event.clientX, left: viewport.scrollLeft, moved: false };
    }
    restartRotation();
  }, options);
  viewport.addEventListener('pointermove', event => {
    if (!drag && event.pointerType !== 'touch' && canPreview.matches) {
      const card = event.target.closest('.hz-frame__surface')?.closest('.hz-frame');
      if (card) setPreview(card);
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const delta = event.clientX - drag.start;
    if (!drag.moved && Math.abs(delta) < 8) return;
    if (!drag.moved) {
      drag.moved = true;
      setPreview(null);
      viewport.setPointerCapture(event.pointerId);
      viewport.setAttribute('data-dragging', '');
    }
    viewport.scrollLeft = drag.left - delta;
  }, options);
  function endPointer(event) {
    if (event.pointerType === 'touch') touching = false;
    if (drag?.id === event.pointerId) {
      if (drag.moved) {
        const left = Math.round(viewport.scrollLeft / stride) * stride;
        viewport.removeAttribute('data-dragging');
        viewport.scrollTo({ left, behavior: reduced.matches ? 'instant' : 'smooth' });
      }
      drag = undefined;
    }
    restartRotation();
  }
  view.addEventListener('pointerup', endPointer, options);
  view.addEventListener('pointercancel', endPointer, options);
  section.addEventListener('focusin', restartRotation, options);
  section.addEventListener('focusout', () => view.queueMicrotask(() => {
    if (!lifetime.signal.aborted) restartRotation();
  }), options);
  section.ownerDocument.addEventListener('visibilitychange', restartRotation, options);
  viewport.addEventListener('scroll', () => {
    if (rotationFrame) return;
    schedule();
    view.clearTimeout(settleTimer);
    settleTimer = view.setTimeout(normalizeLoop, 140);
    restartRotation();
  }, { ...options, passive: true });
  viewport.addEventListener('wheel', event => {
    if (event.deltaX !== 0 || event.shiftKey) {
      setPreview(null);
      stopRotation();
      restartRotation();
    }
  }, { ...options, passive: true });
  view.addEventListener('resize', layout, options);
  reduced.addEventListener('change', layout, options);
  // Sang ngày mới: tính lại số ngày còn lại và thứ tự các dịp.
  view.addEventListener(seasonDateEvent, () => {
    track.innerHTML = renderYearFrames();
    buildLoop();
  }, options);
  buildLoop();

  function dispose() {
    lifetime.abort();
    observer.disconnect();
    stopRotation();
    view.clearTimeout(settleTimer);
    if (frame) view.cancelAnimationFrame(frame);
    signal?.removeEventListener('abort', dispose);
  }
  signal?.addEventListener('abort', dispose, { once: true });
  return dispose;
}
