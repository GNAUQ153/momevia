import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderHostingerHtaccess } from '../../../../scripts/build/hostinger.mjs';
import {
  EXPLORE_FILTER_KEYS, SEO_ARTIFACT_DIR, SEO_FILTERED_ARTIFACT, SEO_NOINDEX_ARTIFACT,
  SEO_NOT_FOUND_ARTIFACT, SEO_ORIGIN, SEO_PAGES, seoArtifact,
} from '../../../../web/js/shared/seo-routes.js';

const template = readFileSync(new URL('../../../../deploy/hostinger/.htaccess', import.meta.url), 'utf8');
const htaccess = renderHostingerHtaccess(template);
const rules = [...htaccess.matchAll(/^RewriteRule (\S+) (\S+) \[([^\]]+)\]$/gm)]
  .map(([, pattern, target, flags]) => ({ pattern: new RegExp(pattern), target, flags }));
const documentFor = route => rules.find(rule => rule.flags === 'END' && rule.pattern.test(route.slice(1)))?.target;

test('Hostinger maps canonical documents and preserves valid application deep links', () => {
  assert.doesNotMatch(htaccess, /# MOMEVIA_[A-Z_]+/);
  for (const { path } of SEO_PAGES) {
    if (path === '/explore') continue; // The filtered rule is tested separately.
    assert.equal(documentFor(path), `${SEO_ARTIFACT_DIR}/${seoArtifact(path)}`, path);
  }
  for (const route of ['/explore/sai', '/about/sai', '/not-a-momevia-page', '/studio/creator/works/sai', '/assets/app/index.html']) {
    assert.equal(documentFor(route), undefined, route);
  }
  for (const route of ['/studio/creator/works', '/studio/card-plan/qa-order', '/design/new', '/admin', '/login']) {
    assert.equal(documentFor(route), `${SEO_ARTIFACT_DIR}/${SEO_NOINDEX_ARTIFACT}`, route);
  }
  for (const route of ['/template/the-last-chapter-v2', '/community', '/authors/qa-author', '/g/qa-gift', '/success/qa-gift']) {
    assert.equal(documentFor(route), 'index.html', route);
  }
  assert.ok(htaccess.includes(`ErrorDocument 404 /${SEO_ARTIFACT_DIR}/${SEO_NOT_FOUND_ARTIFACT}`));
  assert.match(htaccess, /RewriteCond %\{ENV:REDIRECT_STATUS\} =404\s+RewriteRule .* - \[L\]/);
  assert.match(htaccess, /RewriteRule \^ - \[R=404,L\]/);
  const internalFileGuard = rules.find(rule => rule.flags === 'R=404,L,NC' && rule.pattern.test('assets/app/index.html'));
  for (const file of ['assets/app/index.html', 'assets/app/index.next.html', 'assets/app/index.html.br',
    `${SEO_ARTIFACT_DIR}/${seoArtifact('/')}`]) {
    assert.ok(internalFileGuard?.pattern.test(file), file);
  }
});

test('Hostinger redirects explicit index and public trailing slashes before the generic origin redirect', () => {
  const index = `RewriteRule ^index\\.html$ ${SEO_ORIGIN}/ [R=301,L]`;
  const indexRule = htaccess.indexOf(index);
  const originRule = htaccess.indexOf(`RewriteRule ^ ${SEO_ORIGIN}%{REQUEST_URI} [R=301,L]`);
  assert.ok(indexRule > 0 && originRule > indexRule);
  assert.ok(htaccess.slice(0, indexRule).includes(String.raw`RewriteCond %{THE_REQUEST} "\s/+index\.html(?:[?\s])"`));
  const slashRule = rules.find(rule => rule.target === `${SEO_ORIGIN}/$1`);
  assert.ok(slashRule);
  for (const { path } of SEO_PAGES) {
    if (path !== '/') assert.ok(slashRule.pattern.test(path.slice(1) + '/'), path);
  }
  for (const route of ['g/qa-gift/', 'success/qa-gift/', 'admin/', 'studio/card-plan/qa-order/']) {
    assert.equal(slashRule.pattern.test(route), false, route);
  }
  assert.ok(!slashRule.target.includes('?')); // mod_rewrite retains the original query.
});

test('Hostinger picks the filtered Explore document for literal or percent-encoded functional keys', () => {
  const condition = /^RewriteCond %\{QUERY_STRING\} (\S+)$/m.exec(htaccess)[1];
  const filter = new RegExp(condition);
  for (const key of EXPLORE_FILTER_KEYS) {
    const encoded = [...key].map(letter => '%' + letter.charCodeAt(0).toString(16).toUpperCase()).join('');
    for (const query of [key, `${key}=2`, `utm_source=newsletter&${encoded}=value`]) assert.ok(filter.test(query), query);
  }
  for (const query of ['', 'utm_source=page', 'x=%26style=birthday', 'pagetype=2', 'Style=birthday', 'style[]=birthday']) {
    assert.equal(filter.test(query), false, query);
  }
  assert.ok(htaccess.includes(`RewriteRule ^explore$ ${SEO_ARTIFACT_DIR}/${SEO_FILTERED_ARTIFACT} [END]`));
  assert.ok(htaccess.includes(`RewriteRule ^explore$ ${SEO_ARTIFACT_DIR}/${seoArtifact('/explore')} [END]`));
  assert.match(htaccess, /Header always set X-Robots-Tag "noindex"/);
});

test('Hostinger keeps private, API and asset handling ahead of the page rules', () => {
  const markers = [
    'RewriteRule ^admin/marketing$ api-relay.php',
    'RewriteRule ^admin/+mar[k]eting',
    'RewriteRule ^api(?:/|$) api-relay.php',
    'RewriteRule ^g/[A-Za-z0-9_-]{18,48}/?$ gift-share.php',
    'RewriteRule ^mail-relay\\.php$',
    'RewriteCond %{REQUEST_FILENAME} -f',
    'RewriteRule ^(?:assets|css|js)(?:/|$) - [R=404,L,NC]',
    `RewriteRule ^$ ${SEO_ARTIFACT_DIR}/${seoArtifact('/')} [END]`,
  ];
  let previous = -1;
  for (const marker of markers) {
    const next = htaccess.indexOf(marker);
    assert.ok(next > previous, marker);
    previous = next;
  }
  assert.match(htaccess, /Header always set X-Robots-Tag "noindex, nofollow, noarchive" env=MOMEVIA_PRIVATE/);
  assert.match(htaccess, /Header always set Cache-Control "private, no-store" env=REDIRECT_MOMEVIA_PRIVATE/);
  for (const flag of ['MOMEVIA_PRIVATE', 'REDIRECT_MOMEVIA_PRIVATE']) {
    assert.ok(htaccess.includes(`Header onsuccess unset X-Robots-Tag env=${flag}\n`));
    assert.ok(htaccess.includes(`Header onsuccess unset Cache-Control env=${flag}\n`));
  }
  assert.match(htaccess, /AddCharset UTF-8 \.txt/);
  assert.match(htaccess, /AddType application\/xml \.xml/);
});

test('Hostinger relay rejects unrecognized API namespaces with 404 JSON for GET and bodyless HEAD', t => {
  const relay = fileURLToPath(new URL('../../../../deploy/hostinger/api-relay.php', import.meta.url));
  assert.match(readFileSync(relay, 'utf8'), /header\('Content-Type: application\/json; charset=utf-8'\)/);
  const php = spawnSync('php', ['-v']);
  if (php.error?.code === 'ENOENT') return t.skip('Cần PHP CLI');
  assert.ifError(php.error);
  assert.equal(php.status, 0, String(php.stderr));
  for (const [method, uri] of [
    ['GET', '/api'], ['GET', '/api/seo-unknown?marker=qa'], ['HEAD', '/api/seo-unknown'],
    ['POST', '/api/seo-unknown'], ['HEAD', '/admin/marketing'], ['GET', '/admin/marketing?marker=qa'],
  ]) {
    const result = spawnSync('php', ['-n', '-r', `
      $_SERVER['REQUEST_METHOD'] = $argv[1];
      $_SERVER['REQUEST_URI'] = $argv[2];
      register_shutdown_function(function () { fwrite(STDERR, (string)http_response_code()); });
      require $argv[3];
    `, method, uri, relay], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${method} ${uri}: ${result.stderr}`);
    assert.equal(result.stderr, '404', `${method} ${uri}`);
    if (method === 'GET' && uri.startsWith('/api')) {
      assert.deepEqual(JSON.parse(result.stdout), { error: 'Không tìm thấy tài nguyên.' });
    } else {
      assert.equal(result.stdout, '');
    }
  }
});
