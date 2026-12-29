import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices, webkit } from 'playwright';
import sharp from 'sharp';
import { builtClientMatchesSource } from '../../../src/gateway/client-source.mjs';
import { serverText } from '../../../src/shared/locale.mjs';
import { studioCatalogDefaults } from '../../../src/modules/studio-catalog/defaults.mjs';
import { createDocument, validateDocument } from '../../../web/js/shared/canvas/index.js';
import {
  AMBIENT_EFFECTS,
  CARD_CHOICES,
  CARD_LIMITS,
  CARD_TEMPLATES,
  OPENING_EFFECTS,
  PAGE_TRANSITIONS,
  STICKERS,
  createCardDesign,
  createCatalogCard,
} from '../../../web/js/shared/card-studio/index.js';
import { occasionPhotoIds } from '../../../web/js/shared/card-studio/media/occasion-photos.js';
import { PACKAGING_IDS } from '../../../web/js/shared/card-studio/packaging.js';

const argumentsByName = new Map(process.argv.slice(2).map((arg) => arg.slice(2).split(/=(.*)/s)));
const samples = Number(argumentsByName.get('samples') ?? 5);
const readMs = Number(argumentsByName.get('read-ms') ?? 15_000);
const loops = Number(argumentsByName.get('loops') ?? 0);
const catalog = argumentsByName.has('matrix');
const onlyMatrix = argumentsByName.has('matrix-only');
const inventoryOnly = argumentsByName.has('inventory-only');
const adverseOnly = argumentsByName.has('adverse-only');
const stress = argumentsByName.has('stress');
const matrixFilter = argumentsByName.has('matrix-filter') ? new RegExp(argumentsByName.get('matrix-filter')) : null;
const screenshots = argumentsByName.get('screenshots') ? path.resolve(argumentsByName.get('screenshots')) : null;
const cases = argumentsByName.get('cases')?.split(',') ?? ['light', 'A', 'B'];
const browsers = { chromium, webkit };
const selectedBrowsers = argumentsByName.get('browser')?.split(',') ?? ['webkit', 'chromium'];
const channel = argumentsByName.get('channel');
const output = argumentsByName.get('output') ? path.resolve(argumentsByName.get('output')) : null;
const webRoot = fileURLToPath(new URL('../../../web/', import.meta.url));
const copy = (key) => serverText('vi', key);
const motionStickerIds = STICKERS.filter((sticker) => Boolean(sticker.motion)).map((sticker) => sticker.id);

assert(
  selectedBrowsers.every((name) => Object.hasOwn(browsers, name)),
  'Expected --browser=webkit,chromium',
);
assert(
  !channel ||
    (selectedBrowsers.length === 1 && selectedBrowsers[0] === 'chromium' && ['chrome', 'msedge'].includes(channel)),
  'Chrome and Edge channels require --browser=chromium.',
);
assert(Number.isInteger(samples) && samples > 0 && Number.isFinite(readMs) && readMs > 0);
assert(Number.isInteger(loops) && loops >= 0);
assert(inventoryOnly || builtClientMatchesSource(webRoot), 'Run npm run build on this source before measuring.');

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-adaptive-viewer-'));
const previousDirectory = process.cwd();
const report = {
  configuration: {
    platform: process.platform,
    node: process.version,
    cpu: os.cpus()[0]?.model,
    readMs,
    samples,
    loops,
    routing: 'loopback server, external requests denied by local proxy, no Playwright routing',
    cache: 'cold context, then same page after lightweight same-origin navigation',
    device: argumentsByName.get('device') ?? 'iPhone 13',
  },
  inventory: [],
  measurements: [],
  matrix: [],
  lifecycle: [],
  adverse: [],
  errors: [],
};

function newDocument(design) {
  const snapshot = createDocument({ presetId: 'envelope-basic', localize: copy });
  snapshot.cardStudio = design;
  for (const [key, value] of Object.entries({
    recipientName: 'Người nhận QA',
    senderName: 'Người gửi QA',
    message: 'Nội dung kiểm thử có dấu tiếng Việt.',
  }))
    snapshot.bindings[key].value = value;
  return snapshot;
}

function photoElements(count, offset = 0) {
  return Array.from({ length: count }, (_, index) => ({
    id: `photo_${offset}_${index}`,
    type: 'image',
    x: 20 + (index % 3) * 175,
    y: 240 + Math.floor(index / 3) * 155,
    width: 160,
    height: 142,
    rotation: 0,
    props: {
      assetId: null,
      frame: 'rect',
      occasionPhoto: occasionPhotoIds[(index + offset) % occasionPhotoIds.length],
      focusX: 0.5,
      focusY: 0.5,
    },
  }));
}

