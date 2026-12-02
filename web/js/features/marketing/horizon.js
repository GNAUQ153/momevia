import { attr, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { designSetUrl } from '../../pages/design-sets.js';
import { seasonDateEvent, upcomingOccasions } from './season-theme.js';

// Giao diện "Horizon" của trang chủ: bầu trời theo mùa, dải chữ chạy và lịch dịp cuộn ngang.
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

function occasionFrame(occasion, index) {
  const label = `${occasion.date.slice(8)}.${occasion.date.slice(5, 7)}`;
  const countdown = occasion.days
    ? text('home.horizon.year.countdown', { count: occasion.days })
    : text('home.horizon.year.today');
  return `<li class="hz-frame" data-occasion="${occasion.id}">
    <div class="hz-frame__sky" aria-hidden="true"><span></span></div>
    <span class="hz-frame__index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
    <p class="hz-frame__date"><time datetime="${occasion.date}">${label}</time><span>${countdown}</span></p>
    <h3>${text(`home.horizon.year.${occasion.id}.name`)}</h3>
    <p class="hz-frame__line">${text(`home.horizon.year.${occasion.id}.line`)}</p>
    <a class="hz-frame__cta" href="${designSetUrl(occasion.set)}" data-link>${text('home.horizon.year.cta')} ${icon('arrow', 16)}</a>
  </li>`;
}

export function renderYearFrames(date = new Date()) {
  return upcomingOccasions(date).map(occasionFrame).join('');
}

/** Lịch dịp trong năm: cuộn dọc để trượt ngang trên desktop, vuốt ngang trên di động. */
export function renderHorizonYear() {
  return `<section class="hz-year" data-hz-year aria-labelledby="hz-year-title">
    <div class="hz-year__sticky">
      <div class="container wrap hz-year__heading">
        <div>
          <span class="hz-kicker">${text('home.horizon.year.kicker')}</span>
          <h2 id="hz-year-title">${text('home.horizon.year.title')} <em>${text('home.horizon.year.emphasis')}</em></h2>
          <p>${text('home.horizon.year.intro')}</p>
        </div>
        <div class="hz-year__controls">
          <button type="button" class="hz-year__button" data-hz-step="-1" ${attr('aria-label', 'home.horizon.year.previous')}>${icon('chevron', 20)}</button>
          <button type="button" class="hz-year__button" data-hz-step="1" ${attr('aria-label', 'home.horizon.year.next')}>${icon('chevron', 20)}</button>
        </div>
      </div>
      <div class="hz-year__viewport" data-hz-viewport tabindex="0" role="region" ${attr('aria-label', 'home.horizon.year.region')}>
        <ol class="hz-year__track" data-hz-track role="list">${renderYearFrames()}</ol>
      </div>
      <div class="hz-year__progress" aria-hidden="true"><span></span></div>
    </div>
  </section>`;
}

/**
 * Gắn chuyển động cho lịch dịp. Chế độ "pinned" (desktop, cho phép chuyển động): khối được ghim
 * và cuộn dọc đổi thành trượt ngang 1:1. Ngược lại dùng cuộn ngang gốc có scroll-snap.
 */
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
  const wide = view.matchMedia('(min-width: 960px) and (min-height: 620px)');
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  let distance = 0;
  let frame = 0;

  const pinned = () => section.dataset.hzMode === 'pinned';
  const frameWidth = () => track.firstElementChild?.getBoundingClientRect().width ?? viewport.clientWidth;

  function paint() {
    frame = 0;
    if (!pinned()) {
      const max = viewport.scrollWidth - viewport.clientWidth;
      section.style.setProperty('--hz-progress', String(max > 0 ? viewport.scrollLeft / max : 0));
      return;
    }
    const travel = section.offsetHeight - view.innerHeight;
    const progress = travel > 0 ? Math.min(1, Math.max(0, -section.getBoundingClientRect().top / travel)) : 0;
    track.style.transform = `translate3d(${-Math.round(progress * distance)}px, 0, 0)`;
    section.style.setProperty('--hz-progress', progress.toFixed(4));
  }
  const schedule = () => { if (!frame) frame = view.requestAnimationFrame(paint); };

  function layout() {
    const mode = wide.matches && !reduced.matches ? 'pinned' : 'swipe';
    section.dataset.hzMode = mode;
    track.style.transform = '';
    distance = mode === 'pinned' ? Math.max(0, track.scrollWidth - viewport.clientWidth) : 0;
    section.style.setProperty('--hz-distance', `${distance}px`);
    paint();
  }

  // Ở chế độ ghim, cuộn trang tới vị trí tương ứng thay vì cuộn ngang khung nhìn.
  function scrollToShift(shift) {
    const top = view.scrollY + section.getBoundingClientRect().top + Math.min(distance, Math.max(0, shift));
    view.scrollTo({ top, behavior: reduced.matches ? 'auto' : 'smooth' });
  }

  toggle?.addEventListener('click', () => {
    const paused = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.innerHTML = icon(paused ? 'play' : 'pause', 16);
    ticker.toggleAttribute('data-paused', paused);
  }, options);
  section.addEventListener('click', event => {
    const button = event.target.closest('[data-hz-step]');
    if (!button) return;
    const step = Number(button.dataset.hzStep) * frameWidth();
    if (pinned()) {
      const current = -new view.DOMMatrixReadOnly(view.getComputedStyle(track).transform).m41;
      scrollToShift(current + step);
    } else viewport.scrollBy({ left: step, behavior: reduced.matches ? 'auto' : 'smooth' });
  }, options);
  // Bàn phím: đưa dịp đang được focus vào khung nhìn khi khối đang ghim.
  track.addEventListener('focusin', event => {
    const item = event.target.closest('.hz-frame');
    if (!item || !pinned()) return;
    viewport.scrollLeft = 0;
    scrollToShift(item.offsetLeft - track.offsetLeft - 24);
  }, options);
  viewport.addEventListener('scroll', schedule, { ...options, passive: true });
  view.addEventListener('scroll', schedule, { ...options, passive: true });
  view.addEventListener('resize', layout, options);
  wide.addEventListener('change', layout, options);
  reduced.addEventListener('change', layout, options);
  // Sang ngày mới: tính lại số ngày còn lại và thứ tự các dịp.
  view.addEventListener(seasonDateEvent, () => {
    track.innerHTML = renderYearFrames();
    layout();
  }, options);
  layout();

  function dispose() {
    lifetime.abort();
    if (frame) view.cancelAnimationFrame(frame);
    signal?.removeEventListener('abort', dispose);
  }
  signal?.addEventListener('abort', dispose, { once: true });
  return dispose;
}
