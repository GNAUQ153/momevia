import { attr, text } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';

const showcases = [
  { kind: 'invite', template: 'editorial-noir', mode: 'invitation' },
  { kind: 'greet', template: 'cherry-post', mode: 'greeting' },
];

export function renderPurposeShowcase() {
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

export function mountPurposeShowcase(root, signal) {
  const section = root.querySelector('.landing-purpose-showcase');
  if (!section) return;

  function mountArt() {
    void import('./purpose-art.js').then(({ renderPurposeArt }) => {
      if (signal.aborted) return;
      return Promise.all([...section.querySelectorAll('[data-purpose-art]')].map(host => renderPurposeArt(host, signal)));
    }).catch(() => { /* Giữ ảnh của bộ mẫu khi không tải được bản trưng bày. */ });
  }

  if (typeof IntersectionObserver !== 'function') {
    mountArt();
    return;
  }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    mountArt();
  }, { rootMargin: '250px' });
  observer.observe(section);
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
}
