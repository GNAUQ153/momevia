import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import { renderAppDocument, renderSeoDocument } from '../../../../web/js/shared/seo-document.js';
import { SEO_ORIGIN, SEO_PAGES, localizedSeoPath, seoAlternates } from '../../../../web/js/shared/seo-routes.js';

const web = new URL('../../../../web/', import.meta.url);
const shell = fs.readFileSync(new URL('index.html', web), 'utf8');

test('Trang dựng sẵn chỉ gắn nền Tết đến hết 21/2/2027 theo giờ Việt Nam', (t) => {
  const bodyClass = (now, path) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
    try {
      return new JSDOM(renderSeoDocument(shell, path)).window.document.body.className;
    } finally {
      t.mock.timers.reset();
    }
  };
  assert.equal(bodyClass('2027-02-21T16:59:59Z', '/'), 'is-home is-tet-public');
  assert.equal(bodyClass('2027-02-21T16:59:59Z', '/about'), 'is-about is-tet-public');
  assert.equal(bodyClass('2027-02-21T16:59:59Z', '/explore'), 'is-tet-public');
  for (const path of ['/thiep-sinh-nhat', '/thiep-cuoi', '/en/birthday-cards', '/loi-chuc-sinh-nhat']) {
    assert.equal(bodyClass('2027-02-21T16:59:59Z', path), 'is-tet-public', path);
    assert.equal(bodyClass('2027-02-21T17:00:00Z', path), '', path);
  }
  assert.equal(bodyClass('2027-02-21T17:00:00Z', '/'), 'is-home');
  assert.equal(bodyClass('2027-02-21T17:00:00Z', '/about'), 'is-about');
  assert.equal(bodyClass('2027-02-21T17:00:00Z', '/explore'), '');
});

test('Link theo dịp nằm ở chân trang dựng sẵn, không còn hàng link trong Trang chủ và Khám phá', () => {
  const expected = ['/thiep-sinh-nhat', '/thiep-moi-sinh-nhat', '/thiep-cuoi', '/huong-dan-tao-thiep-online', '/loi-chuc-sinh-nhat'];
  for (const pathname of ['/', '/explore', '/about', '/thiep-cuoi']) {
    const { window } = new JSDOM(renderSeoDocument(shell, pathname));
    const { document } = window;
    const links = [...document.querySelectorAll('#site-footer .footer-column--occasions a')].map(link => link.getAttribute('href'));
    assert.deepEqual(links, expected, pathname);
    assert.equal(document.querySelector('#site-footer h3').textContent, 'Thiệp cho các dịp', pathname);
    if (pathname === '/' || pathname === '/explore') assert.equal(document.querySelector('main :is(.seo-occasion-links, .seo-more)'), null, pathname);
    window.close();
  }
});

test('Hàng mẫu gợi ý và nút sao chép chờ JS: ẩn trong HTML dựng sẵn, ghi sẵn dịp và loại thiệp', () => {
  for (const [pathname, style, cardType, copies] of [
    ['/thiep-cuoi', 'wedding', 'invitation', 2],
    ['/en/birthday-cards', 'birthday', 'greeting', 2],
    ['/loi-chuc-sinh-nhat', 'birthday', 'greeting', 8],
    ['/huong-dan-tao-thiep-online', '', '', 0],
  ]) {
    const { window } = new JSDOM(renderSeoDocument(shell, pathname));
    const { document } = window;
    const row = document.querySelector('main [data-seo-suggested]');
    assert.ok(row?.hidden, pathname);
    assert.equal(row.dataset.style, style, pathname);
    assert.equal(row.dataset.cardType, cardType, pathname);
    const buttons = [...document.querySelectorAll('main [data-seo-copy]')];
    assert.equal(buttons.length, copies, pathname);
    assert.ok(buttons.every(button => button.hidden && button.closest('.seo-quote').querySelector('blockquote')), pathname);
    window.close();
  }
});

