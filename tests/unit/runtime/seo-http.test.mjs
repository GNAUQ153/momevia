import assert from 'node:assert/strict';
import { mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { createGatewayServer } from '../../../src/gateway/app.mjs';
import { readMatchingSeoArtifact, staticFile } from '../../../src/gateway/static.mjs';
import { createAdminSections } from '../../../web/js/app/admin-sections.js';
import { legalPages } from '../../../web/js/pages/policies.js';
import { renderAppDocument } from '../../../web/js/shared/seo-document.js';
import {
  canonicalSeoPath, legacyAliasTarget, matchPageRoute, PRIVATE_GIFT_ROBOTS, SEO_ARTIFACT_DIR, SEO_ORIGIN,
  SEO_PAGES, seoArtifact,
} from '../../../web/js/shared/seo-routes.js';

const serverConfig = { baseUrl: 'https://seo-fixture.example' };
const slug = 'seo-qa-fictional-card';

async function openServer(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return (path, method = 'GET') => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, redirect: 'manual' });
}

test('the shared document allowlist covers live SPA destinations, policies and supported aliases', () => {
  for (const { href } of createAdminSections({})) assert.equal(matchPageRoute(href), 'utility', href);
  for (const id of Object.keys(legalPages)) assert.equal(matchPageRoute(`/policies/${id}`), 'public', id);
  for (const href of [
    '/design/new', '/design/fixture-id', '/studio', '/studio/inbox', '/studio/creator', '/studio/creator/statement',
    '/studio/creator/works', '/studio/card-plan/order-fixture', '/admin/studio-catalog/set/set-fixture/edit',
    '/admin/studio-catalog/set/set-fixture/new', '/privacy-center', '/account-sessions', '/admin/payments',
    '/admin/journey', '/admin/community', '/support', '/to/recipient-fixture',
  ]) assert.equal(matchPageRoute(href), 'utility', href);
  for (const href of ['/authors/fixture-author', '/community/works/fixture-work']) {
    assert.equal(matchPageRoute(href), 'public', href);
  }
  assert.equal(matchPageRoute('/community'), 'alias');
  assert.equal(legacyAliasTarget('/template/the-last-chapter-v2'), '/explore');
  assert.equal(legacyAliasTarget('/create/previous-card'), '/design/new');
  assert.equal(legacyAliasTarget('/payment-result'), '/studio');
  assert.equal(canonicalSeoPath('/index.html'), '/');
  for (const path of ['/explore/sai', '/about/sai', '/studio/creator/sai', '/author/sai', '/admin/marketing']) {
    assert.equal(matchPageRoute(path), 'not-found', path);
  }
});

test('an older application shell loses home metadata and keeps its reader marker', () => {
  const shell = '<html><head><title data-i18n="shell.meta.homeTitle">Old home title</title>' +
    '<meta name="description" data-i18n-content="shell.meta.homeDescription" content="Old home description" />' +
    '<!-- gift-share-meta {{GIFT_URL_META}} {{GIFT_IMAGE_URL}} gift-share-meta --></head><body></body></html>';
  const html = renderAppDocument(shell, { robots: PRIVATE_GIFT_ROBOTS });
  assert.match(html, /<title>Momevia<\/title>/);
  assert.doesNotMatch(html, /Old home title|Old home description|shell\.meta\.home/);
  assert.match(html, /<!-- gift-share-meta \{\{GIFT_URL_META\}\} \{\{GIFT_IMAGE_URL\}\} gift-share-meta -->/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow, noarchive"/);
});

test('an SEO artifact is used only with a shell carrying the same client revision', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'momevia-seo-revision-'));
  const file = path.join(directory, 'explore.html');
  t.after(async () => {
    await unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(directory);
  });
  const marker = char => `<!-- momevia-client-source: ${char.repeat(64)} -->`;
  const html = `<h1>Fixture Explore</h1>${marker('a')}`;
  assert.equal(await readMatchingSeoArtifact(marker('a'), file), undefined);
  await writeFile(file, html, 'utf8');
  assert.equal(await readMatchingSeoArtifact(marker('a'), file), html);
  assert.equal(await readMatchingSeoArtifact(marker('b'), file), undefined);
  assert.equal(await readMatchingSeoArtifact('<title>Unmarked shell</title>', file), undefined);
});

