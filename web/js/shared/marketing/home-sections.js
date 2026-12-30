import { exploreUrl } from '../explore-url.js';
import { icon } from '../icons.js';
import { occasionLinks } from './occasion-markup.js';

const occasions = [
  { id: 'birthday', filter: 'birthday' },
  { id: 'graduation', filter: 'graduation' },
  { id: 'christmas', filter: 'christmas' },
  { id: 'meetup', filter: 'meetup' },
  { id: 'anniversary', filter: 'wedding,vintage' },
  { id: 'other', filter: '' },
];

const occasionPath = filter => exploreUrl({ style: filter });

export function renderOccasions({ text, attr, translate }) {
  return `<section class="landing-section landing-occasions" aria-labelledby="home-occasions" data-occasions>
    <div class="container wrap">
      <div class="landing-heading landing-occasions__heading">
        <h2 id="home-occasions">${text('home.landing.occasions')}</h2>
        <p>${text('home.landing.occasionsLead')}</p>
      </div>
      <ul class="landing-occasions__list" role="list">${occasions.map(({ id, filter }, index) => `<li class="landing-occasions__item" data-occasion="${id}" data-mkt-reveal>
        <a class="landing-occasion" href="${occasionPath(filter)}" data-link><span>${text(`home.landing.occasion.${id}`)}</span></a>
        <button type="button" class="landing-occasion__preview" aria-pressed="${index === 0}"
          ${attr('aria-label', 'home.landing.occasionPreview', { occasion: translate(`home.landing.occasion.${id}`) })}>
          ${text(`home.landing.occasion.${id}`)}
        </button>
        <span class="landing-occasion__art" aria-hidden="true"></span>
      </li>`).join('')}</ul>
      <a class="landing-occasions__browse" href="${occasionPath(occasions[0].filter)}" data-link>${text('shell.nav.explore')}</a>
      ${occasionLinks(text, translate)}
    </div>
  </section>`;
}

const showcases = [
  { kind: 'invite', template: 'editorial-noir', mode: 'invitation' },
  { kind: 'greet', template: 'cherry-post', mode: 'greeting' },
];

export function renderPurposeShowcase({ text, attr }) {
  return `<section class="landing-section landing-purpose-showcase" aria-labelledby="home-purposes" data-mkt-reveal>
    <div class="container wrap">
      <div class="landing-heading"><h2 id="home-purposes">${text('home.landing.purposes')}</h2></div>
      <div class="landing-purposes">${showcases.map(({ kind, template, mode }) => `
        <article class="landing-purpose landing-purpose--${kind}">
          <div class="landing-purpose__art" role="img" ${attr('aria-label', `home.landing.${kind}Artwork`)} data-purpose-art="${template}">
            <img class="landing-purpose__fallback" src="/assets/card-studio/occasion-art/${template}-open.webp"
              alt="" width="550" height="510" loading="lazy" decoding="async" />
            <div class="landing-purpose__scene" inert aria-hidden="true"></div>
          </div>
          <div class="landing-purpose__copy">
            <p class="landing-kicker">${text(`shell.nav.exploreMenu.${mode}`)}</p>
            <h3>${text(`home.landing.${kind}Title`)}</h3>
            <p>${text(`home.landing.${kind}Lead`)}</p>
            <a class="landing-button landing-button--secondary" href="/design/new?selectedSet=${template}&amp;type=${mode}" data-link>
              ${text(`home.landing.${kind}Action`)} ${icon('arrow-up-right', 17)}
            </a>
          </div>
        </article>`).join('')}
      </div>
    </div>
  </section>`;
}

export function renderHorizonYear({ text }) {
  return `<section class="hz-year" id="hz-year-title" data-hz-year aria-labelledby="hz-wall-heading">
    <h2 class="hz-wall__heading" id="hz-wall-heading">${text('home.horizon.wall.title')}</h2>
    <div class="hz-wall" data-wall aria-busy="true"></div>
    <a class="hz-browse" href="/explore" data-link>${text('home.horizon.wall.browse')} ${icon('arrow-up-right', 19)}</a>
  </section>`;
}
