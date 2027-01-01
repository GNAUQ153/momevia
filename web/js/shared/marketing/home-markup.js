import { renderAboutPage } from './about-markup.js';
import { icon } from '../icons.js';
import { renderOccasions, renderPurposeShowcase } from './home-sections.js';

export const homeHeroImage = '/assets/tet-header/drum.webp';
const homeGoatImage = {
  src: '/assets/tet-hero-goat-800.webp',
  srcset: [360, 520, 800, 1100].map(width => `/assets/tet-hero-goat-${width}.webp ${width}w`).join(', '),
  sizes: '(max-width: 760px) 60vw, 34vw',
};

function renderTetCollection({ text, attr }) {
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

function renderInteractiveDemo({ text, attr }) {
  return `<section class="landing-section landing-interactive" aria-labelledby="home-interactive-title" data-home-interactive>
    <div class="container wrap landing-interactive__layout">
      <div class="landing-interactive__copy" data-mkt-reveal>
        <div class="landing-heading">
          <h2 id="home-interactive-title">${text('home.interactive.title')}</h2>
          <p>${text('home.interactive.lead')}</p>
        </div>
        <ul class="landing-interactive__features" role="list">
          ${[['mail', 'envelope'], ['music', 'music'], ['image', 'media'], ['gift', 'gift']].map(([symbol, key]) =>
            `<li>${icon(symbol, 18)} <span>${text(`home.interactive.${key}`)}</span></li>`).join('')}
        </ul>
        <button class="landing-button landing-button--primary" type="button" data-home-create aria-haspopup="dialog" disabled>
          ${text('home.interactive.create')} ${icon('arrow-up-right', 17)}
        </button>
      </div>
      <div class="landing-interactive__demo" role="group" ${attr('aria-label', 'home.interactive.demoLabel')}>
        <div class="landing-interactive__stage">
          <div class="landing-interactive__player" id="home-interactive-player" data-interactive-player hidden></div>
          <div class="landing-interactive__loader" data-interactive-loader>
            <button type="button" class="landing-button landing-button--secondary" data-interactive-load>${text('home.interactive.open')}</button>
            <p role="status" data-interactive-status></p>
          </div>
        </div>
        <div class="landing-interactive__toolbar">
          <button class="landing-interactive__reset" type="button" data-interactive-reset aria-controls="home-interactive-player" disabled>
            ${icon('rotate-ccw', 16)} ${text('home.interactive.reset')}
          </button>
        </div>
      </div>
    </div>
  </section>`;
}

export function createHomeMarkup({ text, attr, translate }) {
  function hero() {
    return `<section class="landing-hero tet-hero" aria-labelledby="home-title" data-enter>
      <div class="container wrap landing-hero__layout tet-hero__layout">
        <div class="landing-sale-host" data-home-sale hidden></div>
        <p class="landing-kicker tet-hero__kicker">${text('home.tet.label')}</p>
        <h1 id="home-title">${text('home.tet.title')}</h1>
        <p class="tet-hero__lead">${text('home.tet.lead')}</p>
        <div class="tet-hero__art" data-tet-hero-stage>
          <div class="tet-hero__sky" aria-hidden="true">
            ${Array.from({ length: 6 }, () => '<span class="tet-hero__cloud"></span>').join('')}
            ${'<span class="tet-hero__lac"></span>'.repeat(4)}
          </div>
          <img class="tet-hero__drum" src="${homeHeroImage}" fetchpriority="high" alt="" width="640" height="640" decoding="async" />
          <div class="tet-hero__product cs-player" data-tet-hero-product hidden></div>
          <img class="tet-hero__goat" hidden src="${homeGoatImage.src}" srcset="${homeGoatImage.srcset}" sizes="${homeGoatImage.sizes}" alt="" width="800" height="827" fetchpriority="low" decoding="async" />
          <button type="button" class="tet-hero__open" data-tet-open hidden>${text('home.tet.open')}</button>
        </div>
        <div class="landing-actions tet-hero__actions" data-home-actions>
          <button type="button" class="landing-button tet-frame-button" data-home-create data-home-create-set="tet-homecoming" aria-haspopup="dialog" disabled>${text('home.landing.create')}</button>
          <a class="landing-button tet-frame-button tet-frame-button--outline" href="/explore" data-link data-home-explore>${text('home.tet.explore')}</a>
        </div>
        <ul class="landing-proof tet-hero__proof" role="list">
          <li>${icon('check', 15)} ${text('home.landing.proofDesign')}</li>
          <li>${icon('check', 15)} ${text('home.landing.proofEdit')}</li>
          <li>${icon('check', 15)} ${text('home.landing.proofBrowser')}</li>
        </ul>
        <a class="landing-text-link tet-hero__how" href="/#how-it-works">${text('home.hero.how')} ${icon('chevron-down', 16)}</a>
      </div>
    </section>`;
  }

  function steps() {
    const items = [
      {
        step: 'choose',
        art: '<img src="/assets/occasion-showcase/guide-catalog.webp" width="1537" height="785" alt="" loading="lazy" decoding="async">',
      },
      {
        step: 'personalize',
        art: '<img src="/assets/occasion-showcase/guide-card-studio.webp" width="1100" height="690" alt="" loading="lazy" decoding="async">',
      },
      {
        step: 'send',
        art: `<span class="landing-guide__parcel landing-guide__parcel--closed">
            <img src="/assets/occasion-showcase/guide-envelope-closed.webp" width="773" height="620" alt="" loading="lazy" decoding="async">
          </span>
          <span class="landing-guide__parcel landing-guide__parcel--open">
            <img src="/assets/occasion-showcase/guide-envelope-open.webp" width="640" height="618" alt="" loading="lazy" decoding="async">
          </span>`,
      },
    ];
    return `<section id="how-it-works" class="landing-section landing-guide" aria-labelledby="home-guide">
      <div class="container wrap">
        <div class="landing-heading landing-guide__intro" data-mkt-reveal>
          <h2 id="home-guide">${text('home.steps.heading')}</h2>
        </div>
        <ol class="landing-guide__steps" role="list">${items.map(({ step, art }, index) => `<li data-mkt-reveal>
          <div class="landing-guide__art landing-guide__art--${step}" aria-hidden="true">${art}</div>
          <h3><span aria-hidden="true">${String(index + 1).padStart(2, '0')}.</span>${text(`home.steps.${step}.title`)}</h3>
          <p>${text(`home.steps.${step}.body`)}</p>
        </li>`).join('')}</ol>
        <div class="landing-guide__footer">
          <button class="landing-button landing-button--primary" type="button" data-home-create aria-haspopup="dialog" disabled>${text('home.steps.action')} ${icon('arrow-up-right', 17)}</button>
        </div>
      </div>
    </section>`;
  }

  function faq() {
    return `<section class="mkt-section mkt-faq" id="home-faq" aria-labelledby="mkt-faq-title">
      <div class="container wrap">
      <h2 id="mkt-faq-title">${text("home.faq.title")}</h2>
      <div class="mkt-faq__items">${["design", "media", "share", "account", "guests", "reply", "free"].map(key => `<details class="mkt-faq__item">
        <summary>${text(`home.faq.${key}.question`)} ${icon("chevron-down", 20)}</summary>
        <p>${text(`home.faq.${key}.answer`)}</p>
      </details>`).join("")}</div>
    </div></section>`;
  }


  function closing() {
    return `<section class="landing-section landing-closing" aria-labelledby="home-closing">
      <div class="container wrap landing-heading">
        <h2 id="home-closing">${text('home.landing.closing')}</h2>
        <p>${text('home.landing.closingLead')}</p>
        <button type="button" class="landing-button landing-button--primary" data-home-create aria-haspopup="dialog" disabled>
          ${text('home.landing.closingAction')} ${icon('arrow-up-right', 19)}
        </button>
      </div>
    </section>`;
  }

  function home() {
    return `${hero()}
      ${renderPurposeShowcase({ text, attr })}
      ${renderTetCollection({ text, attr })}
      ${renderInteractiveDemo({ text, attr })}
      ${renderOccasions({ text, attr, translate })}
      ${steps()}
      <div data-home-featured></div>
      ${faq()}
      ${closing()}`;
  }

  return { home, aboutPage: () => renderAboutPage({ text }) };
}
