import { exploreUrl } from '../explore-url.js';
import { escapeHtml } from '../locale.js';
import { occasionBreadcrumb, SEO_PAGES, seoAlternates, seoCopyKey } from '../seo-routes.js';
import { icon } from '../icons.js';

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

// Đầu trang: đường dẫn trang, nhãn nhỏ, tiêu đề, nút chính và ba ý ngắn, cùng kiểu với trang Về chúng tôi.
function heroMarkup(page, text, translate, { kicker, prefix, href, alternate }) {
  const copy = key => text(`${prefix}.${key}`);
  const [image, width, height] = page.image;
  return `<section class="about-hero seo-hero" aria-labelledby="seo-title">
    ${breadcrumbMarkup(page, text, translate)}
    <div class="container wrap about-hero__inner">
      <div>
        <span class="eyebrow eyebrow--outlined">${kicker} · Momevia</span>
        <h1 id="seo-title">${copy('heading')}</h1><p>${copy('description')}</p>
        <div class="seo-hero__actions">
          <a class="btn btn--dark" href="${escapeHtml(href)}" data-link data-seo-cta>${copy('cta')} ${icon('arrow-up-right', 17)}</a>
          ${alternate ? `<a class="landing-text-link" href="${alternate.path}" hreflang="${alternate.locale}" lang="${alternate.locale}" data-link>${alternate.locale === 'en' ? 'English' : 'Tiếng Việt'}</a>` : ''}
        </div>
        <ul class="seo-perks" role="list">
          <li>${icon('image', 16)}<span>${text('seo.perks.media')}</span></li>
          <li>${icon('send', 16)}<span>${text('seo.perks.link')}</span></li>
          <li>${icon('user', 16)}<span>${text('seo.perks.noAccount')}</span></li>
        </ul>
      </div>
      <img class="seo-occasion__image" src="${image}" width="${width}" height="${height}"
        alt="${escapeHtml(translate(`${prefix}.imageAlt`))}" data-i18n-alt="${prefix}.imageAlt" decoding="async" />
    </div></section>`;
}

// "Xem thêm": thẻ link tới các trang dịp và bài viết khác, thay cho hàng link chữ.
function moreMarkup(text, translate, pages) {
  return `<section class="section section--cream seo-more-section"><div class="container wrap seo-more">
      <p class="seo-more__title">${text('seo.more')}</p>
      <nav class="seo-more__links" aria-label="${escapeHtml(translate('seo.more'))}" data-i18n-aria-label="seo.more">
        ${pages.map(({ path, key }) => `<a class="seo-more__link" href="${path}" data-link><span>${text(`seo.${key}.label`)}</span>${icon('arrow-up-right', 16)}</a>`).join('')}
      </nav>
    </div></section>`;
}

// Khối kêu gọi cuối trang, cùng kiểu cuối trang Về chúng tôi; nút dẫn tới đúng thư viện mẫu của trang.
function closingMarkup(text, href, label) {
  return `<section class="section section--white seo-closing"><div class="container about-cta">
    <h2>${text('home.about.closing.title')} <em>${text('home.about.closing.emphasis')}</em></h2>
    <p>${text('home.about.closing.body')}</p>
    <a class="btn btn--dark" href="${escapeHtml(href)}" data-link>${label} ${icon('arrow-up-right', 17)}</a>
  </div></section>`;
}

const vietnamesePages = SEO_PAGES.filter(page => (page.style || page.article) && page.locale !== 'en');

export function occasionPage(page, text, translate) {
  const contentKey = seoCopyKey(page);
  const prefix = `seo.${contentKey}`;
  const copy = key => text(`${prefix}.${key}`);
  const href = exploreUrl(page);
  const alternate = seoAlternates(page).find(other => other.path !== page.path);
  const related = vietnamesePages.filter(other => other.key !== contentKey
    && (other.key !== 'birthdayWishes' || page.style === 'birthday'));
  return `<article class="seo-occasion">
    ${heroMarkup(page, text, translate, { kicker: text(`${prefix}.label`), prefix, href, alternate })}
    <section class="section section--white"><div class="container wrap seo-block">
      <h2 class="seo-block__title">${copy('guide')}</h2>
      <ol class="seo-steps" role="list">${[1, 2, 3].map(step => `<li class="about-value seo-step">
        <span class="about-value__icon seo-step__number" aria-hidden="true">${step}</span><p>${copy(`step${step}`)}</p>
      </li>`).join('')}</ol>
    </div></section>
    <section class="section section--cream"><div class="container wrap seo-block">
      <h2 class="seo-block__title">${copy('examples')}</h2>
      <div class="seo-quotes">
        <blockquote class="seo-quote">${copy('example1')}</blockquote>
        <blockquote class="seo-quote">${copy('example2')}</blockquote>
      </div>
    </div></section>
    <section class="section section--white"><div class="container wrap seo-block seo-faq">
      <h2 class="seo-block__title">${text('seo.questions')}</h2>
      <div class="mkt-faq__items">${[1, 2].map(n => `<details class="mkt-faq__item">
        <summary>${copy(`question${n}`)} ${icon('chevron-down', 20)}</summary><p>${copy(`answer${n}`)}</p>
      </details>`).join('')}</div>
    </div></section>
    ${moreMarkup(text, translate, related)}
  </article>
  ${closingMarkup(text, href, copy('cta'))}`;
}

const articleSections = {
  cardGuide: [1, 1, 1, 1, 1],
  birthdayWishes: [2, 2, 2, 2],
};

export function articlePage(page, text, translate) {
  const prefix = `seo.${page.key}`;
  const copy = key => text(`${prefix}.${key}`);
  const guide = page.key === 'cardGuide';
  const href = guide ? '/explore' : exploreUrl({ style: 'birthday', cardType: 'greeting' });
  const sections = articleSections[page.key].map((paragraphs, index) => {
    const body = Array.from({ length: paragraphs }, (_, i) => {
      const value = copy(`section${index + 1}.body${i + 1}`);
      return guide ? `<p>${value}</p>` : `<blockquote class="seo-quote">${value}</blockquote>`;
    }).join('');
    return `<section class="${guide ? 'about-value seo-guide__step' : 'seo-wishes__group'}">
        <h2>${copy(`section${index + 1}.heading`)}</h2>${body}
      </section>`;
  }).join('');
  return `<article class="seo-occasion seo-article">
    ${heroMarkup(page, text, translate, { kicker: text(guide ? 'seo.kicker.guide' : 'seo.kicker.wishes'), prefix, href })}
    <section class="section section--white"><div class="container wrap seo-block">
      <div class="${guide ? 'seo-guide' : 'seo-wishes'}">${sections}</div>
      <p class="seo-tip">${icon('sparkles', 18)}<span>${copy('conclusion')}</span></p>
    </div></section>
    ${moreMarkup(text, translate, vietnamesePages.filter(other => other.key !== page.key))}
  </article>
  ${closingMarkup(text, href, copy('cta'))}`;
}
