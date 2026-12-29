import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { keepsakeStickers } from '../../../web/js/shared/card-studio/stickers/keepsake-stickers.js';
import { fieldNotesStickers } from '../../../web/js/shared/card-studio/stickers/field-notes-stickers.js';

// An independent physical landmark for each hinged or rotating part, in SVG units.
const anchors = {
  'vinyl-deck': [44, 49],
  'table-fan': [50, 41],
  'meadow-mill': [48, 42],
  'kitchen-clock': [50, 50],
  'nursery-rocker': [50, 78],
  'garden-wren': [58, 55],
  'listening-bunny': [57, 44],
  'glass-wind-chime': [50, 44],
  'railway-signal': [49, 39],
  'cosmos-pot': [49, 65],
  'cinema-projector': [33, 32],
  'pearl-oyster': [50, 60],
  'creek-waterwheel': [59, 59],
  'hill-telescope': [51, 53],
  'reef-submarine': [22, 55],
  'tidepool-crab': [69, 54],
  'pond-dragonfly': [50, 51],
  'reef-turtle': [38, 55],
  'river-fly-reel': [45, 61],
  'lake-kayak': [50, 53],
  'summit-pennant': [45, 17],
  'tripod-kettle': [50, 19],
  'embers-campfire': [50, 69],
  'ribbon-kite': [48, 55],
  'weather-radar': [47, 48],
  'field-barometer': [50, 54],
  'woodland-woodpecker': [46, 49],
};

test('keepsake artwork, joints and loop seams in the Card Studio renderer', (t) =>
  checkCollection(t, keepsakeStickers, 30, 'sticker'));
test('field notes artwork, joints and loop seams in the Card Studio renderer', (t) =>
  checkCollection(t, fieldNotesStickers, 50, 'field-notes'));

