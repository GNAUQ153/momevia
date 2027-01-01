import en from '../../assets/locales/en.json' with { type: 'json' };
import { canonicalUiText, escapeHtml, translateUi } from './locale.js';
import { canonicalMarkup, localizeShell, markupBindings } from './markup-i18n.js';
import { seoPage } from './seo-routes.js';
import { seoMetadata } from './seo-meta.js';
import { publicBody, publicFooter, publicHeader, renderNotFound } from './marketing/public-markup.js';
import { homeHeroImage } from './marketing/home-markup.js';
import { tetThemeOn } from './marketing/tet-theme.js';

const shellTitle = /<title\b[^>]*>[\s\S]*?<\/title>/i;
const englishUiText = (key, params) => translateUi(en, 'en', key, params);
const englishMarkup = { ...markupBindings(englishUiText), translate: englishUiText };

export function renderAppDocument(shell, { noindex = false, robots = noindex ? 'noindex' : '' } = {}) {
  shell = shell.replace(/<title\b[^>]*data-i18n="shell\.meta\.homeTitle"[^>]*>[\s\S]*?<\/title>/i, '<title>Momevia</title>')
    .replace(/<meta name="description"[^>]*data-i18n-content="shell\.meta\.homeDescription"[^>]*>/i,
      () => `<meta name="description" content="${escapeHtml(canonicalUiText('shell.meta.description'))}" />`);
  if (!robots) return shell;
  return shell.replace('</head>', `<meta name="robots" content="${escapeHtml(robots)}" data-seo-head />\n</head>`);
}

export function renderSeoDocument(shell, pathname, { filtered = false } = {}) {
  // The private share template belongs only to the app shell used by the reader.
  const publicShell = shell.replace(/<!-- gift-share-meta[\s\S]*?gift-share-meta -->/, '');
  const page = seoPage(pathname);
  if (page) {
    const locale = page.locale ?? 'vi';
    const markup = locale === 'en' ? englishMarkup : canonicalMarkup;
    const document = locale === 'en' ? localizeShell(publicShell, markup.translate) : publicShell;
    const head = seoMetadata(pathname, { filtered, locale, translate: markup.translate });
    // Nền Tết chỉ trong khung Tết; trang dựng sẵn cho Hostinger lấy theo ngày build, trình duyệt tự sửa lại theo ngày thật.
    const tet = tetThemeOn() && (['home', 'about', 'explore'].includes(page.key) || page.style || page.article) ? ['is-tet-public'] : [];
    const bodyClass = [...(page.key === 'home' ? ['is-home'] : page.key === 'about' ? ['is-about'] : []), ...tet].join(' ');
    const preload = page.key === 'home'
      ? `\n<link rel="preload" as="image" href="${homeHeroImage}" fetchpriority="high" />`
      : '';
    return document.replace('<html lang="vi">', `<html lang="${locale}">`)
      .replace(/<meta name="description"[^>]*>/i, '')
      .replace(shellTitle, () => `<title>${escapeHtml(head.title)}</title>${preload}\n${head.html}`)
      .replace('<body>', () => bodyClass ? `<body class="${bodyClass}">` : '<body>')
      .replace('data-i18n="shell.announcement" hidden', 'data-i18n="shell.announcement"')
      .replace('id="site-header"></header>', () => `id="site-header">${publicHeader(markup)}</header>`)
      .replace('id="site-footer"></footer>', () => `id="site-footer">${publicFooter(markup)}</footer>`)
      .replace('<main id="main" tabindex="-1"></main>', () =>
        `<main id="main" tabindex="-1" data-seo-page="${page.key}">${publicBody(page, markup)}</main>`);
  }
  const text = key => escapeHtml(canonicalUiText(key));
  return renderAppDocument(publicShell, { noindex: true })
    .replace(shellTitle, () => `<title>${text('system.error.notFound')} · Momevia</title>`)
    .replace('<main id="main" tabindex="-1"></main>', () => `<main id="main" tabindex="-1">${renderNotFound(text)}</main>`);
}
