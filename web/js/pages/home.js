import { text } from "../core/i18n.js";
import { designSetUrl } from './design-sets.js';
import { renderPurposeShowcase } from '../features/marketing/purpose-showcase.js';
import { renderOccasions } from '../features/marketing/occasions.js';
import { renderHorizonYear } from '../features/marketing/horizon.js';
import { icon } from "../ui/icons.js";
import { CARD_TEMPLATES } from '../shared/card-studio/index.js';
import { occasionPhotoUrl } from '../shared/card-studio/occasion-photos.js';

const greetingDemoPhoto = '/assets/occasion-showcase/anniversary-couple.webp';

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
            <a class="landing-button landing-button--secondary" href="/explore" data-link data-home-explore>${text('shell.nav.explore')} ${icon('arrow-up-right', 19)}</a>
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
          <div class="home-hero-card" data-hero-card data-card-photo="${greetingDemoPhoto}"></div>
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


  function seasonCollection() {
    const template = CARD_TEMPLATES.find(candidate => candidate.themes.includes('christmas'));
    if (!template ||
        Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Ho_Chi_Minh', month: 'numeric' }).format()) !== 12) return '';
    return `<section class="landing-section landing-season" aria-labelledby="home-season" data-season-campaign data-mkt-reveal>
      <div class="landing-season__lights" aria-hidden="true">${Array.from({ length: 9 }, () => '<i></i>').join('')}</div>
      <div class="container wrap landing-season__layout">
        <div class="landing-heading landing-season__intro">
          <p class="landing-kicker">${text('home.landing.seasonTag')}</p>
          <h2 id="home-season">${text('home.landing.season')}</h2>
          <p>${text('home.landing.seasonLead')}</p>
          <div class="landing-season__actions">
            <a class="landing-button landing-button--secondary" href="/explore?style=christmas" data-link data-season-link>
              ${text('home.landing.seasonAction')} ${icon('arrow-up-right', 17)}
            </a>
            <a href="${designSetUrl(template.id)}" data-link data-season-use class="landing-text-link">${text('designSets.use')} ${icon('arrow-up-right', 17)}</a>
          </div>
        </div>
        <div class="landing-season__preview">
          <div class="landing-season__stage">
            <div class="landing-season__art" data-season-envelope="${template.id}" data-card-photo="${occasionPhotoUrl('christmas')}"></div>
          </div>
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
      <div data-home-featured></div>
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