async function checkCollection(t, collection, count, filename) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1150, height: 900 }, reducedMotion: 'no-preference' });
  const renderer = await build({
    entryPoints: ['web/js/features/card-studio/render/sticker.js'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'stickerQA',
  });
  const css = await readFile(new URL('../../../web/css/card-studio.css', import.meta.url), 'utf8');
  const vi = JSON.parse(await readFile(new URL('../../../web/assets/locales/vi.json', import.meta.url), 'utf8'));
  const items = collection.map(({ id, motion }) => ({
    id,
    animated: Boolean(motion),
    name: vi['cardStudio.sticker.' + id],
  }));
  assert.equal(items.length, count);
  assert.equal(items.filter((item) => item.animated).length, 20);
  await page.setContent(
    `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${count} sticker mới · Card Studio</title><h1>${count} sticker mới trong Card Studio</h1><main></main></html>`,
  );
  await page.addStyleTag({ content: css });
  await page.addStyleTag({
    content: `body { background:#fffaf3; color:#30242c; font:16px system-ui; margin:28px; }
    h1 { font-size:24px; } section { display:grid; grid-template-columns:repeat(auto-fit,minmax(142px,1fr)); gap:8px; }
    figure { margin:0; text-align:center; padding:8px 2px; } figure .cs-sticker { display:block; width:108px; height:108px; margin:auto; }`,
  });
  await page.addScriptTag({ content: renderer.outputFiles[0].text });
  await page.evaluate((items) => {
    const { document } = globalThis;
    for (const animated of [true, false]) {
      const title = document.createElement('h2');
      const group = items.filter((item) => item.animated === animated);
      title.textContent = group.length + (animated ? ' sticker động' : ' sticker tĩnh');
      const section = document.createElement('section');
      document.querySelector('main').append(title, section);
      for (const item of group) {
        const figure = document.createElement('figure');
        const caption = document.createElement('figcaption');
        caption.textContent = item.name;
        figure.dataset.id = item.id;
        figure.append(globalThis.stickerQA.renderSticker(item.id, { loopCount: 'infinite' }), caption);
        section.append(figure);
      }
    }
  }, items);
  const artifactDir = process.env.BROWSER_ARTIFACT_DIR;
  if (artifactDir) {
    await mkdir(artifactDir, { recursive: true });
    // Serialized SVG and CSS play offline, using the same artwork and keyframes as the app.
    await page.locator('script').evaluateAll((scripts) => scripts.forEach((script) => script.remove()));
    await writeFile(path.join(artifactDir, filename + '-preview.html'), await page.content());
    await page.screenshot({ path: path.join(artifactDir, filename + '-gallery.png'), fullPage: true });
  }

  for (const { id, animated } of items) {
    const svg = page.locator(`figure[data-id="${id}"] svg`);
    if (!animated) {
      assert.equal(await svg.evaluate((root) => root.getAnimations({ subtree: true }).length), 0, id);
      continue;
    }
    const stats = await svg.evaluate((root, anchor) => {
      const { DOMPoint, getComputedStyle } = globalThis;
      const groups = [...root.querySelectorAll('.cs-sticker__moving')];
      const animations = groups.map((group) => group.getAnimations()[0]);
      if (!animations.every(Boolean) || groups.length !== 2) throw Error('Expected animated cut and ink groups');
      const duration = animations[0].effect.getTiming().duration;
      for (const animation of animations) animation.pause();
      const ink = groups[1];
      const bounds = ink.getBBox();
      const center = new DOMPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      const fixed = anchor && new DOMPoint(...anchor);
      const corners = [bounds.x, bounds.x + bounds.width].flatMap((x) =>
        [bounds.y, bounds.y + bounds.height].map((y) => new DOMPoint(x, y)),
      );
      const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const point = fixed ? corners.reduce((a, b) => (distance(a, fixed) > distance(b, fixed) ? a : b)) : corners[0];
      const local = root.getCTM().inverse();
      const stats = { travel: 0, alphaRange: 0, anchorDrift: 0, maxStep: 0, maxAlphaStep: 0, mismatch: 0 };
      let start, last;
      const frames = Math.ceil((duration * 60) / 1000);
      for (let frame = 0; frame <= frames; frame++) {
        for (const animation of animations) animation.currentTime = (duration * frame) / frames;
        const [rim, art] = groups.map((group) => local.multiply(group.getCTM()));
        const sample = point.matrixTransform(art);
        const cut = point.matrixTransform(rim);
        const alpha = Number(getComputedStyle(ink).opacity);
        if (frame === Math.round(frames / 2)) {
          const middle = center.matrixTransform(art);
          stats.middle = { x: middle.x - center.x, y: middle.y - center.y, opacity: alpha };
        }
        start ??= { sample, alpha };
        last ??= start;
        stats.travel = Math.max(stats.travel, distance(start.sample, sample));
        stats.alphaRange = Math.max(stats.alphaRange, Math.abs(start.alpha - alpha));
        stats.maxStep = Math.max(stats.maxStep, distance(last.sample, sample));
        stats.maxAlphaStep = Math.max(stats.maxAlphaStep, Math.abs(last.alpha - alpha));
        stats.mismatch = Math.max(stats.mismatch, distance(cut, sample));
        if (fixed) stats.anchorDrift = Math.max(stats.anchorDrift, distance(fixed, fixed.matrixTransform(art)));
        if (frame === frames) stats.seam = distance(start.sample, sample) + Math.abs(start.alpha - alpha);
        last = { sample, alpha };
      }
      return stats;
    }, anchors[id] ?? null);
    const context = id + ' ' + JSON.stringify(stats);
    if (['little-jellyfish', 'cloud-balloon', 'harbour-sailboat', 'surprise-parcel'].includes(id))
      assert(stats.middle.y < -2, context);
    if (id === 'rubber-stamp') assert(Math.abs(stats.middle.y - 10) < 0.1, context);
    if (id === 'ridge-cable-car')
      assert(Math.abs(stats.middle.y + (stats.middle.x * 23) / 79) < 0.05 && stats.middle.x > 16, context);
    if (id === 'lilypad-frog' || id === 'bubble-flask') assert(stats.middle.y < -6, context);
    if (id === 'river-otter') assert(stats.middle.y > 7, context);
    if (id === 'meteor-night') assert(stats.middle.x < -9 && stats.middle.y > 9, context);
    if (id === 'dial-radio') assert(stats.middle.x > 22 && Math.abs(stats.middle.y) < 0.01, context);
    if (['coast-light', 'evening-firefly'].includes(id))
      assert(stats.middle.opacity < 0.3 && stats.travel < 0.01, context);
    assert(stats.travel > 3 || stats.alphaRange > 0.4, context);
    assert(stats.maxStep < 3 && stats.maxAlphaStep < 0.06, context);
    assert(stats.anchorDrift < 0.05 && stats.mismatch < 0.05 && stats.seam < 0.05, context);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('main').evaluate((node) => node.getAnimations({ subtree: true }).length), 0);
}
