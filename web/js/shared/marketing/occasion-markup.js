import { exploreUrl } from '../explore-url.js';
import { canonicalUiText, escapeHtml } from '../locale.js';
import { occasionBreadcrumb, SEO_PAGES } from '../seo-routes.js';
import { icon } from '../icons.js';

export function occasionLinks(text, translate = canonicalUiText, { exclude } = {}) {
  const links = SEO_PAGES.filter(page => page.style && page.key !== exclude);
  if (!links.length) return '';
  return `<nav class="seo-occasion-links" aria-label="${escapeHtml(translate('seo.occasions.label'))}" data-i18n-aria-label="seo.occasions.label">
    ${links.map(({ path, key }) => `<a class="landing-text-link" href="${path}" data-link>${text(`seo.${key}.label`)}</a>`).join('')}
  </nav>`;
}

export function occasionPage(page, text, translate) {
  const prefix = `seo.${page.key}`;
  const copy = key => text(`${prefix}.${key}`);
  const [image, width, height] = page.image;
  const breadcrumb = occasionBreadcrumb(page);
  return `<article class="seo-occasion">
    <nav class="container wrap seo-occasion__breadcrumb" aria-label="${escapeHtml(translate('seo.breadcrumb'))}" data-i18n-aria-label="seo.breadcrumb">
      <ol>${breadcrumb.map(({ path, label }, index) => `<li>${index === breadcrumb.length - 1
        ? `<span aria-current="page">${text(label)}</span>`
        : `<a href="${path}" data-link>${text(label)}</a>`}</li>`).join('')}</ol>
    </nav>
    <section class="about-hero" aria-labelledby="occasion-title"><div class="container wrap about-hero__inner">
      <div><h1 id="occasion-title">${copy('heading')}</h1><p>${copy('description')}</p>
        <a class="btn btn--dark" href="${escapeHtml(exploreUrl(page))}" data-link data-seo-cta>${copy('cta')} ${icon('arrow-up-right', 17)}</a>
      </div>
      <img class="seo-occasion__image" src="${image}" width="${width}" height="${height}"
        alt="${escapeHtml(translate(`${prefix}.imageAlt`))}" data-i18n-alt="${prefix}.imageAlt" decoding="async" />
    </div></section>
    <section class="section section--white"><div class="container wrap seo-occasion__copy">
      <h2>${copy('guide')}</h2>
      <ol><li>${copy('step1')}</li><li>${copy('step2')}</li><li>${copy('step3')}</li></ol>
      <h2>${copy('examples')}</h2>
      <blockquote>${copy('example1')}</blockquote>
      <blockquote>${copy('example2')}</blockquote>
      <h2>${text('seo.questions')}</h2>
      <details class="mkt-faq__item"><summary>${copy('question1')}</summary><p>${copy('answer1')}</p></details>
      <details class="mkt-faq__item"><summary>${copy('question2')}</summary><p>${copy('answer2')}</p></details>
      ${occasionLinks(text, translate, { exclude: page.key })}
    </div></section>
  </article>`;
}