function stickerElements(count, prefix) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}_${index}`,
    type: 'sticker',
    x: 100 + (index % 6) * 73,
    y: 55 + Math.floor(index / 6) * 132,
    width: 55,
    height: 55,
    rotation: index - 6,
    props: { sticker: motionStickerIds[index % motionStickerIds.length], animate: true },
  }));
}

function cardWithMessage() {
  const card = createCardDesign({ copy });
  card.card.elements.push({
    id: 'qa_message',
    type: 'text',
    x: 35,
    y: 180,
    width: 525,
    height: 55,
    rotation: 0,
    props: { text: '', font: 'sans', size: 22, color: '#333333', align: 'center', binding: 'message' },
  });
  return card;
}

function makeBenchmarks() {
  const light = cardWithMessage();
  light.openEffect = { kind: 'none', intensity: 1, sound: false };
  light.backgroundEffect = { kinds: [], intensity: 1 };
  light.envelope.texture = light.card.texture = 'none';
  const result = new Map([['light', newDocument(light)]]);
  for (const [name, opening, background] of [
    ['A', 'petals-spiral', ['petals', 'fireflies', 'snow', 'gold-dust']],
    ['B', 'snow', ['snow', 'gold-dust']],
  ]) {
    const card = cardWithMessage();
    card.openEffect = { kind: opening, intensity: 3, sound: false };
    card.backgroundEffect = { kinds: background, intensity: 3 };
    card.envelope.texture = card.card.texture = 'fiber';
    card.envelope.stickers.push(...stickerElements(name === 'A' ? 3 : CARD_LIMITS.envelopeStickers, 'envelope'));
    card.card.elements.push(...photoElements(6), ...stickerElements(name === 'A' ? 2 : 6, 'card'));
    card.pages = [
      { id: 'main', title: '', transition: 'fade' },
      ...[1, 2, 3].map((index) => ({
        id: `page_${index}`,
        title: `Trang ${index + 1}`,
        transition: 'slide',
        card: { ...card.card, elements: photoElements(5, index * 6) },
      })),
    ];
    result.set(name, newDocument(card));
  }
  return result;
}

async function readCatalog(app) {
  const snapshots = new Map(
    CARD_TEMPLATES.map(({ id }) => [`builtin:${id}`, newDocument(createCardDesign({ templateId: id, copy }))]),
  );
  const { sets } = await app.modules.designs.service.studioCatalog.publicList({ kind: 'set' });
  const seen = new Set(sets.map((item) => item.id));
  for (const seed of studioCatalogDefaults().filter((item) => item.kind === 'set')) {
    if (!seen.has(seed.id))
      report.errors.push({ status: 'FAIL', name: seed.id, failure: 'Published QA catalog seed missing' });
  }
  for (const item of sets) {
    const { definition } = item;
    if (definition?.type === 'builtin' && item.id === definition.templateId && snapshots.has(`builtin:${item.id}`))
      continue;
    const name = `catalog:${item.id}:${item.revision}`;
    if (!definition?.document && !definition?.templateId) {
      report.errors.push({ name, status: 'FAIL', failure: 'Unsupported catalog definition' });
      continue;
    }
    const design = createCatalogCard(item, { copy });
    const snapshot = newDocument(design);
    if (definition.bindings) snapshot.bindings = structuredClone(definition.bindings);
    if (definition.assets) snapshot.assets = structuredClone(definition.assets);
    snapshots.set(name, snapshot);
  }
  return snapshots;
}

function makeStressCases() {
  const snapshots = new Map();
  const giftOnly = createCardDesign({ copy });
  giftOnly.items.card.enabled = false;
  giftOnly.items.gift = {
    kind: 'gift',
    mode: 'reel',
    title: 'Hộp quà QA',
    message: 'Đã mở hộp quà.',
    prizes: [{ id: 'fixture-prize', name: 'Món quà QA', weight: 10000 }],
  };
  snapshots.set('item-only:gift', newDocument(giftOnly));
  [...OPENING_EFFECTS, 'gatefold', 'tear-strip'].forEach((kind, index) => {
    const card = cardWithMessage();
    card.openEffect = { kind, intensity: 2, sound: false };
    card.backgroundEffect = { kinds: [AMBIENT_EFFECTS[index % AMBIENT_EFFECTS.length]], intensity: 2 };
    // Keep a regular envelope for testing all opening effects, whose reveal differs from wrappers.
    snapshots.set(`opening:${kind}`, newDocument(card));
  });
  PACKAGING_IDS.forEach((id, index) => {
    const card = cardWithMessage();
    card.envelope.packaging = id;
    card.pages = [
      { id: 'main', title: '', transition: 'none' },
      {
        id: 'next',
        title: 'Trang giấy thứ hai',
        transition: PAGE_TRANSITIONS[index % PAGE_TRANSITIONS.length],
        card: { ...card.card, elements: photoElements(1, index) },
      },
    ];
    snapshots.set(`package:${id}`, newDocument(card));
  });
  const maximal = makeBenchmarks().get('B');
  const { cardStudio: card } = maximal;
  const text = card.card.elements.find((element) => element.type === 'text');
  card.card.elements = [
    text,
    ...photoElements(15),
    ...stickerElements(12, 'first'),
    ...Array.from({ length: CARD_LIMITS.elements - 28 }, (_, index) => ({
      ...structuredClone(text),
      id: `text_${index}`,
      y: 50 + index * 55,
      height: 36,
      props: {
        ...text.props,
        binding: 'none',
        text: `Lời chúc tiếng Việt ${index + 1}`,
        font: CARD_CHOICES.font[index],
      },
    })),
  ];
  card.pages = [
    { id: 'main', title: '', transition: 'fade' },
    ...Array.from({ length: CARD_LIMITS.pages - 1 }, (_, index) => ({
      id: `page_${index + 1}`,
      title: `Trang giấy ${index + 2}`,
      transition: PAGE_TRANSITIONS[(index + 3) % PAGE_TRANSITIONS.length],
      card: { ...card.card, elements: photoElements(5, (index + 1) * 5) },
    })),
  ];
  maximal.bindings.message.value = 'Lời nhắn có dấu, để xem trọn vẹn. '.repeat(160).slice(0, 5000);
  snapshots.set('limits:pages-elements-stickers', maximal);
  return snapshots;
}

function insertGift(app, snapshot) {
  validateDocument(snapshot);
  const id = randomUUID();
  const slug = randomUUID();
  app.modules.gifts.service.giftsRepo.insert({
    id,
    slug,
    userId: 'adaptive-viewer-qa',
    recipientName: 'Người nhận QA',
    senderName: 'Người gửi QA',
    message: 'Nội dung kiểm thử',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    documentSnapshot: snapshot,
    access: { open: 'link', read: 'link', send: 'disabled' },
    assetIds: snapshot.assets.map((asset) => asset.assetId),
  });
  return slug;
}

async function privatePhotoFixture(app) {
  const palette = ['#d84a60', '#497bba', '#fae080'];
  const rows = await Promise.all(
    palette.map(async (background) => {
      const id = randomUUID();
      const asset = {
        id,
        ownerId: 'adaptive-viewer-qa',
        status: 'ready',
        mediaKind: 'image',
        storageKey: id + '.webp',
        mime: 'image/webp',
        width: 3840,
        height: 2160,
      };
      const filename = app.modules.designs.service.assetPath(asset);
      fs.mkdirSync(path.dirname(filename), { recursive: true });
      const { size } = await sharp({ create: { width: asset.width, height: asset.height, channels: 3, background } })
        .webp()
        .toFile(filename);
      return { ...asset, bytes: size };
    }),
  );
  await app.modules.designs.repository.change((state) => {
    for (const asset of rows) state.assets[asset.id] = asset;
  });
  const card = createCardDesign({ copy });
  card.card.elements.push({
    id: 'print',
    type: 'sticker',
    x: 180,
    y: 450,
    width: 235,
    height: 220,
    rotation: 0,
    props: { sticker: 'instant-print', animate: true, photoAssetIds: rows.map((row) => row.id) },
  });
  const photos = rows.map((row, index) => ({
    id: 'private-' + index,
    type: 'image',
    x: 30 + index * 180,
    y: 150,
    width: 160,
    height: 180,
    rotation: 0,
    props: { assetId: row.id, frame: 'arch', focusX: 0.3, focusY: 0.75 },
  }));
  card.card.elements.push(...photos);
  const snapshot = newDocument(card);
  snapshot.assets.push(...rows.map((row) => ({ assetId: row.id, kind: 'image' })));
  return snapshot;
}

const launchSelector =
  '.cs-package__trigger:visible, .cs-env__seal[tabindex="0"]:visible, .cs-env__open-surface[tabindex="0"]:visible, .cs-cover__open:visible';
const settledSelector = '.cs-env__items.is-settled, .cs-viewer:not([hidden]) .cs-viewer__card';
const readerSelector = '.cs-viewer:not([hidden]) .cs-viewer__card';

async function act(locator, mobile) {
  await (mobile ? locator.tap() : locator.click());
}

async function openCard(
  page,
  url,
  mobile,
  { navigate = true, envelopeAlreadyOpen = false, beforeInput, requireAutoInvitation, item } = {},
) {
  if (navigate) await page.goto(url, { waitUntil: 'domcontentloaded' });
  let ready = null;
  if (!envelopeAlreadyOpen) {
    const launch = page.locator(launchSelector).first();
    await launch.waitFor();
    ready = await page.evaluate(() => globalThis.performance.now());
    await launch.evaluate((node) => {
      const onActivate = new globalThis.AbortController();
      const start = () => {
        onActivate.abort();
        globalThis.viewerProbe = { tap: globalThis.performance.now() };
        globalThis.requestAnimationFrame(() =>
          globalThis.requestAnimationFrame(() => {
            globalThis.viewerProbe.paintOpportunity = globalThis.performance.now();
          }),
        );
      };
      const options = { capture: true, signal: onActivate.signal };
      node.addEventListener('click', start, options);
      node.addEventListener('pointerup', start, options);
    });
    await beforeInput?.();
    await act(launch, mobile);
  }
  await page.locator(settledSelector).first().waitFor({ state: 'attached' });
  if (item) {
    const control = page.locator(`.cs-env__items [data-item="${item}"]:visible`);
    const hit = await control.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      for (const py of [0.5, 0.25, 0.75, 0.1, 0.9])
        for (const px of [0.5, 0.25, 0.75, 0.1, 0.9]) {
          const x = rect.x + rect.width * px;
          const y = rect.y + rect.height * py;
          if (node.contains(node.ownerDocument.elementFromPoint(x, y))) return { x, y };
        }
      return null;
    });
    assert(hit, 'The insert must have an exposed hit area');
    if (mobile) await page.touchscreen.tap(hit.x, hit.y);
    else await page.mouse.click(hit.x, hit.y);
    await page.locator('.cs-viewer:not([hidden]) .cs-viewer__gift').waitFor();
    return { ready, read: await page.evaluate(() => globalThis.performance.now()) };
  }
  const reader = page.locator(readerSelector);
  const automaticInvitation =
    requireAutoInvitation &&
    (await page.locator('.cs-experience[data-mode="invitation"]:not([data-packaging])').count());
  if (requireAutoInvitation && !automaticInvitation && !envelopeAlreadyOpen) {
    assert.equal(await reader.isVisible(), false, 'The envelope tap must not activate the newly exposed card');
  }
  if (!automaticInvitation && !(await reader.isVisible())) {
    const greeting = page.locator('.cs-player__read:visible');
    const entry = page.locator('.cs-env__items.is-settled [data-item="card"]:visible');
    if (await greeting.count()) await act(greeting, mobile);
    else if (await entry.count()) await act(entry, mobile);
  }
  await reader.waitFor();
  const read = await page.evaluate(() => globalThis.performance.now());
  return { ready, read };
}

async function collectFrames(page) {
  return page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const { performance, requestAnimationFrame } = globalThis;
        const intervals = [];
        let previous;
        const end = performance.now() + duration;
        const sample = (timestamp) => {
          if (previous !== undefined) intervals.push(timestamp - previous);
          previous = timestamp;
          if (performance.now() < end) requestAnimationFrame(sample);
          else resolve(intervals);
        };
        requestAnimationFrame(sample);
      }),
    readMs,
  );
}

async function collectResources(page) {
  return page.evaluate(() => {
    const { document, performance, devicePixelRatio } = globalThis;
    const player = document.querySelector('#canvas-public-player');
    const timing = (entry) => ({
      name: new URL(entry.name).pathname,
      startTime: entry.startTime,
      duration: entry.duration,
      responseStart: entry.responseStart,
      responseEnd: entry.responseEnd,
      encodedBodySize: entry.encodedBodySize,
      decodedBodySize: entry.decodedBodySize,
      transferSize: entry.transferSize,
      dns: entry.domainLookupEnd - entry.domainLookupStart,
      tls: entry.secureConnectionStart ? entry.connectEnd - entry.secureConnectionStart : 0,
    });
    const seenImages = new Set();
    const images = Array.from(player?.querySelectorAll('img') ?? []).flatMap((image) => {
      if (seenImages.has(image.currentSrc) || !image.naturalWidth) return [];
      seenImages.add(image.currentSrc);
      const size = image.getBoundingClientRect();
      return [
        {
          name: new URL(image.currentSrc).pathname,
          width: image.naturalWidth,
          height: image.naturalHeight,
          cssWidth: size.width,
          cssHeight: size.height,
          estimatedRgbaBytes: image.naturalWidth * image.naturalHeight * 4,
        },
      ];
    });
    const canvases = [...(player?.querySelectorAll('canvas') ?? [])];
    return {
      html: timing(performance.getEntriesByType('navigation')[0]),
      resources: performance
        .getEntriesByType('resource')
        .filter((entry) => new URL(entry.name).origin === globalThis.location.origin)
        .map(timing),
      images,
      dpr: devicePixelRatio,
      dom: player?.querySelectorAll('*').length ?? 0,
      canvases: canvases.length,
      canvasPixels: canvases.reduce((sum, canvas) => sum + canvas.width * canvas.height, 0),
      animations: document
        .getAnimations()
        .filter((animation) => animation.playState === 'running' && player?.contains(animation.effect?.target)).length,
      quality: player?.querySelector('.cs-experience[data-quality]')?.dataset.quality ?? null,
      jsHeapBytes: performance.memory?.usedJSHeapSize ?? null,
      probe: globalThis.viewerProbe,
    };
  });
}

function watchPage(page) {
  const errors = [];
  let navigations = 0;
  const failed = (error) => errors.push(error.message);
  const crashed = () => errors.push('Browser page crashed');
  const request = (current) => {
    if (current.isNavigationRequest() && current.frame() === page.mainFrame()) navigations++;
  };
  page.on('pageerror', failed);
  page.on('crash', crashed);
  page.on('request', request);
  return {
    errors,
    navigations: () => navigations,
    dispose() {
      page.off('pageerror', failed);
      page.off('crash', crashed);
      page.off('request', request);
    },
  };
}

function percentiles(intervals) {
  const sorted = [...intervals].sort((a, b) => a - b);
  const percentile = (q) => sorted[Math.ceil(sorted.length * q) - 1] ?? null;
  return {
    count: sorted.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    max: sorted.at(-1) ?? null,
    over50: sorted.filter((value) => value > 50).length,
    over100: sorted.filter((value) => value > 100).length,
    meanFps: intervals.length ? (1000 * intervals.length) / intervals.reduce((sum, value) => sum + value, 0) : null,
  };
}

async function runBenchmarks(contextOptions, browser, info, fixtures, httpRequests) {
  for (const name of cases) {
    assert(fixtures.has(name), `Unknown benchmark ${name}`);
    for (let sample = 0; sample < samples; sample++) {
      const context = await browser.newContext(contextOptions);
      try {
        const page = await context.newPage();
        for (const cache of ['cold', 'warm']) {
          if (cache === 'warm') await page.goto(new URL('/favicon.svg', fixtures.get(name)).href);
          const watch = watchPage(page);
          const firstRequest = httpRequests.length;
          let details;
          try {
            const timings = await openCard(page, fixtures.get(name), Boolean(contextOptions.hasTouch));
            const intervals = await collectFrames(page);
            details = {
              status: 'PASS',
              ...timings,
              frames: percentiles(intervals),
              frameIntervals: intervals,
              ...(await collectResources(page)),
            };
            assert.equal(watch.navigations(), 1);
            assert.deepEqual(watch.errors, []);
            assert(intervals.length > 0, 'No callback interval measured');
          } catch (error) {
            details = { ...details, status: 'FAIL', failure: error.message };
          } finally {
            report.measurements.push({
              ...info,
              name,
              cache,
              sample: sample + 1,
              ...details,
              network: httpRequests.slice(firstRequest),
              navigations: watch.navigations(),
              pageErrors: watch.errors,
            });
            watch.dispose();
          }
        }
      } finally {
        await context.close();
      }
      console.log(`${info.browser} ${name} ${sample + 1}/${samples}`);
    }
  }
}

async function runMatrix(contextOptions, browser, info, fixtures) {
  for (const mode of ['automatic', 'safe']) {
    const context = await browser.newContext({ ...contextOptions, reducedMotion: 'no-preference' });
    try {
      for (const [name, url] of fixtures) {
        const page = await context.newPage();
        const watch = watchPage(page);
        let result;
        try {
          const mobile = Boolean(contextOptions.hasTouch);
          const item = name.startsWith('item-only:') ? name.split(':')[1] : undefined;
          await openCard(page, mode === 'safe' ? `${url}?viewer=safe` : url, mobile, {
            requireAutoInvitation: true,
            item,
          });
          assert.deepEqual(watch.errors, []);
          assert.equal(watch.navigations(), 1);
          const state = await collectResources(page);
          if (mode === 'safe') {
            assert.equal(state.quality, 'safe');
            assert.equal(state.canvases, 0);
          }
          if (name.startsWith('package:') || name.startsWith('limits:')) {
            const pageNav = page.locator('.cs-page-nav');
            const firstLabel = await pageNav.locator('.cs-page-nav__label').textContent();
            await act(pageNav.getByRole('button').last(), mobile);
            await page.waitForFunction(
              (label) => globalThis.document.querySelector('.cs-page-nav__label')?.textContent !== label,
              firstLabel,
            );
            await act(pageNav.getByRole('button').first(), mobile);
            await page.waitForFunction(
              (label) => globalThis.document.querySelector('.cs-page-nav__label')?.textContent === label,
              firstLabel,
            );
          }
          if (name.startsWith('limits:')) {
            await act(page.locator('.cs-viewer__read'), mobile);
            const message = page.locator('.cs-message-reader__text');
            await message.waitFor();
            assert.equal((await message.textContent()).length, 5000);
          }
          if (name.startsWith('private-photo:')) {
            await page.waitForFunction(
              () =>
                [...globalThis.document.querySelectorAll('.cs-viewer__card .cs-photo img')].filter(
                  (image) => image.naturalWidth === 3840,
                ).length === 3,
            );
            const next = page.locator('.cs-viewer__card .cs-recipient-print__next');
            for (const [number, counter] of [
              [2, '2 / 3'],
              [3, '3 / 3'],
            ]) {
              await act(next, mobile);
              assert.equal(await next.textContent(), counter);
              const active = page.locator(`.cs-print-frame[data-current-print][data-frame="${number}"]`);
              assert.equal(await active.evaluate((frame) => globalThis.getComputedStyle(frame).opacity), '1');
            }
          }
          if (item === 'gift') {
            await act(page.locator('.cs-prize-spin'), mobile);
            await page.locator('.cs-prize-result').getByText('Món quà QA', { exact: true }).waitFor();
            assert.equal(await page.locator('.cs-viewer__gift-message').isVisible(), true);
          }
          if (screenshots) {
            fs.mkdirSync(screenshots, { recursive: true });
            const file = [info.browser, mode, name.replaceAll(':', '-')].join('-');
            await page.screenshot({ path: path.join(screenshots, file + '.png'), animations: 'disabled' });
          }
          result = { status: 'PASS', quality: state.quality, canvases: state.canvases, animations: state.animations };
        } catch (error) {
          result = { status: 'FAIL', failure: error.message, pageErrors: watch.errors };
        } finally {
          report.matrix.push({ ...info, mode, name, ...result });
          if (result.status !== 'PASS')
            console.log(`${info.browser} ${mode} ${name}: ${result.failure.split('\n')[0]}`);
          else if (report.matrix.length % 10 === 0)
            console.log(`${info.browser}: ${report.matrix.length} matrix cases recorded`);
          await page.close();
        }
      }
    } finally {
      await context.close();
    }
    console.log(`${info.browser} ${mode} catalog ${fixtures.size}`);
  }
}

async function runLifecycle(contextOptions, browser, info, url) {
  const context = await browser.newContext(contextOptions);
  let cdp;
  try {
    const page = await context.newPage();
    const watch = watchPage(page);
    const mobile = Boolean(contextOptions.hasTouch);
    const stage = page.locator('#canvas-public-player');
    if (info.browser === 'chromium') cdp = await context.newCDPSession(page);
    const heap = async (index) => {
      if (!cdp || ![0, 1, 5, 10, 20].includes(index)) return null;
      await cdp.send('HeapProfiler.collectGarbage');
      return { ...(await cdp.send('Memory.getDOMCounters')), ...(await cdp.send('Runtime.getHeapUsage')) };
    };
    const go = (target) =>
      page.evaluate((target) => {
        const link = globalThis.document.createElement('a');
        link.href = target;
        link.setAttribute('data-link', '');
        globalThis.document.body.append(link);
        link.click();
        link.remove();
      }, target);
    report.lifecycle.push({ ...info, stage: 'blank', index: 0, renderer: await heap(0) });
    for (let index = 1; index <= loops; index++) {
      await openCard(page, url, mobile, { navigate: index === 1, envelopeAlreadyOpen: index > 1 });
      const reading = await collectResources(page);
      await act(stage.locator('.cs-viewer__back'), mobile);
      await page.locator(readerSelector).waitFor({ state: 'hidden' });
      const closed = await collectResources(page);
      report.lifecycle.push({
        ...info,
        stage: 'close',
        index,
        reading: { dom: reading.dom, canvases: reading.canvases, animations: reading.animations },
        closed: { dom: closed.dom, canvases: closed.canvases, animations: closed.animations },
        jsHeapBytes: closed.jsHeapBytes,
        renderer: await heap(index),
      });
    }
    for (let index = 1; index <= loops; index++) {
      const awayUrl = new URL('/about', url).href;
      await go(awayUrl);
      await page.waitForURL(awayUrl);
      await stage.waitFor({ state: 'detached' });
      const away = await collectResources(page);
      report.lifecycle.push({
        ...info,
        stage: 'route',
        index,
        dom: away.dom,
        canvases: away.canvases,
        animations: away.animations,
        jsHeapBytes: away.jsHeapBytes,
        renderer: await heap(index),
      });
      await go(url);
      await page.waitForURL(url);
      await openCard(page, url, mobile, { navigate: false });
    }
    assert.deepEqual(watch.errors, []);
    assert.equal(watch.navigations(), 1, 'Lifecycle must not reload the document');
  } finally {
    await cdp?.detach();
    await context.close();
  }
}

function testStorageUnavailable() {
  for (const name of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get() {
        throw new globalThis.DOMException('Fixture blocked storage', 'SecurityError');
      },
    });
  }
}

function testWebglUnavailable() {
  const prototype = globalThis.HTMLCanvasElement.prototype;
  const getContext = prototype.getContext;
  prototype.getContext = function (type, ...options) {
    return /^webgl|^experimental-webgl/.test(type) ? null : getContext.call(this, type, ...options);
  };
}

async function runAdverse(contextOptions, browser, info, fixtures) {
  const mobile = Boolean(contextOptions.hasTouch);
  const cases = {
    async 'storage denied'(context, page) {
      await context.addInitScript(testStorageUnavailable);
      await openCard(page, fixtures.get('light'), mobile);
    },
    async 'WebGL unavailable'(context, page) {
      await context.addInitScript(testWebglUnavailable);
      await openCard(page, fixtures.get('A'), mobile);
    },
    async 'reduced motion while reading'(_context, page) {
      await openCard(page, fixtures.get('B'), mobile);
      const navigation = page.locator('.cs-page-nav');
      await act(navigation.getByRole('button').last(), mobile);
      await page.evaluate(() => {
        globalThis.document.querySelector('.cs-page-nav__label').focus();
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('.cs-experience[data-quality="safe"]').waitFor();
      assert.equal(await navigation.locator('.cs-page-nav__label').textContent(), 'Trang 2');
      assert(
        await navigation.locator('.cs-page-nav__label').evaluate((node) => node.ownerDocument.activeElement === node),
      );
    },
    async 'broken image'(context, page) {
      const rejected = [];
      await context.route(/\/assets\/(?:occasion-photos|occasion-showcase|event-cards)\//, async (route) => {
        rejected.push(new URL(route.request().url()).pathname);
        await route.abort('failed');
      });
      await openCard(page, fixtures.get('B'), mobile);
      assert(rejected.length > 0, 'Fixture did not intercept a photograph request');
      assert(await page.locator(readerSelector).getByText('Nội dung kiểm thử có dấu tiếng Việt.').count());
      return { rejected: rejected.length };
    },
    async 'offline after envelope is available'(context, page) {
      try {
        await openCard(page, fixtures.get('A'), mobile, { beforeInput: () => context.setOffline(true) });
      } finally {
        await context.setOffline(false);
      }
    },
    async 'rotation, sequential and rapid page changes'(_context, page) {
      await openCard(page, fixtures.get('B'), mobile);
      await page.setViewportSize({ width: 844, height: 390 });
      const navigation = page.locator('.cs-page-nav');
      for (let step = 0; step < 3; step++) await act(navigation.getByRole('button').last(), mobile);
      assert.equal(await navigation.locator('.cs-page-nav__label').textContent(), 'Trang 4');
      await page.setViewportSize({ width: 390, height: 664 });
      // Trang người nhận đặt nút Chia sẻ đầu hàng điều hướng; nút trang trước là nút đầu của cụm chuyển trang.
      await navigation
        .locator('.cs-page-nav__pager button')
        .first()
        .evaluate((node) => {
          node.click();
          node.click();
          node.click();
        });
      assert.equal(await navigation.locator('.cs-page-nav__label').textContent(), 'Trang 3');
    },
    async 'reload after successful open'(_context, page) {
      const url = fixtures.get('light');
      await openCard(page, url, mobile);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await openCard(page, url, mobile, { navigate: false });
      return { expectedNavigations: 2 };
    },
    async 'stored interruption marker'(_context, page) {
      const url = fixtures.get('light');
      await page.goto(url);
      await page.locator(launchSelector).first().waitFor();
      await page.evaluate(() => {
        const entry = 'qa-opaque-entry';
        globalThis.history.replaceState({ ...globalThis.history.state, momeviaReaderEntry: entry }, '');
        globalThis.sessionStorage.setItem(
          'momevia:reader-opening',
          JSON.stringify({ entry, started: Date.now(), attempts: 2 }),
        );
      });
      await page.reload();
      await openCard(page, url, mobile, { navigate: false });
      await page.locator('.cs-experience[data-quality="safe"]').waitFor();
      return { expectedNavigations: 2, injectedMarker: true };
    },
    async 'synthetic visibility signal'(_context, page) {
      await openCard(page, fixtures.get('B'), mobile);
      await page.evaluate(() => {
        const pageDocument = globalThis.document;
        Object.defineProperty(pageDocument, 'visibilityState', { value: 'hidden', configurable: true });
        pageDocument.dispatchEvent(new globalThis.Event('visibilitychange'));
      });
      assert.equal(await page.locator('.cs-ambient__particle, .gift-particle-canvas').count(), 0);
      await page.evaluate(() => {
        const pageDocument = globalThis.document;
        delete pageDocument.visibilityState;
        pageDocument.dispatchEvent(new globalThis.Event('visibilitychange'));
      });
      await page.locator(readerSelector).waitFor();
      // Trang chưa đặt tên trên trang người nhận ghi kèm tổng số trang.
      assert.equal(await page.locator('.cs-page-nav__label').textContent(), 'Trang 1/4');
      return { injectedVisibilitySignal: true };
    },
    async 'tab hidden and restored'(context, page) {
      await openCard(page, fixtures.get('B'), mobile);
      const tab = await context.newPage();
      try {
        await tab.bringToFront();
        if ((await page.evaluate(() => globalThis.document.visibilityState)) !== 'hidden') {
          return { status: 'BLOCKED', reason: 'Headless browser kept the first page visible' };
        }
        await page.bringToFront();
        await page.waitForFunction(() => globalThis.document.visibilityState === 'visible');
        assert(await page.locator(readerSelector).isVisible());
      } finally {
        await tab.close();
      }
    },
    async 'limited CPU and slow network'(context, page) {
      if (info.browser !== 'chromium')
        return { status: 'BLOCKED', reason: 'Network and CPU throttle fixture uses Chromium CDP' };
      const cdp = await context.newCDPSession(page);
      try {
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false,
          latency: 120,
          downloadThroughput: 200_000,
          uploadThroughput: 80_000,
        });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await openCard(page, fixtures.get('light'), mobile);
      } finally {
        await cdp.detach();
      }
      return { latencyMs: 120, downBytesPerSecond: 200_000, upBytesPerSecond: 80_000, cpuThrottle: 4 };
    },
  };
  for (const [name, test] of Object.entries(cases)) {
    const context = await browser.newContext(contextOptions);
    try {
      const page = await context.newPage();
      const watch = watchPage(page);
      const result = (await test(context, page)) ?? {};
      assert.deepEqual(watch.errors, []);
      if (result.status !== 'BLOCKED') assert.equal(watch.navigations(), result.expectedNavigations ?? 1);
      report.adverse.push({ ...info, name, status: 'PASS', ...result });
    } catch (error) {
      report.adverse.push({ ...info, name, status: 'FAIL', failure: error.message });
    } finally {
      await context.close();
    }
    console.log(`${info.browser} adverse ${name}`);
  }
}

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

async function closeServer(server) {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

let app, server, blocker;
const httpRequests = [];
try {
  process.chdir(fixture);
  // The app cannot load a checkout .env or reach inherited database, SMTP, webhook or payment destinations.
  for (const key of Object.keys(process.env)) {
    if (
      !/^(PATH|HOME|USERPROFILE|TEMP|TMP|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|APPDATA|LOCALAPPDATA|PROGRAMFILES(?:\(X86\))?|PLAYWRIGHT_BROWSERS_PATH)$/i.test(
        key,
      )
    )
      delete process.env[key];
  }
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MOMEVIA_DATA_DIR: fixture,
    JWT_SECRET: randomUUID(),
    INTERNAL_SERVICE_KEY: randomUUID(),
    PUBLIC_BASE_URL: 'http://127.0.0.1',
    PAYMENT_ENABLED: 'false',
    PAYMENT_LIVE_ENABLED: 'false',
  });
  const { createHttpApp } = await import('../../../src/server/app.mjs');
  const { environment } = await import('../../../src/shared/runtime/config.mjs');
  const config = environment();
  app = await createHttpApp(config);
  assert.equal(app.modules.designs.profile.mode, 'json');
  server = app.server;
  server.on('request', (request, response) => {
    const { pathname } = new URL(request.url, config.baseUrl);
    response.once('finish', () =>
      httpRequests.push({
        path: pathname,
        status: response.statusCode,
        method: request.method,
        conditional: Boolean(request.headers['if-none-match'] || request.headers['if-modified-since']),
        cacheControl: response.getHeader('cache-control') ?? null,
      }),
    );
  });
  const origin = await listen(server);
  config.baseUrl = origin;
  config.allowedOrigins.push(origin);
  blocker = http.createServer((_request, response) => {
    response.writeHead(403);
    response.end();
  });
  blocker.on('connect', (_request, socket) => socket.destroy());
  const proxy = { server: await listen(blocker), bypass: '127.0.0.1' };
  const seed = (snapshots) =>
    new Map(
      Array.from(snapshots, ([name, document]) => {
        try {
          return [name, `${origin}/g/${insertGift(app, document)}`];
        } catch (error) {
          report.errors.push({ name, status: 'FAIL', failure: error.message });
          return [name, null];
        }
      }).filter(([, url]) => url),
    );
  const benchmarks = seed(makeBenchmarks());
  const catalogDocuments = await readCatalog(app);
  report.inventory.push(...catalogDocuments.keys());
  const stressCases = stress ? makeStressCases() : new Map();
  if (stress && (!matrixFilter || matrixFilter.test('private-photo:3840x2160'))) {
    stressCases.set('private-photo:3840x2160', await privatePhotoFixture(app));
  }
  const includedCases = new Map(
    [...catalogDocuments, ...stressCases].filter(([name]) => !matrixFilter || matrixFilter.test(name)),
  );
  const catalogFixtures = catalog || onlyMatrix || inventoryOnly ? seed(includedCases) : null;
  const fixtureRepo = app.modules.gifts.service.giftsRepo;
  const snapshots = new Map(fixtureRepo.all().map((gift) => [gift.id, structuredClone(gift.documentSnapshot)]));
  for (const name of inventoryOnly ? [] : selectedBrowsers) {
    const browser = await browsers[name].launch({ proxy, ...(channel ? { channel } : {}) });
    try {
      const device = report.configuration.device;
      assert(device === 'desktop' || devices[device], `Unknown device profile ${device}`);
      const contextOptions = {
        ...(device === 'desktop' ? { viewport: { width: 1440, height: 900 } } : devices[device]),
        ...(device === 'iPhone 13' ? { viewport: { width: 390, height: 664 } } : {}),
        locale: 'vi-VN',
      };
      const info = { browser: name, version: browser.version(), channel: channel ?? null };
      if (!onlyMatrix && !adverseOnly) await runBenchmarks(contextOptions, browser, info, benchmarks, httpRequests);
      if (catalogFixtures) await runMatrix(contextOptions, browser, info, catalogFixtures);
      if (loops) await runLifecycle(contextOptions, browser, info, benchmarks.get('A'));
      if (adverseOnly) await runAdverse(contextOptions, browser, info, benchmarks);
    } finally {
      await browser.close();
    }
  }
  for (const gift of fixtureRepo.all()) assert.deepEqual(gift.documentSnapshot, snapshots.get(gift.id));
  report.snapshotsVerified = snapshots.size;
} catch (error) {
  report.errors.push({ status: 'FAIL', failure: error.message, stack: error.stack });
} finally {
  await closeServer(server);
  await closeServer(blocker);
  await app?.close();
  process.chdir(previousDirectory);
  assert.equal(path.dirname(fixture), os.tmpdir());
  assert(path.basename(fixture).startsWith('momevia-adaptive-viewer-'));
  fs.rmSync(fixture, { recursive: true, force: true });
  if (output) {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  } else console.log(JSON.stringify(report));
  if (
    [...report.measurements, ...report.matrix, ...report.adverse, ...report.errors].some(
      (entry) => entry.status === 'FAIL',
    )
  )
    process.exitCode = 1;
}
