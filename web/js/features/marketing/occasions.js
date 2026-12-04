import { attr, t, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';

const occasions = [
  { id: 'birthday', filter: 'birthday', template: 'y2k-starlight' },
  { id: 'graduation', filter: 'graduation', template: 'editorial-noir' },
  { id: 'christmas', filter: 'christmas', template: 'christmas-classic' },
  { id: 'meetup', filter: 'meetup', template: 'cherry-post' },
  { id: 'anniversary', filter: 'wedding,vintage', template: 'ivory-romance' },
  { id: 'other', filter: '', template: 'cherry-post' },
];

export function renderOccasions() {
  return `<section class="landing-section landing-occasions" aria-labelledby="home-occasions" data-occasions data-mkt-reveal>
    <div class="container wrap">
      <div class="landing-heading landing-occasions__heading">
        <h2 id="home-occasions">${text('home.landing.occasions')}</h2>
        <p>${text('home.landing.occasionsLead')}</p>
      </div>
      <ul class="landing-occasions__list" role="list">${occasions.map(({ id, filter, template }, index) => `<li>
        <a class="landing-occasion" href="/explore${filter ? `?style=${filter}` : ''}" data-link>${text(`home.landing.occasion.${id}`)}</a>
        <button type="button" class="landing-occasion__preview" aria-pressed="${index === 0}"
          ${attr('aria-label', 'home.landing.occasionPreview', { occasion: t(`home.landing.occasion.${id}`) })}>
          ${icon('eye', 19)}
        </button>
        <span class="landing-occasion__art" aria-hidden="true">
          <img src="/assets/card-studio/occasion-art/${template}-closed.webp" alt="" width="550" height="390" loading="lazy" decoding="async" />
          <img src="/assets/card-studio/occasion-art/${id === 'other' ? 'ivory-romance' : template}-open.webp" alt="" width="550" height="510" loading="lazy" decoding="async" />
        </span>
      </li>`).join('')}</ul>
    </div>
  </section>`;
}

export function mountOccasions(root, signal) {
  const section = root.querySelector('[data-occasions]');
  if (!section) return;
  section.addEventListener('click', event => {
    const preview = event.target.closest('.landing-occasion__preview');
    if (!preview) return;
    section.querySelector('.landing-occasion__preview[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    preview.setAttribute('aria-pressed', 'true');
    preview.parentElement.querySelector('.landing-occasion__art').scrollIntoView({ block: 'center' });
  }, { signal });
}
