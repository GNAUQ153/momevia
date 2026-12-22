import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { staticFile } from '../../../src/gateway/static.mjs';
import { referenceStickerAssetAliases } from '../../../web/js/shared/card-studio/reference-stickers.js';

// Kiểm chứng đường dẫn thư mục không gây lỗi stream làm sập máy chủ.
test('Static server trả 404 cho thư mục, trả 200 cho tài nguyên hợp lệ', async () => {
  const server = createServer((req, res) => {
    staticFile(req, res, new URL(req.url, 'http://localhost'));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const route of ['/assets/', '/css/', '/js/']) {
      const response = await fetch(base + route);
      assert.equal(response.status, 404, route);
    }
    const sheet = await fetch(`${base}/css/marketing-immersive.css`);
    assert.equal(sheet.status, 200);
    assert.equal(sheet.headers.get('cache-control'), 'public, max-age=300');
    assert.match(sheet.headers.get('content-security-policy'), /object-src 'none'/);
    const head = await fetch(`${base}/css/marketing-immersive.css`, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('isolated demo can opt out of static caching without changing the default', async () => {
  const server = createServer((req, res) => staticFile(req, res, new URL(req.url, 'http://localhost'), { cacheControl: 'no-store' }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/js/pages/home.js`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('a stale development build falls back to matching source without caching the reader', async () => {
  const server = createServer((req, res) => staticFile(req, res, new URL(req.url, 'http://localhost'), { preferSourceClient: true }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await fetch(`${base}/template/the-last-chapter-v2`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /src="\/js\/app\.js"/);
    assert.doesNotMatch(html, /src="\/assets\/app\/app-/);
    for (const route of ['/js/shared/canvas/schema.js', '/css/gift-runtime.css', '/assets/locales/vi.json']) {
      const response = await fetch(base + route, { method: 'HEAD' });
      assert.equal(response.status, 200, route);
      assert.equal(response.headers.get('cache-control'), 'no-store', route);
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});

// Đường dẫn riêng tư không được cache hoặc lập chỉ mục trên máy chủ Node.
test('Thiệp riêng tư có noindex; URL lỗi trả 400', async () => {
  const server = createServer((req, res) => staticFile(req, res, new URL(req.url, 'http://localhost')));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const route of ['/g/example', '/success/example']) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('x-robots-tag'), /noindex/);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
    }
    assert.equal((await fetch(base + '/%ZZ')).status, 400);
    assert.equal((await fetch(base + '/')).headers.get('x-robots-tag'), null);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('Old sticker URLs serve their retained images and unknown sticker URLs still return 404', async () => {
  const server = createServer((req, res) => staticFile(req, res, new URL(req.url, 'http://localhost')));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const [oldUrl, currentUrl] of referenceStickerAssetAliases) {
      const [older, current] = await Promise.all([fetch(base + oldUrl), fetch(base + currentUrl)]);
      assert.equal(older.status, 200, oldUrl);
      assert.equal(older.headers.get('content-type'), 'image/webp', oldUrl);
      assert.deepEqual(await older.arrayBuffer(), await current.arrayBuffer(), oldUrl);
    }
    assert.equal((await fetch(base + '/assets/card-studio/reference-stickers/missing.webp')).status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
