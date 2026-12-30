import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import { renderAppDocument, renderSeoDocument } from '../../../../web/js/shared/seo-document.js';
import { SEO_ORIGIN, SEO_PAGES } from '../../../../web/js/shared/seo-routes.js';

const web = new URL('../../../../web/', import.meta.url);
const shell = fs.readFileSync(new URL('index.html', web), 'utf8');

test('Public HTML renders distinct heads, real links, and verified public social images without JS', async () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const page of SEO_PAGES) {
    const html = renderSeoDocument(shell, page.path);
    assert.doesNotMatch(html, /gift-share-meta|\{\{GIFT_(?:URL_META|IMAGE_URL)\}\}/);
    const { window } = new JSDOM(html);
    const { document } = window;
    const canonical = new URL(page.path, SEO_ORIGIN).href;
    assert.equal(document.querySelectorAll('h1').length, 1);
    assert.equal(document.querySelectorAll('head title').length, 1);
    assert.equal(document.querySelectorAll('meta[name="description"]').length, 1);
    assert.equal(document.querySelectorAll('link[rel="canonical"]').length, 1);
    assert.equal(document.querySelector('link[rel="canonical"]').href, canonical);
    assert.ok(document.querySelector('main a[href]'));
    assert.equal(document.querySelector('meta[name="robots"]'), null);
    assert.doesNotMatch(document.querySelector('main').innerHTML, /data-design-sets-count|data-home-sale[^>]*>\s*[^<]+|\/api\/gifts\/gifts\//);
    const og = name => document.querySelector(`meta[property="og:${name}"]`).content;
    assert.equal(og('url'), canonical);
    assert.equal(document.querySelector('meta[name="twitter:image"]').content, og('image'));
    const imageUrl = new URL(og('image'));
    assert.equal(imageUrl.origin, SEO_ORIGIN);
    assert.ok(imageUrl.pathname.startsWith('/assets/'));
    const { width, height, format } = await sharp(fs.readFileSync(new URL(`.${imageUrl.pathname}`, web))).metadata();
    assert.equal(og('image:width'), String(width));
    assert.equal(og('image:height'), String(height));
    assert.equal(og('image:type'), `image/${format}`);
    assert.ok(og('image:alt'));
    titles.add(document.title);
    descriptions.add(document.querySelector('meta[name="description"]').content);
    const script = document.querySelector('script[type="application/ld+json"]');
    if (page.path === '/') {
      assert.equal(JSON.parse(script.textContent)['@type'], 'WebSite');
      assert.equal(document.querySelector('.tet-hero__goat').getAttribute('fetchpriority'), 'high');
      for (const image of document.querySelectorAll('.tet-hero__branch, .tet-hero__petal')) {
        assert.equal(image.getAttribute('loading'), 'lazy');
        assert.equal(image.getAttribute('fetchpriority'), 'low');
      }
    }
    if (page.style) {
      const data = JSON.parse(script.textContent);
      assert.equal(data['@type'], 'BreadcrumbList');
      assert.equal(data.itemListElement.at(-1).item, canonical);
      assert.equal(document.querySelector('[aria-current="page"]').textContent, data.itemListElement.at(-1).name);
      assert.equal(document.querySelector('[data-seo-cta]').getAttribute('href'),
        `/explore?style=${page.style}&cardType=${page.cardType}`);
      assert.equal(document.querySelectorAll('main blockquote').length, 2);
      assert.equal(document.querySelectorAll('main details').length, 2);
    }
    window.close();
  }
  assert.equal(titles.size, SEO_PAGES.length);
  assert.equal(descriptions.size, SEO_PAGES.length);
});

test('Filtered catalog, 404 and neutral app shell have independent indexing policy', () => {
  const filtered = new JSDOM(renderSeoDocument(shell, '/explore', { filtered: true }));
  assert.equal(filtered.window.document.querySelector('meta[name="robots"]').content, 'noindex');
  assert.equal(filtered.window.document.querySelector('link[rel="canonical"], meta[property="og:url"]'), null);
  assert.equal(filtered.window.document.querySelectorAll('h1').length, 1);
  filtered.window.close();

  const notFoundHtml = renderSeoDocument(shell, '/explore/missing');
  assert.doesNotMatch(notFoundHtml, /gift-share-meta|\{\{GIFT_(?:URL_META|IMAGE_URL)\}\}/);
  const notFound = new JSDOM(notFoundHtml);
  assert.equal(notFound.window.document.querySelector('meta[name="robots"]').content, 'noindex');
  assert.equal(notFound.window.document.querySelector('link[rel="canonical"], meta[property="og:image"]'), null);
  assert.equal(notFound.window.document.querySelector('main a').getAttribute('href'), '/');
  notFound.window.close();

  const app = new JSDOM(renderAppDocument(shell, { noindex: true }));
  assert.equal(app.window.document.title, 'Momevia');
  assert.equal(app.window.document.querySelector('main').children.length, 0);
  assert.equal(app.window.document.querySelector('link[rel="canonical"], meta[property="og:image"]'), null);
  assert.match(renderAppDocument(shell), /<!-- gift-share-meta/);
  app.window.close();
});
