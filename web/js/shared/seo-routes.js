export const SEO_ORIGIN = 'https://momevia.io.vn';
export const SEO_ARTIFACT_DIR = 'assets/app/seo';
export const SEO_FILTERED_ARTIFACT = 'explore-filtered.html';
export const SEO_NOT_FOUND_ARTIFACT = '404.html';
export const SEO_NOINDEX_ARTIFACT = 'noindex.html';

const envelopeImage = (name, open = false) => [`/assets/card-studio/occasion-art/${name}-${open ? 'open' : 'closed'}.webp`, 550, open ? 510 : 390];

export const SEO_PAGES = [
  { path: '/', key: 'home', image: ['/assets/tet-hero-goat-800.webp', 800, 827] },
  { path: '/explore', key: 'explore', image: envelopeImage('editorial-noir') },
  { path: '/about', key: 'about', image: ['/assets/momevia-mark.webp', 192, 89] },
  { path: '/thiep-sinh-nhat', key: 'birthdayGreeting', locale: 'vi', style: 'birthday', cardType: 'greeting', image: envelopeImage('cherry-post') },
  { path: '/thiep-moi-sinh-nhat', key: 'birthdayInvitation', style: 'birthday', cardType: 'invitation', image: envelopeImage('editorial-noir', true) },
  { path: '/thiep-cuoi', key: 'weddingInvitation', style: 'wedding', cardType: 'invitation', image: envelopeImage('ivory-romance', true) },
  { path: '/huong-dan-tao-thiep-online', key: 'cardGuide', article: true, image: envelopeImage('editorial-noir', true) },
  { path: '/loi-chuc-sinh-nhat', key: 'birthdayWishes', article: true, image: envelopeImage('cherry-post', true) },
  { path: '/en/birthday-cards', key: 'birthdayGreetingEn', copyKey: 'birthdayGreeting', locale: 'en',
    style: 'birthday', cardType: 'greeting', image: envelopeImage('cherry-post') },
];

export const EXPLORE_FILTER_KEYS = ['style', 'cardType', 'source', 'page'];
export const PRIVATE_GIFT_ROBOTS = 'noindex, nofollow, noarchive';
export const PRIVATE_GIFT_PREFIX = /^\/(?:g|success)(?:\/|$)/;

const legacyRoutes = [
  { pattern: /^\/(?:template(?:\/[^/]+)?|favorites|creator|pricing)\/?$/, kind: 'alias', target: '/explore' },
  { pattern: /^\/create(?:\/[^/]+)?\/?$/, kind: 'alias', target: '/design/new' },
  { pattern: /^\/payment-result\/?$/, kind: 'utility', target: '/studio' },
];

// SPA document routes. The API, private Marketing document and static files
// have their own dispatch before this table. The same patterns drive Hostinger.
export const APP_ROUTES = [
  ...legacyRoutes,
  { pattern: /^\/community\/?$/, kind: 'alias' },
  { pattern: /^\/(?:authors|community\/works)\/[^/]+\/?$/, kind: 'public' },
  { pattern: /^\/policies\/(?:general|payment|privacy|content)\/?$/, kind: 'public' },
  { pattern: /^\/(?:login|register|recover|verify-email|account-sessions|support|privacy-center)\/?$/, kind: 'utility' },
  { pattern: /^\/(?:design|to)\/[^/]+\/?$/, kind: 'utility' },
  { pattern: /^\/studio(?:\/(?:inbox|creator(?:\/(?:works|statement))?|card-plan\/[^/]+))?\/?$/, kind: 'utility' },
  {
    pattern: /^\/admin(?:\/(?:support|privacy|reports|accounts|studio-catalog|studio-resources|featured|card-plan|vouchers|plan-orders|gifts|operations|audit|community|payments|journey))?\/?$/,
    kind: 'utility',
  },
  { pattern: /^\/admin\/studio-catalog\/set\/[^/]+\/(?:edit|new)\/?$/, kind: 'utility' },
  { pattern: /^\/(?:g|success)\/[^/]+\/?$/, kind: 'private' },
];

export function seoPage(pathname) {
  return SEO_PAGES.find(page => page.path === pathname);
}

export function seoArtifact(pathname) {
  const page = seoPage(pathname);
  return page && `${page.key}.html`;
}

export const seoCopyKey = page => page.copyKey ?? page.key;

export function seoAlternates(page) {
  return page.locale ? SEO_PAGES.filter(other => other.locale && seoCopyKey(other) === seoCopyKey(page)) : [];
}

/**
 * Trang SEO cố định ngôn ngữ có bản ở ngôn ngữ `locale` thì trả đường dẫn bản đó; còn lại giữ nguyên.
 * Liên kết trong trang luôn trỏ bản tiếng Việt (HTML dựng sẵn), nên khi bấm cần đổi theo ngôn ngữ người xem.
 */
export function localizedSeoPath(pathname, locale) {
  const page = seoPage(canonicalSeoPath(pathname) ?? pathname);
  if (!page?.locale || page.locale === locale) return pathname;
  return seoAlternates(page).find(other => other.locale === locale)?.path ?? pathname;
}

export function occasionBreadcrumb(page) {
  return [
    { path: '/', label: 'shell.nav.home' },
    { path: '/explore', label: 'shell.nav.explore' },
    { path: page.path, label: `seo.${seoCopyKey(page)}.label` },
  ];
}

export function canonicalSeoPath(pathname) {
  if (pathname === '/index.html') return '/';
  const cleanPath = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return seoPage(cleanPath)?.path;
}

export function legacyAliasTarget(pathname) {
  return legacyRoutes.find(route => route.pattern.test(pathname))?.target;
}

export function matchPageRoute(pathname) {
  if (canonicalSeoPath(pathname)) return 'seo';
  return APP_ROUTES.find(route => route.pattern.test(pathname))?.kind ?? 'not-found';
}

export function isFilteredExplore(pathname, searchParams) {
  return canonicalSeoPath(pathname) === '/explore' && EXPLORE_FILTER_KEYS.some(key => searchParams.has(key));
}

export function robotsText() {
  return `User-agent: *\nAllow: /\nSitemap: ${SEO_ORIGIN}/sitemap.xml\n`;
}

const xmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

export function sitemapXml() {
  const urls = new Set(SEO_PAGES.map(page => new URL(page.path, SEO_ORIGIN).href));
  const entries = [...urls].map(url => `  <url><loc>${url.replace(/[&<>"']/g, char => xmlEntities[char])}</loc></url>`);
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries, '</urlset>', ''].join('\n');
}
