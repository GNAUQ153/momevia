import { canonicalUiText, escapeHtml } from './locale.js';
import { seoPage } from './seo-routes.js';
import { seoMetadata } from './seo-meta.js';
import { publicBody, publicHeader } from './marketing/public-markup.js';

const shellTitle = /<title\b[^>]*>[\s\S]*?<\/title>/i;

export function renderAppDocument(shell, { noindex = false, robots = noindex ? 'noindex' : '' } = {}) {
  shell = shell.replace(/<title\b[^>]*data-i18n="shell\.meta\.homeTitle"[^>]*>[\s\S]*?<\/title>/i, '<title>Momevia</title>')
    .replace(/<meta name="description"[^>]*data-i18n-content="shell\.meta\.homeDescription"[^>]*>/i,
      () => `<meta name="description" content="${escapeHtml(canonicalUiText('shell.meta.description'))}" />`);
  if (!robots) return shell;
  return shell.replace('</head>', `<meta name="robots" content="${escapeHtml(robots)}" data-seo-head />\n</head>`);
}

export function renderNotFound(text) {
  return `<section class="section"><div class="container">
    <div class="empty-state empty-state--panel">
      <h1>${text('system.error.title')}</h1>
      <p>${text('system.error.notFound')}</p>
      <a class="btn btn--dark" href="/" data-link>${text('common.actions.home')}</a>
    </div>
  </div></section>`;
}

export function renderSeoDocument(shell, pathname, { filtered = false } = {}) {
  // The private share template belongs only to the app shell used by the reader.
  const publicShell = shell.replace(/<!-- gift-share-meta[\s\S]*?gift-share-meta -->/, '');
  const page = seoPage(pathname);
  if (page) {
    const head = seoMetadata(pathname, { filtered });
    const bodyClass = page.key === 'home' ? 'is-home' : page.key === 'about' ? 'is-about' : '';
    return publicShell.replace(/<meta name="description"[^>]*>/i, '')
      .replace(shellTitle, () => `<title>${escapeHtml(head.title)}</title>\n${head.html}`)
      .replace('<body>', () => bodyClass ? `<body class="${bodyClass}">` : '<body>')
      .replace('data-i18n="shell.announcement" hidden', 'data-i18n="shell.announcement"')
      .replace('id="site-header"></header>', () => `id="site-header">${publicHeader()}</header>`)
      .replace('<main id="main" tabindex="-1"></main>', () =>
        `<main id="main" tabindex="-1" data-seo-page="${page.key}">${publicBody(page)}</main>`);
  }
  const text = key => escapeHtml(canonicalUiText(key));
  return renderAppDocument(publicShell, { noindex: true })
    .replace(shellTitle, () => `<title>${text('system.error.notFound')} · Momevia</title>`)
    .replace('<main id="main" tabindex="-1"></main>', () => `<main id="main" tabindex="-1">${renderNotFound(text)}</main>`);
}
