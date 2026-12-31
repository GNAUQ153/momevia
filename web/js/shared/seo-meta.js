import { canonicalUiText, escapeHtml } from './locale.js';
import { SEO_ORIGIN, seoPage, seoCopyKey, seoAlternates, occasionBreadcrumb } from './seo-routes.js';

export function seoMetadata(pathname, { filtered = false, locale = 'vi', translate = canonicalUiText } = {}) {
  const page = seoPage(pathname);
  if (!page) return null;
  const prefix = `seo.${seoCopyKey(page)}`;
  const title = translate(`${prefix}.title`);
  const description = translate(`${prefix}.description`);
  const [imagePath, width, height] = page.image;
  const image = new URL(imagePath, SEO_ORIGIN).href;
  const canonical = new URL(page.path, SEO_ORIGIN).href;
  const alt = translate(`${prefix}.imageAlt`);
  const meta = (attribute, name, value) => `<meta ${attribute}="${name}" content="${escapeHtml(value)}" data-seo-head />`;
  const og = (name, value) => meta('property', `og:${name}`, value);
  const twitter = (name, value) => meta('name', `twitter:${name}`, value);
  const jsonLd = page.key === 'home' ? {
    '@context': 'https://schema.org', '@type': 'WebSite', name: 'Momevia', url: canonical,
  } : page.style || page.article ? {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: occasionBreadcrumb(page).map(({ path, label }, index) => ({
      '@type': 'ListItem', position: index + 1, name: translate(label), item: new URL(path, SEO_ORIGIN).href,
    })),
  } : null;
  const html = [
    meta('name', 'description', description),
    ...(filtered ? [meta('name', 'robots', 'noindex')] : [
      `<link rel="canonical" href="${escapeHtml(canonical)}" data-seo-head />`, og('url', canonical),
      ...seoAlternates(page).map(alternate => `<link rel="alternate" hreflang="${alternate.locale}" href="${escapeHtml(new URL(alternate.path, SEO_ORIGIN).href)}" data-seo-head />`),
    ]),
    og('type', 'website'), og('site_name', 'Momevia'), og('title', title), og('description', description),
    og('locale', locale === 'en' ? 'en_US' : 'vi_VN'),
    og('image', image), og('image:type', 'image/webp'), og('image:width', width), og('image:height', height), og('image:alt', alt),
    twitter('card', 'summary_large_image'), twitter('title', title), twitter('description', description),
    twitter('image', image), twitter('image:alt', alt),
    ...(jsonLd ? [`<script type="application/ld+json" data-seo-head>${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`] : []),
  ].join('\n');
  return { title, html };
}
