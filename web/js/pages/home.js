import { attr, text } from "../core/i18n.js";
import { designSetsCarousel } from './design-sets.js';
import { renderPurposeShowcase } from '../features/marketing/purpose-showcase.js';
import { renderOccasions } from '../features/marketing/occasions.js';
import { renderHorizonYear } from '../features/marketing/horizon.js';
import { renderLetterDemo } from '../features/marketing/letter-demo.js';
import { icon } from "../ui/icons.js";
import { renderAdvent, renderChristmasTree } from '../features/marketing/season-campaign.js';
import { CARD_TEMPLATES } from '../shared/card-studio/index.js';

export function createHomeViews({ buttonLink }) {
  function hero() {
    return `<section class="landing-hero" aria-labelledby="home-title" data-enter>
      <div class="container wrap landing-hero__layout">
        <div class="landing-hero__intro">
          <p class="landing-kicker">${text('home.landing.tagline')}</p>
          <h1 id="home-title"><span>${text('home.landing.title')}</span> <span class="landing-hero__emphasis">${text('home.landing.emphasis')}</span></h1>
          <p class="landing-lead">${text('home.landing.lead')}</p>
          <div class="landing-actions" data-home-actions>
            <button type="button" class="landing-button landing-button--primary" data-home-create aria-haspopup="dialog">${text('home.landing.create')} ${icon('arrow-up-right', 19)}</button>
            <button type="button" class="landing-button landing-button--secondary" data-open-home-demo>${text('home.landing.open')} ${icon('mail', 19)}</button>
          </div>
          <ul class="landing-proof" role="list">
            <li>${icon('check', 15)} ${text('home.landing.proofDesign')}</li>
            <li>${icon('check', 15)} ${text('home.landing.proofEdit')}</li>
            <li>${icon('check', 15)} ${text('home.landing.proofBrowser')}</li>
          </ul>
          <a class="landing-text-link" href="#how-it-works">${text('home.hero.how')} ${icon('chevron-down', 16)}</a>
        </div>
        <div class="landing-hero__showcase" id="home-demo" tabindex="-1">
          <span class="landing-hero__paper" aria-hidden="true">${icon('heart', 24)}</span>
          <img class="landing-hero__butterfly" src="/assets/card-studio/reference-stickers/23-rosewater-butterfly.webp" alt="" width="105" height="105" decoding="async" />
          <img class="landing-hero__sticker landing-hero__sticker--flower" src="/assets/card-studio/reference-stickers/12-ivory-frangipani.webp" alt="" width="88" height="88" decoding="async" />
          <img class="landing-hero__sticker landing-hero__sticker--bow" src="/assets/card-studio/reference-stickers/39-ivory-satin-bow.webp" alt="" width="88" height="88" decoding="async" />
          <img class="landing-hero__sticker landing-hero__sticker--heart" src="/assets/card-studio/reference-stickers/40-pink-metallic-heart.webp" alt="" width="88" height="88" decoding="async" />
          <div class="home-hero-card" data-hero-card></div>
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
    return `<section id="how-it-works" class="mkt-section mkt-how" data-mkt-reveal aria-labelledby="mkt-experience-title" data-moment="liquid-type" data-moment-opts='{"strength": 0.35}'>
      <div class="container wrap">
        <div class="mkt-how__body">
          <div class="mkt-how__intro">
            <h2 id="mkt-experience-title" class="mo-lt__type">${text('home.steps.heading')}</h2>
            <p>${text('home.steps.intro')}</p>
          </div>
          <ol class="mkt-steps" role="list">${items.map(({ step, symbol }) => `<li>
            <span class="mkt-step-icon" aria-hidden="true">${icon(symbol, 19)}</span>
            <div><h3>${text(`home.steps.${step}.title`)}</h3><p>${text(`home.steps.${step}.body`)}</p></div>
          </li>`).join('')}</ol>
          <p class="landing-how-note">${text('home.landing.shareNote')}</p>
        </div>
      </div>
    </section>`;
  }

  function journey() {
    const steps = [
      { id: 'create', symbol: 'pencil' },
      { id: 'share', symbol: 'send' },
      { id: 'open', symbol: 'gift' },
      { id: 'reply', symbol: 'message-circle' },
      { id: 'keep', symbol: 'bookmark' },
    ];
    return `<section class="mkt-section mkt-journey" data-mkt-journey data-mkt-reveal aria-labelledby="mkt-journey-title">
      <div class="container wrap mkt-journey__layout">
        <div class="mkt-journey__heading">
          <span class="mkt-journey__eyebrow">${text("home.landing.experienceKicker")}</span>
          <h2 id="mkt-journey-title">${text("home.landing.experience")}</h2>
          <p>${text("home.landing.experienceLead")}</p>
          <a href="#home-demo" class="landing-text-link">${text("home.landing.experienceHint")} ${icon("arrow-up-right", 16)}</a>
        </div>
        <p id="mkt-journey-keyboard-hint" class="visually-hidden">${text("home.journey.keyboardHint")}</p>
        <div class="mkt-journey__steps" role="group" aria-describedby="mkt-journey-keyboard-hint" ${attr("aria-label", "home.journey.stepsLabel")}>
          ${steps.map(({ id, symbol }, index) => `<button type="button" class="mkt-journey__step" data-mkt-step="${id}" aria-pressed="${id === 'create'}" aria-controls="mkt-journey-panel-${id}">
            <span class="mkt-journey__step-icon">${icon(symbol, 20)}</span>
            <span class="mkt-journey__step-index" aria-hidden="true">0${index + 1}</span>
            <span class="mkt-journey__step-label">${text(`home.journey.${id}.title`)}</span>
          </button>`).join('')}
        </div>
        <div class="mkt-journey__showcase">
          <div class="mkt-journey__scene" data-mkt-journey-scene data-stage="create" data-gift-open="false" aria-hidden="true">
            <div class="mkt-journey__halo"></div>
            <div class="mkt-journey__orbit mkt-journey__orbit--first"></div>
            <div class="mkt-journey__orbit mkt-journey__orbit--second"></div>
            <div class="mkt-journey__envelope">${icon('send', 18)}</div>
            <div class="mkt-journey__keepsakes"></div>
            <div class="mkt-journey__postcard">
              <div class="mkt-journey__face mkt-journey__face--front">
                <span class="mkt-journey__stamp">${icon('heart', 25)}</span>
                <strong>${text("home.journey.scene.front")}</strong>
                <span>${text("home.journey.scene.subtitle")}</span>
              </div>
              <div class="mkt-journey__face mkt-journey__face--back">
                <span class="mkt-journey__stamp">${icon('message-circle', 25)}</span>
                <strong>${text("home.journey.scene.back")}</strong>
                <span>${text("home.journey.scene.reply")}</span>
              </div>
            </div>
            <div class="mkt-journey__gift" aria-hidden="true">
              <div class="mkt-journey__gift-base"></div>
              <div class="mkt-journey__gift-lid"><span class="mkt-journey__gift-bow"></span></div>
            </div>
            <span class="mkt-journey__spark mkt-journey__spark--one"></span>
            <span class="mkt-journey__spark mkt-journey__spark--two"></span>
          </div>
          <div class="mkt-journey__details" aria-live="polite" aria-atomic="true">
            ${steps.map(({ id }, index) => `<div id="mkt-journey-panel-${id}" data-mkt-panel="${id}" ${id === 'create' ? '' : 'hidden'}>
              <div class="mkt-journey__progress">
                <span>${text('home.journey.progress', { step: index + 1, total: steps.length })}</span>
                <div class="mkt-journey__meter" aria-hidden="true">
                  ${steps.map((_, position) => `<span ${position <= index ? 'data-complete' : ''}></span>`).join('')}
                </div>
              </div>
              <h3>${text(`home.journey.${id}.title`)}</h3>
              <p>${text(`home.journey.${id}.body`)}</p>
              ${id === 'open' ? `<div class="mkt-journey__gift-controls">
                <button type="button" class="btn mkt-primary mkt-journey__gift-toggle" data-mkt-gift-toggle aria-expanded="false" aria-controls="mkt-journey-gift-message">
                  ${icon('gift', 18)}<span data-mkt-gift-label-closed>${text('home.journey.gift.open')}</span><span data-mkt-gift-label-open hidden>${text('home.journey.gift.close')}</span>
                </button>
                <div id="mkt-journey-gift-message" class="mkt-journey__gift-next" data-mkt-gift-message hidden>
                  <p>${text('home.journey.gift.message')}</p>
                  <button type="button" class="btn mkt-primary mkt-journey__gift-create" data-home-create-after-demo aria-haspopup="dialog">${text('home.journey.gift.create')} ${icon('arrow-up-right', 18)}</button>
                </div>
              </div>` : ''}
            </div>`).join('')}
          </div>
          <div class="mkt-journey__navigation">
            <p class="mkt-journey__swipe-hint">${text('home.journey.swipeHint')}</p>
            <button type="button" class="mkt-journey__next" data-mkt-journey-next>
              <span data-mkt-next-label>${text('home.journey.next')}</span>
              <span data-mkt-restart-label>${text('home.journey.restart')}</span>
              ${icon('chevron', 18)}
            </button>
          </div>
        </div>
        <div class="mkt-journey__footer">${buttonLink('/explore', text('home.journey.cta'), 'mkt-primary')}</div>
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


  function personalize() {
    return `<section class="landing-section landing-personalize" aria-labelledby="home-personalize" data-mkt-reveal>
      <div class="container wrap">
        <div class="landing-heading">
          <h2 id="home-personalize">${text('home.landing.personalize')}</h2>
          <p>${text('home.landing.personalizeLead')}</p>
        </div>
        <ul class="landing-personalize__options" role="list">
          <li>${icon('layers', 18)} ${text('home.landing.personalizeStyle')}</li>
          <li>${icon('image', 18)} ${text('home.landing.personalizeContent')}</li>
          <li>${icon('edit', 18)} ${text('home.landing.personalizeLayout')}</li>
          <li>${icon('sparkles', 18)} ${text('home.landing.personalizeEffect')}</li>
        </ul>
        ${renderLetterDemo(buttonLink)}
      </div>
    </section>`;
  }

  function seasonCollection() {
    if (!CARD_TEMPLATES.some(template => template.themes.includes('christmas')) ||
        Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', month: 'numeric' }).format()) !== 12) return '';
    return `<section class="landing-section landing-season" aria-labelledby="home-season" data-season-campaign data-mkt-reveal>
      <div class="container wrap landing-season__layout">
        <div class="landing-heading">
          <p class="landing-kicker">${text('home.landing.seasonTag')}</p>
          <h2 id="home-season">${text('home.landing.season')}</h2>
          <p>${text('home.landing.seasonLead')}</p>
          <a class="landing-button landing-button--secondary" href="/explore?style=christmas" data-link data-season-link>
            <span data-season-title>${text('home.landing.seasonAction')}</span> ${icon('arrow-up-right', 17)}
          </a>
          <span class="festival-countdown" data-season-countdown hidden></span>
        </div>
        <div class="landing-season__advent">
          ${renderChristmasTree()}
          ${renderAdvent()}
        </div>
      </div>
    </section>`;
  }

  function closing() {
    return `<section class="landing-section landing-closing" aria-labelledby="home-closing">
      <div class="container wrap landing-heading">
        <h2 id="home-closing">${text('home.landing.closing')}</h2>
        <p>${text('home.landing.closingLead')}</p>
        <button type="button" class="landing-button landing-button--primary" data-home-create aria-haspopup="dialog">
          ${text('home.landing.closingAction')} ${icon('arrow-up-right', 19)}
        </button>
      </div>
    </section>`;
  }

  function home() {
    return `${hero()}
      ${renderOccasions()}
      ${renderHorizonYear()}
      ${renderPurposeShowcase()}
      <section class="landing-section landing-collection" aria-labelledby="mkt-featured-title" data-mkt-reveal>
        <div class="container wrap">
          <div class="landing-heading landing-collection__heading">
            <div><h2 id="mkt-featured-title">${text('home.landing.collection')}</h2><p>${text('home.landing.collectionLead')}</p></div>
            <a class="landing-button landing-button--secondary" href="/explore" data-link>${text('home.landing.collectionAction')} ${icon('arrow-up-right', 17)}</a>
          </div>
          <div id="home-featured-gifts">${designSetsCarousel()}</div>
        </div>
      </section>
      ${journey()}
      ${personalize()}
      ${steps()}
      ${seasonCollection()}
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
      <span class="eyebrow eyebrow--outlined">${text("home.about.badge")}</span>
      <h1>${text("home.about.title")}<br><em>${text("home.about.emphasis")}</em></h1>
      <p>${text("home.about.intro")}</p>
      ${buttonLink("/explore", text("home.about.explore"))}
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
