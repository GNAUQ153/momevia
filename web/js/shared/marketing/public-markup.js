import { escapeHtml } from '../locale.js';
import { canonicalMarkup } from '../markup-i18n.js';
import { icon } from '../icons.js';
import { createHomeMarkup } from './home-markup.js';
import { articlePage, footerOccasionColumn, occasionPage } from './occasion-markup.js';

const { text: staticText } = canonicalMarkup;
const { home, aboutPage } = createHomeMarkup({
  ...canonicalMarkup,
  buttonLink: (path, label) => `<a class="btn btn--dark" href="${path}" data-link>${label} ${icon('arrow-up-right', 17)}</a>`,
});

export function exploreShell(text, catalog = '') {
  return `<div data-explore-root><section class="design-sets-page"><div class="container wrap">
    <div class="landing-sale-host landing-sale-host--page" data-home-sale hidden></div>
    <header class="design-sets-page__header">
      <p class="design-sets-page__kicker">${text('designSets.kicker')}</p>
      <h1>${text('designSets.title')}</h1>
      <p class="design-sets-page__lead">${text('designSets.lead')}</p>
      <a class="landing-text-link" href="/design/new" data-link>${text('studio.space.hero.create')}</a>
      <a class="btn btn--outline" href="/studio/creator" data-explore-creator data-link hidden></a>
    </header>
    <div data-explore-content>${catalog}</div>
  </div></section></div>`;
}

export function publicBody(page, { text, translate } = canonicalMarkup) {
  if (page.style) return occasionPage(page, text, translate);
  if (page.article) return articlePage(page, text, translate);
  if (page.key === 'home') return home();
  if (page.key === 'about') return aboutPage();
  return exploreShell(staticText);
}

export function publicHeader({ text, translate } = canonicalMarkup) {
  return `<div class="container nav-inner">
    <a class="brand" href="/" data-link aria-label="${escapeHtml(translate('shell.nav.homeLabel'))}">
      <span class="brand-name">momevia<span class="brand-period">.</span></span>
    </a>
    <nav class="seo-fallback-nav">
      <a href="/explore" data-link>${text('shell.nav.explore')}</a>
      <a href="/about" data-link>${text('shell.nav.about')}</a>
    </nav>
  </div>`;
}

// Chân trang dựng sẵn cho trang SEO khi chưa có JS: chỉ cột link theo dịp; layout.js dựng lại đủ cột khi trang chạy.
export function publicFooter({ text } = canonicalMarkup) {
  return `<div class="container wrap"><div class="footer-grid">${footerOccasionColumn(text)}</div></div>`;
}

export function renderNotFound(text) {
  return `<section class="section"><div class="container">
    <div class="empty-state empty-state--panel">
      <h1>${text('system.error.title')}</h1>
      <p>${text('system.error.notFound')}</p>
      <a class="btn btn--dark" href="/" data-link>${text('common.actions.home')}</a>
    </div>
  </div></section>`;
}
