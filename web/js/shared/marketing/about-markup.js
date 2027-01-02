import { exploreUrl } from '../explore-url.js';
import { icon } from '../icons.js';

const values = [
  ['personal', 'pencil'],
  ['experience', 'heart'],
  ['creativity', 'sparkles']
];

export function renderAboutPage({ text }) {
  const copy = key => text(`home.about.${key}`);

  return `<div class="about-editorial">
    <nav class="about-editorial__shell about-editorial__breadcrumb" aria-label="${text('home.about.breadcrumb')}">
      <a href="/" data-link>${text('shell.nav.home')}</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">${text('shell.nav.about')}</span>
    </nav>

    <section class="about-editorial__shell about-editorial__story" aria-labelledby="about-story-title">
      <div class="about-editorial__art" aria-hidden="true">
        <img src="/assets/occasion-showcase/about-anniversary.webp" width="554" height="579" alt="" decoding="async">
      </div>
      <div class="about-editorial__prose">
        <h1 id="about-story-title">${copy('story.title')}</h1>
        <p>${copy('story.body')}</p>
        <p>${copy('story.origin')}</p>
      </div>
    </section>

    <section class="about-editorial__mission" aria-labelledby="about-mission-title">
      <div class="about-editorial__shell">
        <div class="about-editorial__prose">
          <h2 id="about-mission-title">${copy('values.title')}</h2>
          <p>${copy('mission.body')}</p>
        </div>
        <div class="about-editorial__value-grid">
          ${values.map(([key, symbol]) => `<article class="about-editorial__value">
            ${icon(symbol, 28)}
            <h3>${copy(`${key}.title`)}</h3>
            <p>${copy(`${key}.body`)}</p>
          </article>`).join('')}
        </div>
      </div>
    </section>

    <section class="about-editorial__vision" aria-labelledby="about-vision-title">
      <div class="about-editorial__shell about-editorial__vision-layout">
        <div class="about-editorial__vision-card">
          <p class="about-editorial__vision-label">${copy('vision.label')}</p>
          <p class="about-editorial__vision-statement">${copy('vision.statement')}</p>
          <p>${copy('vision.note')}</p>
          <div class="about-editorial__vision-motif" aria-hidden="true"></div>
        </div>
        <div class="about-editorial__prose">
          <h2 id="about-vision-title">${copy('vision.title')}</h2>
          <p>${copy('vision.body')}</p>
          <ul class="about-editorial__vision-list">
            ${['tools', 'personalization', 'culture'].map(key =>
              `<li>${icon('check', 17)} <span>${copy(`vision.${key}`)}</span></li>`).join('')}
          </ul>
          <a class="about-editorial__button" href="${exploreUrl()}" data-link>${copy('closing.action')} ${icon('arrow-up-right', 16)}</a>
        </div>
      </div>
    </section>
  </div>`;
}