for (const preferSourceClient of [true, false]) {
  test(`SEO documents preserve HTTP status, canonical URLs, MIME and HEAD (${preferSourceClient ? 'source' : 'build preferred'})`, async t => {
    const get = await openServer(t, createServer((req, res) => staticFile(req, res, new URL(req.url, serverConfig.baseUrl),
      { ...serverConfig, preferSourceClient })));

    const urls = SEO_PAGES.map(({ path }) => new URL(path, SEO_ORIGIN).href);
    const robots = await get('/robots.txt');
    assert.equal(robots.status, 200);
    assert.equal(robots.headers.get('content-type'), 'text/plain; charset=utf-8');
    const rules = await robots.text();
    assert.ok(rules.includes(`Sitemap: ${SEO_ORIGIN}/sitemap.xml\n`));
    assert.doesNotMatch(rules, /^Disallow:/m);

    const sitemap = await get('/sitemap.xml');
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers.get('content-type'), /^application\/xml\b/);
    const document = new JSDOM(await sitemap.text(), { contentType: 'application/xml' }).window.document;
    assert.equal(document.documentElement.namespaceURI, 'http://www.sitemaps.org/schemas/sitemap/0.9');
    assert.deepEqual([...document.querySelectorAll('loc')].map(element => element.textContent), urls);
    assert.equal(new Set(urls).size, urls.length);
    for (const href of urls) {
      const url = new URL(href);
      assert.equal(url.origin, SEO_ORIGIN);
      assert.equal(url.search + url.hash, '');
      assert.equal(canonicalSeoPath(url.pathname), url.pathname);
    }
    assert.equal(document.querySelector('lastmod'), null);

    for (const { path } of SEO_PAGES) {
      const response = await get(`${path}?utm_source=fixture`);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8', path);
      assert.equal(response.headers.get('x-robots-tag'), null, path);
      const html = await response.text();
      const location = new URL(path, SEO_ORIGIN).href;
      assert.equal(new JSDOM(html).window.document.querySelector('link[rel="canonical"]')?.getAttribute('href'), location, path);
      assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, path);
    }

    const aliases = [['/index.html', '/'], ...SEO_PAGES.filter(({ path }) => path !== '/').map(({ path }) => [`${path}/`, path])];
    for (const [from, target] of aliases) {
      for (const method of ['GET', 'HEAD']) {
        const response = await get(`${from}?utm_source=a%2Fb`, method);
        assert.equal(response.status, 301, from);
        assert.equal(response.headers.get('location'), `${target}?utm_source=a%2Fb`, from);
        assert.equal(await response.text(), '', from);
      }
    }

    for (const target of ['/robots.txt', '/sitemap.xml', ...SEO_PAGES.map(({ path }) => path)]) {
      const head = await get(target, 'HEAD');
      assert.equal(head.status, 200, target);
      assert.equal(await head.text(), '', target);
    }

    for (const query of ['style=birthday', 'cardType=invitation', 'source=community', 'page=2', '%73tyle=&utm_source=fixture']) {
      const response = await get(`/explore?${query}`);
      assert.equal(response.status, 200, query);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex', query);
      const html = await response.text();
      const head = new JSDOM(html).window.document.head;
      assert.equal(head.querySelector('meta[name="robots"]')?.getAttribute('content'), 'noindex');
      assert.equal(head.querySelector('link[rel="canonical"]'), null);
    }

    for (const path of ['/explore/sai', '/this-seo-fixture-does-not-exist']) {
      const response = await get(path);
      assert.equal(response.status, 404, path);
      assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8', path);
      assert.doesNotMatch(await response.text(), /<link rel="canonical"/);
      const head = await get(path, 'HEAD');
      assert.equal(head.status, 404, path);
      assert.equal(await head.text(), '', path);
    }
    for (const path of ['/assets/missing-seo-fixture.webp', '/assets/app/index.html', `/${SEO_ARTIFACT_DIR}/${seoArtifact('/')}`]) {
      const response = await get(path);
      assert.equal(response.status, 404, path);
      assert.doesNotMatch(await response.text(), /<html\b/);
    }
    for (const path of ['/community/works/fixture', '/policies/privacy', '/authors/fixture', '/template/the-last-chapter-v2']) {
      const response = await get(path);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get('x-robots-tag'), null, path);
      assert.doesNotMatch(await response.text(), /<link rel="canonical"/);
    }
    for (const path of ['/login', '/design/new', '/studio/creator/works', '/studio/inbox', '/studio/card-plan/fixture', '/admin']) {
      const response = await get(path);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex', path);
      const html = await response.text();
      const head = new JSDOM(html).window.document.head;
      assert.equal(head.querySelector('meta[name="robots"]')?.getAttribute('content'), 'noindex', path);
      assert.equal(head.querySelector('link[rel="canonical"]'), null, path);
    }

    for (const query of ['', '?invite=synthetic-invite', '?r=synthetic-receipt', '?%69nvite=']) {
      const path = `/g/${slug}`;
      const response = await get(path + query);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('x-robots-tag'), PRIVATE_GIFT_ROBOTS);
      const html = await response.text();
      assert.ok(html.includes(`${serverConfig.baseUrl}/api/gifts/gifts/${slug}/share-preview.jpg`));
      assert.equal(html.includes(`<meta property="og:url" content="${serverConfig.baseUrl}${path}"`), query === '');
      assert.doesNotMatch(html, /rel="canonical"|application\/ld\+json|synthetic-invite|synthetic-receipt/);
      const styles = html.match(/<link id="app-fonts" rel="stylesheet" href="([^"]+)"[^>]+data-reader-css="([^"]+)"/);
      if (styles) assert.equal(styles[1], styles[2]);
    }
    for (const [path, status] of [[`/success/${slug}`, 200], [`/g/${slug}/sai`, 404]]) {
      const response = await get(path);
      assert.equal(response.status, status);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('x-robots-tag'), PRIVATE_GIFT_ROBOTS);
      assert.doesNotMatch(await response.text(), /rel="canonical"|application\/ld\+json|share-preview\.jpg/);
    }
  });
}

test('legacy gateway keeps the API and private document ahead of SEO routing', async t => {
  const get = await openServer(t, createGatewayServer(serverConfig, []));
  for (const method of ['GET', 'HEAD']) {
    const api = await get('/api/seo-fixture-missing', method);
    assert.equal(api.status, 404);
    assert.match(api.headers.get('content-type'), /^application\/json\b/);
    if (method === 'HEAD') assert.equal(await api.text(), '');
    assert.equal((await get('/%ZZ', method)).status, 400);
    const privatePage = await get('/admin/marketing', method);
    assert.equal(privatePage.status, 404);
    assert.equal(privatePage.headers.get('cache-control'), 'private, no-store');
    assert.equal(await privatePage.text(), '');
  }
});
