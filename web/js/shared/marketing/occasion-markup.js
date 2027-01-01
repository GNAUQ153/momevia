import { exploreUrl } from '../explore-url.js';
import { canonicalUiText, escapeHtml } from '../locale.js';
import { occasionBreadcrumb, SEO_PAGES, seoAlternates, seoCopyKey } from '../seo-routes.js';
import { icon } from '../icons.js';

export function occasionLinks(text, translate = canonicalUiText, { exclude } = {}) {
  const links = SEO_PAGES.filter(page => page.style && page.locale !== 'en' && seoCopyKey(page) !== exclude);
  if (!links.length) return '';
  return `<nav class="seo-occasion-links" aria-label="${escapeHtml(translate('seo.occasions.label'))}" data-i18n-aria-label="seo.occasions.label">
    ${links.map(({ path, key }) => `<a class="landing-text-link" href="${path}" data-link>${text(`seo.${key}.label`)}</a>`).join('')}
  </nav>`;
}

export function articleLinks(text, translate, exclude) {
  return `<nav class="seo-occasion-links" aria-label="${escapeHtml(translate('seo.articles.label'))}" data-i18n-aria-label="seo.articles.label">
    ${SEO_PAGES.filter(page => page.article && page.key !== exclude).map(({ path, key }) =>
    `<a class="landing-text-link" href="${path}" data-link>${text(`seo.${key}.label`)}</a>`).join('')}
  </nav>`;
}

// Cột chân trang: link tới các trang dịp và bài viết (để Google tìm thấy), thay cho hàng link cũ ở Trang chủ và Khám phá.
export function footerOccasionColumn(text) {
  const pages = [...SEO_PAGES.filter(page => page.style && page.locale !== 'en'), ...SEO_PAGES.filter(page => page.article)];
  return `<div class="footer-column footer-column--occasions"><h3>${text('seo.occasions.label')}</h3>${pages.map(({ path, key }) =>
    `<a href="${path}" data-link>${text(`seo.${key}.label`)}</a>`).join('')}</div>`;
}

function breadcrumbMarkup(page, text, translate) {
  const breadcrumb = occasionBreadcrumb(page);
  return `<nav class="container wrap seo-occasion__breadcrumb" aria-label="${escapeHtml(translate('seo.breadcrumb'))}" data-i18n-aria-label="seo.breadcrumb">
      <ol>${breadcrumb.map(({ path, label }, index) => `<li>${index === breadcrumb.length - 1
        ? `<span aria-current="page">${text(label)}</span>`
        : `<a href="${path}" data-link>${text(label)}</a>`}</li>`).join('')}</ol>
    </nav>`;
}

export function occasionPage(page, text, translate) {
  const contentKey = seoCopyKey(page);
  const prefix = `seo.${contentKey}`;
  const copy = key => text(`${prefix}.${key}`);
  const [image, width, height] = page.image;
  const alternate = seoAlternates(page).find(other => other.path !== page.path);
  return `<article class="seo-occasion">
    ${breadcrumbMarkup(page, text, translate)}
    <section class="about-hero" aria-labelledby="occasion-title"><div class="container wrap about-hero__inner">
      <div><h1 id="occasion-title">${copy('heading')}</h1><p>${copy('description')}</p>
        <a class="btn btn--dark" href="${escapeHtml(exploreUrl(page))}" data-link data-seo-cta>${copy('cta')} ${icon('arrow-up-right', 17)}</a>
        ${alternate ? `<div class="seo-occasion-links"><a class="landing-text-link" href="${alternate.path}" hreflang="${alternate.locale}" lang="${alternate.locale}" data-link>${alternate.locale === 'en' ? 'English' : 'Tiếng Việt'}</a></div>` : ''}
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
      ${occasionLinks(text, translate, { exclude: contentKey })}
      ${contentKey === 'birthdayGreeting' ? articleLinks(text, translate) : ''}
    </div></section>
  </article>`;
}

const articleSections = {
  cardGuide: [1, 1, 1, 1, 1],
  birthdayWishes: [2, 2, 2, 2],
};

export function articlePage(page, text, translate) {
  const copy = key => text(`seo.${page.key}.${key}`);
  const guide = page.key === 'cardGuide';
  const cta = guide ? '/explore' : exploreUrl({ style: 'birthday', cardType: 'greeting' });
  return `<article class="seo-occasion seo-article">
    ${breadcrumbMarkup(page, text, translate)}
    <section class="section section--white"><div class="container wrap seo-occasion__copy">
      <h1>${copy('heading')}</h1>
      <p class="landing-lead">${copy('description')}</p>
      <a class="btn btn--dark" href="${escapeHtml(cta)}" data-link data-seo-cta>${copy('cta')} ${icon('arrow-up-right', 17)}</a>
      ${articleSections[page.key].map((paragraphs, index) => `<section>
        <h2>${copy(`section${index + 1}.heading`)}</h2>
        ${Array.from({ length: paragraphs }, (_, i) => {
          const copyElement = guide ? 'p' : 'blockquote';
          return `<${copyElement}>${copy(`section${index + 1}.body${i + 1}`)}</${copyElement}>`;
        }).join('')}
      </section>`).join('')}
      <p>${copy('conclusion')}</p>
      <a class="landing-text-link" href="/thiep-sinh-nhat" data-link>${text('seo.birthdayGreeting.label')}</a>
      ${articleLinks(text, translate, page.key)}
    </div></section>
  </article>`;
}
