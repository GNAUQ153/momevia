import assert from 'node:assert/strict';

export async function checkPageTurn(browser, base) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.route('**/qa-card-pages', route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/css/card-studio.css"><link rel="stylesheet" href="/css/card-studio-details.css"><style>*{box-sizing:border-box}body{margin:0}</style><main></main>',
    }));
    await page.goto(base + '/qa-card-pages');
    await page.evaluate(async () => {
      const { createCardDesign } = await import('/js/shared/card-studio/index.js');
      const { createDocument, publicDocument } = await import('/js/shared/canvas/index.js');
      const { mountCardPlayer } = await import('/js/features/card-studio/player.js');
      const design = createCardDesign({ mode: 'greeting', templateId: 'cherry-post' });
      design.backgroundEffect = { kinds: ['snow'], intensity: 1 };
      design.openEffect = { kind: 'none', intensity: 1, sound: false };
      design.pages = [{ id: 'main', title: 'First', transition: 'fade' },
        { id: 'second', title: 'Second', transition: 'stack', card: { ...design.card, paperShape: 'heart', paperSize: 120, elements: [] } }];
      design.items.paper = { kind: 'paper', card: { ...design.card, elements: [], paperShape: 'square', paperSize: 70 } };
      const draft = createDocument({ presetId: 'envelope-basic' });
      draft.cardStudio = design;
      mountCardPlayer(globalThis.document.querySelector('main'), {
        mode: 'public', document: publicDocument(draft), assetUrl: () => '',
      });
    });
    const viewer = page.locator('.cs-viewer');
    const sheet = viewer.locator('.cs-viewer__card');
    await page.locator('.cs-player__read').click();
    await sheet.waitFor();
    assert.ok(await page.locator('.cs-ambient__particle[data-effect="snow"]').count());
    await sheet.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
    const client = await page.context().newCDPSession(page);
    const touch = (type, x) => client.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: 380 }] : [] });
    await touch('touchStart', 300);
    for (const x of [260, 210, 150, 90]) await touch('touchMove', x);
    await viewer.locator('.cs-turn-under').waitFor();
    await touch('touchEnd');
    await viewer.locator('.cs-turn-out').waitFor({ state: 'detached' });
    assert.equal(await viewer.locator('.cs-page-nav__label').innerText(), 'Second');
    const box = await sheet.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await viewer.locator('.cs-page-nav button').first().click();
    assert.equal(await viewer.locator('.cs-page-nav__label').innerText(), 'First');
    assert.equal(await viewer.locator('.cs-turn-out').count(), 0);
    await viewer.locator('.cs-viewer__back').click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('.cs-env__seal').click();
    const insert = page.locator('.cs-env__items.is-settled [data-item="paper"]');
    await insert.press('Enter');
    await sheet.waitFor();
    assert.equal(await viewer.locator('.cs-page-nav').count(), 0);
    assert.ok(await sheet.locator('.cs-card[data-shaped]').count());
    await viewer.locator('.cs-viewer__back').click();
    await viewer.waitFor({ state: 'hidden' });
    assert.equal(await insert.evaluate(node => node.ownerDocument.activeElement === node), true);
    await checkStudioZoom(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function checkStudioZoom(page) {
  await page.setViewportSize({ width: 822, height: 902 });
  await page.evaluate(async () => {
    const { CardExperience } = await import('/js/features/card-studio/render/experience.js');
    const { playerLabels, cardText, cardInitials } = await import('/js/features/card-studio/player.js');
    const { setPreviewSample } = await import('/js/features/card-studio/preview.js');
    const { document: draft, assetUrl } = setPreviewSample('editorial-noir', 'invitation');
    const host = globalThis.document.createElement('main');
    host.className = 'cs-canvas__envelope';
    host.style.height = '100vh';
    globalThis.document.body.replaceChildren(host);
    const view = new CardExperience(host, { assetUrl, labels: playerLabels(), text: cardText, initials: cardInitials,
      recipient: () => '', paintBackground: false });
    view.render(draft);
    await view.open({ quiet: true });
  });
  const item = page.locator('[data-item="card"]');
  const viewer = page.locator('.cs-viewer');
  await item.evaluate(node => {
    node.click();
    node.closest('.cs-experience').querySelector('.cs-viewer__back').click();
  });
  assert.ok(await viewer.isHidden(), 'Immediate dismissal must not jump to full size');
  const sample = async closing => page.evaluate(closing => {
    const root = globalThis.document.querySelector('.cs-experience');
    const source = root.querySelector('[data-item="card"]');
    const scene = root.querySelector('.cs-experience__scene');
    if (closing) root.querySelector('.cs-viewer__back').click();
    else source.click();
    const target = root.querySelector('.cs-viewer__card');
    const tracks = [target, source, scene].flatMap(node => node.getAnimations());
    for (const track of tracks) {
      track.pause();
      track.currentTime = track.effect.getTiming().duration * (closing ? .76 : .24);
    }
    const opacity = node => Number(globalThis.getComputedStyle(node).opacity);
    const state = [opacity(source), opacity(target), opacity(scene), target.getBoundingClientRect().width, source.getBoundingClientRect().width];
    for (const track of tracks) track.play();
    return state;
  }, closing);
  for (const closing of [false, true]) {
    const [small, large, envelope, width, original] = await sample(closing);
    assert.equal(small, 0, 'No second copy of the insert behind the moving card');
    assert.equal(large, 1);
    assert.ok(envelope > 0 && envelope < 1, 'Envelope fades with the moving card');
    assert.ok(width > original && width < 600);
    await page.locator('.cs-viewer.is-revealing').waitFor({ state: 'detached' });
  }
  assert.ok(await viewer.isHidden());
  assert.equal(await item.evaluate(node => globalThis.getComputedStyle(node).opacity), '1');
}
