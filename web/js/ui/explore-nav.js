import { text } from '../core/i18n.js';
import { canonicalText } from '../shared/locale.js';
import { icon } from './icons.js';

const occasions = [
  ['birthday', 'gift'], ['wedding', 'heart'], ['christmas', 'sparkles'],
  ['graduation', 'star'], ['meetup', 'calendar'],
];

export function exploreToggle(target, active) {
  return `<button class="explore-nav__toggle${active ? ' is-active' : ''}" type="button" data-explore-toggle aria-expanded="false" aria-controls="${target}"><span>${text('shell.nav.explore')}</span></button>`;
}

export function explorePanel(id) {
  const occasionLinks = occasions.map(([occasion, symbol]) => {
    const key = 'templates.meta.category.' + occasion;
    return `<li><a href="/explore?occasion=${encodeURIComponent(canonicalText(key))}" data-link>
      <span class="explore-nav__icon">${icon(symbol, 17)}</span>${text(key)}
    </a></li>`;
  }).join('');
  return `<div class="explore-nav__panel" id="${id}" data-explore-panel hidden>
    <div class="explore-nav__body">
      <div class="explore-nav__groups">
        <div>
          <h2>${text('shell.explore.occasions')}</h2>
          <ul role="list">${occasionLinks}</ul>
        </div>
        <div>
          <h2>${text('catalog.cardType.label')}</h2>
          <ul role="list">
            <li><a href="/explore?cardType=invitation" data-link><span class="explore-nav__icon">${icon('mail', 17)}</span>${text('catalog.cardType.invitation')}</a></li>
            <li><a href="/explore?cardType=greeting" data-link><span class="explore-nav__icon">${icon('heart', 17)}</span>${text('catalog.cardType.greeting')}</a></li>
            <li><a href="/explore" data-link><span class="explore-nav__icon">${icon('layers', 17)}</span>${text('shell.explore.all')}</a></li>
          </ul>
        </div>
      </div>
      <a class="explore-nav__feature" href="/design/new" data-link>
        <span class="explore-nav__feature-art" aria-hidden="true">${icon('gift', 38)}</span>
        <span><strong>${text('shell.explore.create')}</strong><small>${text('shell.explore.createHint')}</small></span>
        ${icon('arrow-up-right', 19)}
      </a>
    </div>
  </div>`;
}

export function mountExploreMenu(header) {
  const doc = header.ownerDocument;
  const desktop = doc.defaultView.matchMedia('(min-width: 1151px)');
  const active = () => header.querySelector('[data-explore-toggle][aria-expanded="true"]');
  const panelFor = toggle => doc.getElementById(toggle.getAttribute('aria-controls'));
  let hoveredToggle;

  function setOpen(toggle, open, focus = false) {
    const panel = panelFor(toggle);
    if (!panel) return;
    if (hoveredToggle === toggle && (!open || focus)) hoveredToggle = undefined;
    toggle.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    if (focus) (open ? panel.querySelector('a') : toggle)?.focus();
  }

  function closeHoverMenu() {
    if (!hoveredToggle?.isConnected) {
      hoveredToggle = undefined;
      return;
    }
    if (!panelFor(hoveredToggle)?.contains(doc.activeElement)) setOpen(hoveredToggle, false);
  }

  header.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse' || !desktop.matches) return;
    const toggle = event.target.closest('.nav-links [data-explore-toggle]');
    if (toggle) {
      const previous = active();
      if (toggle.contains(event.relatedTarget) || toggle === previous) return;
      if (previous) setOpen(previous, false);
      setOpen(toggle, true);
      hoveredToggle = toggle;
    } else if (!event.target.closest('[data-explore-panel]') && event.target.closest('a, button, select')) {
      closeHoverMenu();
    }
  });
  // Khoảng trống giữa chữ và menu cùng nằm trong header, nên di chuột qua đó vẫn giữ menu mở.
  header.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') closeHoverMenu();
  });

  doc.addEventListener('click', event => {
    const previous = active();
    const toggle = event.target.closest('[data-explore-toggle]');
    if (toggle && header.contains(toggle)) {
      if (previous && previous !== toggle) setOpen(previous, false);
      if (previous === toggle && hoveredToggle === toggle) {
        if (event.detail === 0) setOpen(toggle, true, true);
        return;
      }
      setOpen(toggle, previous !== toggle, previous !== toggle && event.detail === 0);
      return;
    }
    if (previous && (!event.target.closest('[data-explore-panel]') || event.target.closest('a[data-link]'))) {
      setOpen(previous, false);
    }
  });
  doc.addEventListener('keydown', event => {
    const toggle = active();
    if (event.key !== 'Escape' || !toggle || doc.querySelector('dialog[open], #modal-root .dialog')) return;
    event.preventDefault();
    const returnFocus = hoveredToggle !== toggle || panelFor(toggle)?.contains(doc.activeElement);
    setOpen(toggle, false, returnFocus);
  });
  desktop.addEventListener('change', () => {
    const toggle = active();
    if (toggle) setOpen(toggle, false);
  });
}
