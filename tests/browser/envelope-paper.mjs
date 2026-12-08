import assert from 'node:assert/strict';
import sharp from 'sharp';

async function largestBrightnessJump(page, clip) {
  const { data, info } = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const brightness = Array.from({ length: info.height }, (_, row) => {
    let sum = 0;
    for (let column = 0; column < info.width; column++) {
      const i = (row * info.width + column) * info.channels;
      sum += .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
    }
    return sum / info.width;
  });
  return Math.max(...brightness.slice(1).map((value, row) => Math.abs(value - brightness[row])));
}

export async function checkEnvelopePaper(browser, base) {
  const page = await browser.newPage({ viewport: { width: 830, height: 960 } });
  try {
    await page.route('**/qa-envelope-paper', route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><link rel="stylesheet" href="/css/card-studio.css"><style>body{margin:0}.cs-env-stage{height:100vh}</style>',
    }));
    await page.goto(base + '/qa-envelope-paper');
    const clip = await page.evaluate(async () => {
      const { EnvelopeView } = await import('/js/features/card-studio/render/envelope.js');
      const { createCardDesign } = await import('/js/shared/card-studio/index.js');
      const design = createCardDesign({ templateId: 'editorial-noir' });
      design.seal.kind = 'none';
      const view = new EnvelopeView();
      const document = globalThis.document;
      document.body.append(view.render(design));
      const opening = view.open();
      globalThis.paperFixture = { view, opening, design };
      // Sample the last animated frame before the stationary lining takes over.
      await Promise.resolve();
      const [motion] = view.body.querySelector('.cs-env__flap').getAnimations();
      motion.pause();
      motion.currentTime = motion.effect.getTiming().duration - .1;
      const box = view.body.querySelector('.cs-env__inside').getBoundingClientRect();
      return { x: Math.round(box.x + box.width / 4), y: Math.round(box.y) - 5, width: Math.round(box.width / 2), height: 11 };
    });
    assert.equal(await page.locator('.cs-env__edge--top').count(), 0, 'The closed rim must leave the scene while the flap opens');
    const openingJump = await largestBrightnessJump(page, clip);
    assert(openingJump < 1.35, `Editorial Noir lining has a horizontal seam (brightness jump ${openingJump.toFixed(2)})`);

    const angledClip = await page.evaluate(async () => {
      const { view, opening } = globalThis.paperFixture;
      view.body.querySelector('.cs-env__flap').getAnimations()[0].finish();
      await opening;
      view.body.style.transition = 'none';
      view.body.style.transform = 'translateY(24%) rotateX(64deg)';
      const inner = view.body.querySelector('.cs-env__inside');
      const hinge = globalThis.document.createElement('span');
      Object.assign(hinge.style, { position: 'absolute', left: '50%', top: '0' });
      inner.append(hinge);
      const seam = hinge.getBoundingClientRect();
      const box = inner.getBoundingClientRect();
      hinge.remove();
      return { x: Math.round(seam.x - box.width / 4), y: Math.round(seam.y) - 7, width: Math.round(box.width / 2), height: 15 };
    });
    assert.equal(await page.locator('.cs-env__edge--top').count(), 0);
    const angledJump = await largestBrightnessJump(page, angledClip);
    assert(angledJump < 3.5, `Tilted Editorial Noir lining has a horizontal seam (brightness jump ${angledJump.toFixed(2)})`);
    await page.evaluate(() => globalThis.paperFixture.view.close());
    assert.equal(await page.locator('.cs-env__edge--top').count(), 1, 'The rim returns after closing');
    const closed = await page.evaluate(async () => {
      const { view, design } = globalThis.paperFixture;
      const pending = view.open();
      await Promise.resolve();
      const [motion] = view.body.querySelector('.cs-env__flap').getAnimations();
      // Studio can replace the flap on a design edit before the previous animation has finished.
      view.render(design);
      view.close();
      if (motion.playState !== 'idle') motion.finish();
      await pending;
      const flap = view.body.querySelector('.cs-env__flap');
      return {
        logicalOpen: view.opened,
        visualOpen: view.body.matches('.is-opening, .is-open, .is-folding'),
        front: new globalThis.DOMMatrix(globalThis.getComputedStyle(flap).transform).m22,
        flatLiner: globalThis.getComputedStyle(view.body.querySelector('.cs-env__inside-flat')).display,
      };
    });
    assert.deepEqual(closed, { logicalOpen: false, visualOpen: false, front: 1, flatLiner: 'none' });
  } finally {
    await page.close();
  }
}
