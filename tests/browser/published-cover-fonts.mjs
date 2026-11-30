import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const root = path.resolve('web');
const origin = 'http://127.0.0.1:4110';
// This published revision has the same Vietnamese heading as existing MySQL gifts.
const library = JSON.parse(await fs.readFile('tests/fixtures/refresh-21-before.json', 'utf8'));
const document = library.find(row => row.kind === 'template' && row.id === 'confetti').definition.documents.vi;
document.bindings.recipientName.value = 'Hải Yến';
const title = document.elements.find(element => element.id === 'cover-title');
const types = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2' };

// Intercept the fixture page and local modules before any network access.
async function serveFiles(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  if (url.pathname === '/') return route.fulfill({ contentType: 'text/html',
    body: '<!doctype html><html lang="vi"><link rel="stylesheet" href="/css/app-fonts.css"><title>QA</title></html>' });
  const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
  if (!file.startsWith(root + path.sep) || !types[path.extname(file)]) return route.abort();
  return route.fulfill({ path: file, contentType: types[path.extname(file)] });
}

for (const width of [1360, 390]) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.route('**/*', serveFiles);
    await page.goto(origin);
    const captures = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(async doc => {
        const { downloadPublishedCover } = await import('/js/features/gifts/published-cover.js');
        const cover = { id: 'fixture', document: doc, eventVersion: 1 };
        await downloadPublishedCover({ get: async route => route.endsWith('/status') ? { eventVersion: 1 } : { cover } }, 'fixture');
      }, document)]);
      assert.equal(await download.failure(), null);
      const bytes = await fs.readFile(await download.path());
      const { x, y, width, height } = title.layout;
      const region = sharp(bytes).extract({ left: x * 2, top: y * 2, width: width * 2, height: height * 2 });
      captures.push(await region.removeAlpha().raw().toBuffer());
    }
    const ink = Buffer.from(title.props.color.slice(1), 'hex');
    assert.ok(captures[0].includes(ink), 'The first downloaded PNG must contain the title ink');
    assert.deepEqual(captures[0], captures[1], 'Cold and repeat downloads must render identical title pixels');
    console.log('PASS first and repeat PNG title at viewport width', width);
  } finally {
    await browser.close();
  }
}

