import { icon } from '../icons.js';
import { renderHorizonYear, renderOccasions, renderPurposeShowcase } from './home-sections.js';

const greetingDemoPhoto = '/assets/occasion-showcase/anniversary-couple.webp';
export const homeHeroImage = {
  src: '/assets/tet-hero-goat-800.webp',
  srcset: [360, 520, 800, 1100].map(width => `/assets/tet-hero-goat-${width}.webp ${width}w`).join(', '),
  sizes: '(max-width: 760px) 60vw, 34vw',
};

function fireworkBloom(colors, index) {
  const raysId = 'tet-hero-rays-' + index;
  const trails = Array.from({ length: 50 }, (_, ray) => {
    const angle = ray * 7.2 + (ray % 4 - 1.5) * .9;
    const radius = 44 + (ray * 29 % 38);
    const bend = (ray % 5 - 2) * 1.7;
    const color = colors[ray % 9 < 5 ? 0 : ray % colors.length];
    const spark = ray % 4 === 0 ? `<circle class="tet-hero__spark" cx="${bend * 2}" cy="-${radius + 4}"
      r="${ray % 8 === 0 ? 1.05 : .65}" fill="${color}"/>` : '';
    return `<g transform="rotate(${angle})">
      <path class="tet-hero__trail" pathLength="1" d="M0 0 Q${bend} -${radius * .78} ${bend * 2} -${radius}"
        stroke="${color}" stroke-width="${ray % 8 === 0 ? 1.32 : .82}" opacity="${ray % 3 === 0 ? .58 : .91}"/>
      ${spark}
    </g>`;
  }).join('');
  return `<svg class="tet-hero__bloom" viewBox="0 0 210 190" focusable="false" fill="none" stroke-linecap="round">
    <defs><g id="${raysId}">${trails}</g></defs>
    <use href="#${raysId}" transform="translate(98 93)" />
    <use href="#${raysId}" transform="translate(171 37) scale(.31) rotate(12)" opacity=".75" />
    <use href="#${raysId}" transform="translate(45 153) scale(.24) rotate(-18)" opacity=".62" />
    <circle class="tet-hero__flash" cx="98" cy="93" r="2.7" fill="#fff1bb"/>
  </svg>`;
}

export function createHomeMarkup({ buttonLink, text, attr, translate }) {
  function hero() {
    const stickers = '/assets/card-studio/reference-stickers/tet-2027-';
    // Mười cánh hoa trên desktop, sáu trên điện thoại: đủ không khí Tết mà không che chữ.
    const petals = [1, 4, 8, 3, 7, 2, 5, 9, 6, 2];
    const fireworks = [
      ['#cc7826', '#b95b50', '#dcc266', '#cb687c', '#a77dac'],
      ['#b85b79', '#ac73b4', '#cc922d', '#6691b8', '#bc6e51'],
      ['#b48937', '#52968b', '#598baa', '#bb6481', '#d9ae55'],
    ];
    return `<section class="landing-hero tet-hero" aria-labelledby="home-title" data-enter>
      <div class="tet-hero__weather" aria-hidden="true">
        <div class="tet-hero__fireworks">
          ${fireworks.map(fireworkBloom).join('')}
        </div>
        ${petals.map(petal => `<img class="tet-hero__petal" data-hero-decoration-src="${stickers}petal-${petal}.webp" alt="" width="480" height="480" loading="lazy" fetchpriority="low" decoding="async" />`).join('')}
      </div>
      <div class="container wrap landing-hero__layout tet-hero__layout">
        <div class="landing-sale-host" data-home-sale hidden></div>
        <div class="landing-hero__intro tet-hero__intro">
          <p class="landing-kicker tet-hero__kicker">${text('home.tet.label')}
            <img src="${stickers}blossom-front.webp" alt="" width="480" height="480" decoding="async" />
          </p>
          <h1 id="home-title">${text('home.tet.title')}</h1>
          <p class="landing-lead tet-hero__lead">${text('home.tet.lead')}</p>
          <div class="landing-actions tet-hero__actions" data-home-actions>
            <button type="button" class="landing-button tet-hero__primary" data-home-create data-home-create-set="tet-homecoming" aria-haspopup="dialog" disabled>${text('home.landing.create')}</button>
            <a class="landing-button tet-hero__secondary" href="/explore" data-link data-home-explore>${text('home.tet.explore')}</a>
          </div>
          <ul class="landing-proof tet-hero__proof" role="list">
            <li>${icon('check', 15)} ${text('home.landing.proofDesign')}</li>
            <li>${icon('check', 15)} ${text('home.landing.proofEdit')}</li>
            <li>${icon('check', 15)} ${text('home.landing.proofBrowser')}</li>
          </ul>
          <a class="landing-text-link tet-hero__how" href="#how-it-works">${text('home.hero.how')} ${icon('chevron-down', 16)}</a>
        </div>
        <div class="tet-hero__art" data-tet-hero-stage>
          <span class="tet-hero__glow" aria-hidden="true"></span>
          <span class="tet-hero__shadow" aria-hidden="true"></span>
          <div class="tet-hero__product cs-player" data-tet-hero-product hidden></div>
          <img class="tet-hero__kumquat" data-hero-decoration-src="/assets/tet-hero-kumquat.webp" width="480" height="480" alt="" loading="lazy" fetchpriority="low" decoding="async" />
          <img class="tet-hero__ingots" data-hero-decoration-src="/assets/tet-hero-ingots.webp" width="450" height="275" alt="" loading="lazy" fetchpriority="low" decoding="async" />
          <img class="tet-hero__goat" src="${homeHeroImage.src}"
            srcset="${homeHeroImage.srcset}" sizes="${homeHeroImage.sizes}"
            width="800" height="827" alt="" fetchpriority="high" decoding="async" />
          <button type="button" class="tet-hero__open" data-tet-open hidden>${text('home.tet.open')}</button>
        </div>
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
