import assert from 'node:assert/strict';
import sharp from 'sharp';

async function largestBrightnessJump(page, clip) {
  const { data, info } = await sharp(await page.screenshot({ clip }))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const brightness = Array.from({ length: info.height }, (_, row) => {
    let sum = 0;
    for (let column = 0; column < info.width; column++) {
      const i = (row * info.width + column) * info.channels;
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
    return sum / info.width;
  });
  return Math.max(...brightness.slice(1).map((value, row) => Math.abs(value - brightness[row])));
}

export async function checkEnvelopePaper(browser, base) {
  const page = await browser.newPage({ viewport: { width: 830, height: 960 } });
  try {
    await page.route('**/qa-envelope-paper', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><link rel="stylesheet" href="/css/card-studio.css"><style>body{margin:0}.cs-env-stage{height:100vh}</style>',
      }),
    );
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
      motion.currentTime = motion.effect.getTiming().duration - 0.1;
      const box = view.body.querySelector('.cs-env__inside').getBoundingClientRect();
      return {
        x: Math.round(box.x + box.width / 4),
        y: Math.round(box.y) - 5,
        width: Math.round(box.width / 2),
        height: 11,
      };
    });
    assert.equal(
      await page.locator('.cs-env__edge--top').count(),
      0,
      'The closed rim must leave the scene while the flap opens',
    );
    const openingJump = await largestBrightnessJump(page, clip);
    assert(
      openingJump < 1.35,
      `Editorial Noir lining has a horizontal seam (brightness jump ${openingJump.toFixed(2)})`,
    );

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
      return {
        x: Math.round(seam.x - box.width / 4),
        y: Math.round(seam.y) - 7,
        width: Math.round(box.width / 2),
        height: 15,
      };
    });
    assert.equal(await page.locator('.cs-env__edge--top').count(), 0);
    const angledJump = await largestBrightnessJump(page, angledClip);
    assert(
      angledJump < 3.5,
      `Tilted Editorial Noir lining has a horizontal seam (brightness jump ${angledJump.toFixed(2)})`,
    );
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
    const sealOpacity = await page.evaluate(async () => {
      const { view, design } = globalThis.paperFixture;
      design.seal.kind = 'wax';
      view.render(design);
      const seal = view.body.querySelector('.cs-env__seal');
      const opacity = () => globalThis.getComputedStyle(seal).opacity;
      const states = [opacity()];
      for (let cycle = 0; cycle < 2; cycle++) {
        await view.open({ reducedMotion: true });
        states.push(opacity());
        // Studio removes this stage while editing the card, then resets it before reattaching.
        view.element.remove();
        view.close();
        globalThis.document.body.append(view.element);
        states.push(opacity());
      }
      return states;
    });
    assert.deepEqual(sealOpacity, ['1', '0', '1', '0', '1'], 'The seal returns on every trip back from the card');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const fade = await page.evaluate(async () => {
      const { view } = globalThis.paperFixture;
      const seal = view.body.querySelector('.cs-env__seal');
      await view.open({ reducedMotion: true });
      view.element.remove();
      view.close({ animateSeal: true });
      globalThis.document.body.append(view.element);
      const [arrival] = seal.getAnimations();
      await arrival.ready;
      arrival.currentTime = arrival.effect.getTiming().duration / 2;
      const halfway = Number(globalThis.getComputedStyle(seal).opacity);
      const opening = view.open({ reducedMotion: true });
      const departure = seal.getAnimations()[0];
      const resumedAt = Number(departure.effect.getKeyframes()[0].opacity);
      await opening;
      await view.foldClosed(false);
      const [settling] = seal.getAnimations();
      await settling.finished;
      return {
        halfway,
        resumedAt,
        end: globalThis.getComputedStyle(seal).opacity,
        active: seal.getAnimations().length,
      };
    });
    assert(fade.halfway > 0 && fade.halfway < 1);
    assert(Math.abs(fade.halfway - fade.resumedAt) < 0.02, 'Reopening continues from the visible opacity');
    assert.equal(fade.end, '1');
    assert.equal(fade.active, 0);
    const interrupted = await page.evaluate(async () => {
      const { view } = globalThis.paperFixture;
      const seal = view.body.querySelector('.cs-env__seal');
      const opening = view.open();
      const [departure] = seal.getAnimations();
      departure.pause();
      departure.currentTime = departure.effect.getTiming().duration * 0.7;
      const before = Number(globalThis.getComputedStyle(seal).opacity);
      view.close({ animateSeal: true });
      const [arrival] = seal.getAnimations();
      const after = Number(arrival.effect.getKeyframes()[0].opacity);
      await Promise.all([opening, arrival.finished]);
      return { before, after };
    });
    assert(interrupted.before > 0 && interrupted.before < 1);
    assert.equal(interrupted.before, interrupted.after);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(
      await page.evaluate(async () => {
        const { view } = globalThis.paperFixture;
        await view.open({ reducedMotion: true });
        view.close({ animateSeal: true });
        return view.body.querySelector('.cs-env__seal').getAnimations().length;
      }),
      0,
    );
  } finally {
    await page.close();
  }
}
