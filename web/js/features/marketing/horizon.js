import { attr, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { mountCardWall } from './card-wall.js';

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

export function renderHorizonYear() {
  return `<section class="hz-year" id="hz-year-title" data-hz-year aria-labelledby="hz-wall-heading">
    <h2 class="hz-wall__heading" id="hz-wall-heading">${text('home.horizon.wall.title')}</h2>
    <div class="hz-wall" data-wall aria-busy="true"></div>
    <a class="hz-browse" href="/explore" data-link>${text('home.horizon.wall.browse')} ${icon('arrow-up-right', 19)}</a>
  </section>`;
}

export function mountHorizon(root, { signal, catalog }) {
  const section = root.querySelector('[data-hz-year]');
  if (!section || signal.aborted) return;
  const ticker = root.querySelector('.hz-ticker');
  const toggle = ticker?.querySelector('.hz-ticker__toggle');
  toggle?.addEventListener('click', () => {
    const paused = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.innerHTML = icon(paused ? 'play' : 'pause', 16);
    ticker.toggleAttribute('data-paused', paused);
  }, { signal });
  mountCardWall(section, signal, catalog);
}