test('Public HTML renders distinct heads, real links, and verified public social images without JS', async () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const page of SEO_PAGES) {
    const html = renderSeoDocument(shell, page.path);
    assert.doesNotMatch(html, /gift-share-meta|\{\{GIFT_(?:URL_META|IMAGE_URL)\}\}/);
    const { window } = new JSDOM(html);
    const { document } = window;
    const canonical = new URL(page.path, SEO_ORIGIN).href;
    assert.equal(document.documentElement.lang, page.locale ?? 'vi');
    assert.equal(document.querySelectorAll('h1').length, 1);
    assert.equal(document.querySelectorAll('head title').length, 1);
    assert.equal(document.querySelectorAll('meta[name="description"]').length, 1);
    assert.equal(document.querySelectorAll('link[rel="canonical"]').length, 1);
    assert.equal(document.querySelector('link[rel="canonical"]').href, canonical);
    assert.deepEqual([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(link => [link.hreflang, link.href]),
      seoAlternates(page).map(alternate => [alternate.locale, new URL(alternate.path, SEO_ORIGIN).href]));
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
      const hero = document.querySelector('.tet-hero__drum');
      const preload = document.querySelector('link[rel="preload"][as="image"]');
      assert.equal(hero.getAttribute('fetchpriority'), 'high');
      assert.equal(preload.getAttribute('href'), hero.getAttribute('src'));
      // Không còn ảnh dê ẩn trong đầu trang; bản 800 chỉ dùng làm ảnh chia sẻ (og:image).
      assert.equal(document.querySelector('.tet-hero__goat'), null);
      assert.equal(document.querySelector('meta[property="og:image"]').content, 'https://momevia.io.vn/assets/tet-hero-goat-800.webp');
      assert.equal((await sharp(fs.readFileSync(new URL('assets/tet-hero-goat-800.webp', web))).metadata()).width, 800);
      for (const section of ['.tet-hero', '.landing-interactive', '.landing-guide', '.landing-closing']) {
        assert.equal(document.querySelectorAll(section + ' [data-home-create][disabled]').length, 1);
      }
      assert.equal(document.querySelectorAll('.tet-hero__cloud').length, 6);
      assert.ok(document.querySelector('[data-tet-collection]'));
    }
    if (page.style || page.article) {
      const data = JSON.parse(script.textContent);
      assert.equal(data['@type'], 'BreadcrumbList');
      assert.equal(data.itemListElement.at(-1).item, canonical);
      assert.equal(document.querySelector('[aria-current="page"]').textContent, data.itemListElement.at(-1).name);
    }
    if (page.style) {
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

test('Birthday variants have independent localized documents and a bidirectional language link', () => {
  const pages = [
    ['/thiep-sinh-nhat', 'vi', 'Tạo thiệp chúc mừng sinh nhật online', '/en/birthday-cards'],
    ['/en/birthday-cards', 'en', 'Create a birthday greeting card online', '/thiep-sinh-nhat'],
  ];
  for (const [pathname, locale, heading, alternate] of pages) {
    const { window } = new JSDOM(renderSeoDocument(shell, pathname));
    const { document } = window;
    assert.equal(document.documentElement.lang, locale);
    assert.equal(document.querySelector('h1').textContent, heading);
    assert.equal(document.querySelector('main a[hreflang]'), null);
    assert.ok([...document.querySelectorAll('link[rel="alternate"][hreflang]')].some(link => new URL(link.href).pathname === alternate));
    assert.equal(document.querySelectorAll('link[rel="alternate"]').length, 2);
    window.close();
  }
});

test('The two editorial pages have distinct tasks, actionable links, and no sample account data', () => {
  for (const [pathname, target, sections, quotes] of [
    ['/huong-dan-tao-thiep-online', '/explore', 5, 0],
    ['/loi-chuc-sinh-nhat', '/explore?style=birthday&cardType=greeting', 4, 8],
  ]) {
    const { window } = new JSDOM(renderSeoDocument(shell, pathname));
    const { document } = window;
    assert.equal(document.querySelector('.seo-article [data-seo-cta]').getAttribute('href'), target);
    assert.equal(document.querySelectorAll('.seo-article :is(.seo-guide, .seo-wishes) h2').length, sections);
    assert.equal(document.querySelectorAll('.seo-article blockquote').length, quotes);
    assert.ok(document.querySelector('.seo-article a[href="/thiep-sinh-nhat"]'));
    assert.equal(document.querySelectorAll('link[rel="alternate"]').length, 0);
    window.close();
  }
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

test('Links to a language-pinned page open the version in the reader language', () => {
  assert.equal(localizedSeoPath('/thiep-sinh-nhat', 'en'), '/en/birthday-cards');
  assert.equal(localizedSeoPath('/thiep-sinh-nhat/', 'en'), '/en/birthday-cards');
  assert.equal(localizedSeoPath('/en/birthday-cards', 'vi'), '/thiep-sinh-nhat');
  assert.equal(localizedSeoPath('/thiep-sinh-nhat', 'vi'), '/thiep-sinh-nhat');
  // Trang không cố định ngôn ngữ hoặc không có bản dịch giữ nguyên đường dẫn.
  for (const path of ['/thiep-cuoi', '/loi-chuc-sinh-nhat', '/explore', '/studio']) assert.equal(localizedSeoPath(path, 'en'), path);
});
