import { icon } from '../icons.js';
import { renderHorizonYear, renderOccasions, renderPurposeShowcase } from './home-sections.js';

const greetingDemoPhoto = '/assets/occasion-showcase/anniversary-couple.webp';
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

export function createHomeMarkup({ buttonLink, text, attr, translate }) {
  function hero() {
    return `<section class="landing-hero tet-hero" aria-labelledby="home-title" data-enter>
      <div class="container wrap landing-hero__layout tet-hero__layout">
        <div class="landing-sale-host" data-home-sale hidden></div>
        <p class="landing-kicker tet-hero__kicker">${text('home.tet.label')}</p>
        <h1 id="home-title">${text('home.tet.title')}</h1>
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
      { step: 'choose', symbol: 'layers' },
      { step: 'personalize', symbol: 'pencil' },
      { step: 'send', symbol: 'send' },
    ];
    return `<section id="how-it-works" class="landing-section landing-guide" aria-labelledby="home-guide">
      <div class="container wrap">
        <div class="landing-guide__body">
          <div class="landing-heading landing-guide__intro" data-mkt-reveal>
            <h2 id="home-guide">${text('home.steps.heading')}</h2>
            <p>${text('home.steps.intro')}</p>
          </div>
          <div class="landing-guide__journey" data-guide-state="choose">
            <ol class="landing-guide__steps" role="list">${items.map(({ step, symbol }, index) => `<li data-mkt-reveal>
              <button class="landing-guide__step" type="button" data-guide-step="${step}" aria-pressed="${index === 0}">
                <span class="landing-guide__icon" aria-hidden="true">${icon(symbol, 21)}</span>
                <span class="landing-guide__copy"><strong>${text(`home.steps.${step}.title`)}</strong><span>${text(`home.steps.${step}.body`)}</span></span>
              </button>
            </li>`).join('')}</ol>
            <figure class="landing-guide__art" aria-hidden="true">
              <img data-guide-art="choose" src="/assets/card-studio/occasion-art/y2k-starlight-closed.webp" width="550" height="510" alt="" loading="lazy" decoding="async" />
              <div class="landing-guide__preview" data-guide-art="personalize" data-card-photo="${greetingDemoPhoto}" inert>
                <img src="/assets/card-studio/occasion-art/cherry-post-closed.webp" width="550" height="510" alt="" loading="lazy" decoding="async" />
                <div class="landing-guide__scene"></div>
              </div>
              <img data-guide-art="send" src="/assets/card-studio/occasion-art/cherry-post-closed.webp" width="550" height="510" alt="" loading="lazy" decoding="async" />
              <span class="landing-guide__send">${icon('send', 28)}</span>
            </figure>
          </div>
          <div class="landing-guide__footer">
            <a class="landing-button landing-button--secondary" href="/explore" data-link>${text('shell.nav.explore')} ${icon('arrow-up-right', 17)}</a>
          </div>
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
      ${renderTetCollection({ text, attr })}
      ${renderOccasions({ text, attr, translate })}
      ${renderPurposeShowcase({ text, attr })}
      ${renderHorizonYear({ text })}
      ${steps()}
      <div data-home-featured></div>
      ${faq()}
      ${closing()}`;
  }

  function aboutPage() {
    const values = [
      {
        icon: "heart",
        title: text("home.about.personal.title"),
        description:
          text("home.about.personal.body"),
      },
      {
        icon: "gift",
        title: text("home.about.experience.title"),
        description:
          text("home.about.experience.body"),
      },
      {
        icon: "shield",
        title: text("home.about.privacy.title"),
        description:
          text("home.about.privacy.body"),
      },
    ];
    return `<section class="about-hero"><div class="container about-hero__inner">
      <div>
      <span class="eyebrow eyebrow--outlined">${text("home.about.badge")}</span>
      <h1>${text("home.about.title")}<br><em>${text("home.about.emphasis")}</em></h1>
      <p>${text("home.about.intro")}</p>
      ${buttonLink("/explore", text("home.about.explore"))}
      </div>
      <div class="design-set__art about-hero__art" data-design-set-art="ivory-romance" data-clear-background aria-hidden="true"></div>
    </div></section>
    <section class="section section--white"><div class="container">
      <div class="section-heading section-heading--center"><span class="eyebrow">${text("home.about.values.badge")}</span><h2>${text("home.about.values.title")} <em>${text("home.about.values.emphasis")}</em></h2><p>${text("home.about.values.body")}</p></div>
      <div class="about-values">${values.map((value) => `<article class="about-value"><span class="about-value__icon">${icon(value.icon, 25)}</span><h2>${value.title}</h2><p>${value.description}</p></article>`).join("")}</div>
    </div></section>
    <section class="section section--cream"><div class="container about-story">
      <div><span class="eyebrow">${text("home.about.story.badge")}</span><h2>${text("home.about.story.title")}<br><em>${text("home.about.story.emphasis")}</em></h2><p>${text("home.about.story.body")}</p><p>${text("home.about.story.roadmap")}</p></div>
      <div class="about-story__card"><strong>${text("home.about.story.quote")}</strong><span>${text("home.about.story.byline")}</span></div>
    </div></section>
    <section class="section section--white"><div class="container about-cta"><h2>${text("home.about.closing.title")} <em>${text("home.about.closing.emphasis")}</em></h2><p>${text("home.about.closing.body")}</p>${buttonLink("/explore", text("home.about.closing.action"))}</div></section>`;
  }

  return { home, aboutPage };
}
