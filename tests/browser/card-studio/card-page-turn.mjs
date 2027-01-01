import assert from 'node:assert/strict';
import sharp from 'sharp';

export async function checkPageTurn(browser, base) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.route('**/qa-card-pages', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/css/card-studio.css"><link rel="stylesheet" href="/css/card-studio-details.css"><style>*{box-sizing:border-box}body{margin:0}</style><main></main>',
      }),
    );
    await page.goto(base + '/qa-card-pages');
    await page.evaluate(async () => {
      const { createCardDesign } = await import('/js/shared/card-studio/index.js');
      const { createDocument, publicDocument } = await import('/js/shared/canvas/index.js');
      const { mountCardPlayer } = await import('/js/features/card-studio/player.js');
      const design = createCardDesign({ mode: 'greeting', templateId: 'cherry-post' });
      design.backgroundEffect = { kinds: ['snow'], intensity: 1 };
      design.openEffect = { kind: 'none', intensity: 1, sound: false };
      design.pages = [
        { id: 'main', title: 'First', transition: 'fade' },
        {
          id: 'second',
          title: 'Second',
          transition: 'stack',
          card: { ...design.card, paperShape: 'heart', paperSize: 120, elements: [] },
        },
      ];
      design.items.paper = {
        kind: 'paper',
        card: { ...design.card, elements: [], paperShape: 'square', paperSize: 70 },
      };
      const draft = createDocument({ presetId: 'envelope-basic' });
      draft.cardStudio = design;
      mountCardPlayer(globalThis.document.querySelector('main'), {
        mode: 'public',
        document: publicDocument(draft),
        assetUrl: () => '',
      });
    });
    const viewer = page.locator('.cs-viewer');
    const sheet = viewer.locator('.cs-viewer__card');
    await page.locator('.cs-player__read').click();
    await sheet.waitFor();
    assert.ok(await page.locator('.cs-ambient__particle[data-effect="snow"]').count());
    await sheet.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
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
    assert.equal(await insert.evaluate((node) => node.ownerDocument.activeElement === node), true);
    await checkStudioZoom(page);
    await checkTornPaper(page);
    await checkShapedLayers(page);
    await checkUploadedSticker(page, base);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
  await checkPageAction(browser, base);
}

async function checkUploadedSticker(page, base) {
  await page.setViewportSize({ width: 375, height: 705 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base + '/qa-card-pages');
  await page.evaluate(async () => {
    const { createCardDesign, UPLOADED_STICKER } = await import('/js/shared/card-studio/index.js');
    const { createDocument, publicDocument, validateDocument } = await import('/js/shared/canvas/index.js');
    const { mountCardPlayer } = await import('/js/features/card-studio/player.js');
    const draft = createDocument({ presetId: 'envelope-basic' });
    const assetId = globalThis.crypto.randomUUID();
    draft.assets = [{ assetId, kind: 'image' }];
    draft.cardStudio = createCardDesign({ mode: 'greeting' });
    draft.cardStudio.items.sticker = {
      kind: 'sticker', stickerId: UPLOADED_STICKER, assetId, rotation: 37, note: 'QA note', animate: true,
    };
    mountCardPlayer(globalThis.document.querySelector('main'), {
      mode: 'public',
      document: publicDocument(validateDocument(JSON.parse(JSON.stringify(draft)))),
      assetUrl: () => '/assets/card-studio/reference-stickers/tet-2027-goat-mini-blossom-face.webp',
    });
  });
  await page.locator('.cs-env__open-surface, .cs-env__seal').first().press('Enter');
  await page.locator('.cs-env__items.is-settled [data-item="sticker"]').press('Enter');
  const sticker = page.locator('.cs-viewer__sticker');
  assert.equal(await sticker.innerText(), 'QA note');
  assert.equal(await sticker.evaluate((node) => node.matches('.cs-viewer__sheet')), false);
  const art = sticker.locator('.cs-viewer__sticker-art');
  assert.equal(await art.evaluate((node) => globalThis.getComputedStyle(node).rotate), '37deg');
  const image = await art.boundingBox();
  const note = await sticker.locator('.cs-viewer__intro').boundingBox();
  assert.ok(image.y + image.height <= note.y);
}

// Trang người nhận: nút chia sẻ nằm cùng hàng mũi tên chuyển trang, không đè lên nhau ở mọi bề ngang.
async function checkPageAction(browser, base) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.route('**/qa-card-action', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/css/card-studio.css"><style>*{box-sizing:border-box}body{margin:0}</style><main></main>',
      }),
    );
    // Ảnh của trang 2 (độ đậm 60%) được tải trước khi người nhận còn ở trang 1.
    const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#88aacc' } })
      .png()
      .toBuffer();
    await page.route('**/qa-warm/**', (route) => route.fulfill({ contentType: 'image/png', body: photo }));
    await page.goto(base + '/qa-card-action');
    await page.evaluate(async () => {
      const { createCardDesign } = await import('/js/shared/card-studio/index.js');
      const { createDocument, publicDocument } = await import('/js/shared/canvas/index.js');
      const { mountCardPlayer } = await import('/js/features/card-studio/player.js');
      const design = createCardDesign({ mode: 'greeting', templateId: 'cherry-post' });
      const assetId = globalThis.crypto.randomUUID();
      const picture = {
        id: globalThis.crypto.randomUUID(),
        type: 'image',
        x: 40,
        y: 40,
        width: 200,
        height: 200,
        rotation: 0,
        props: { assetId, frame: 'rect', frameColor: '#ffffff', focusX: 0.5, focusY: 0.5, zoom: 1, opacity: 60 },
      };
      design.pages = [
        { id: 'main', title: '' },
        { id: 'second', title: '', card: { ...design.card, elements: [picture] } },
      ];
      const draft = createDocument({ presetId: 'envelope-basic' });
      draft.cardStudio = design;
      draft.assets.push({ assetId, kind: 'image' });
      mountCardPlayer(globalThis.document.querySelector('main'), {
        mode: 'public',
        document: publicDocument(draft),
        assetUrl: (id) => '/qa-warm/' + id,
        // Trang cuối có phần hồi đáp nối bên dưới: hàng chia sẻ + chuyển trang vẫn giữ nguyên.
        reply: (host) => host.append(Object.assign(globalThis.document.createElement('p'), { textContent: 'Hồi đáp' })),
        pageAction: () =>
          Object.assign(globalThis.document.createElement('button'), {
            type: 'button',
            className: 'qa-share',
            textContent: 'Chia sẻ',
          }),
      });
    });
    const warmed = page.waitForRequest('**/qa-warm/**');
    await page.locator('.cs-player__read').click();
    const nav = page.locator('.cs-viewer .cs-page-nav--with-action');
    await nav.waitFor();
    await warmed;
    assert.equal(
      await page.locator('.cs-viewer .cs-viewer__card img[src^="/qa-warm/"]').count(),
      0,
      'ảnh trang 2 chưa hiện ở trang 1',
    );
    const steps = nav.locator('.cs-page-nav__step');
    assert.equal(await nav.locator(':scope > .qa-share').count(), 1);
    assert.deepEqual(
      await steps.evaluateAll((nodes) =>
        nodes.map((node) => [Boolean(node.getAttribute('aria-label')), node.disabled]),
      ),
      [
        [true, true],
        [true, false],
      ],
    );
    for (const width of [390, 320, 1280]) {
      await page.setViewportSize({ width, height: width > 400 ? 800 : 640 });
      const row = await nav.evaluate((node) => {
        const share = node.querySelector('.qa-share').getBoundingClientRect();
        const pager = node.querySelector('.cs-page-nav__pager').getBoundingClientRect();
        return {
          apart: share.right <= pager.left,
          level: Math.abs((share.top + share.bottom) / 2 - (pager.top + pager.bottom) / 2) <= 4,
          inside: share.left >= 0 && pager.right <= globalThis.innerWidth,
        };
      });
      assert.deepEqual(row, { apart: true, level: true, inside: true }, 'width ' + width);
    }
    const sheetTop = () =>
      page.locator('.cs-viewer .cs-viewer__card').evaluate((node) => Math.round(node.getBoundingClientRect().top));
    const firstTop = await sheetTop();
    await steps.last().click();
    await page.waitForFunction(() => globalThis.document.querySelector('.cs-page-nav__step:last-child')?.disabled);
    assert.equal(await sheetTop(), firstTop, 'trang cuối nối phần hồi đáp nằm cùng chỗ với trang 1');
    assert.equal(await nav.locator(':scope > .qa-share').count(), 1);
    assert.equal(
      await page
        .locator('.cs-viewer .cs-viewer__card img[src^="/qa-warm/"]')
        .evaluate((node) => node.closest('.cs-photo').style.opacity),
      '0.6',
    );
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function checkTornPaper(page) {
  const result = await page.evaluate(async () => {
    const { createCardDesign, PAPER_SHAPES } = await import('/js/shared/card-studio/index.js');
    const { createDocument, publicDocument } = await import('/js/shared/canvas/index.js');
    const { CardView } = await import('/js/features/card-studio/render/card.js');
    const draft = createDocument({ presetId: 'envelope-basic' });
    draft.cardStudio = createCardDesign({ mode: 'invitation', templateId: 'editorial-noir' });
    draft.cardStudio.card.border = 'deckle';
    draft.cardStudio.card.borderColor = '#123456';
    return PAPER_SHAPES.map((paperShape) => {
      draft.cardStudio.card.paperShape = paperShape;
      const published = publicDocument(JSON.parse(JSON.stringify(draft)));
      const view = new CardView({ text: () => '', assetUrl: () => '' });
      view.render(published.cardStudio);
      const root = view.element.querySelector('.cs-card__paper');
      const edge = root.querySelector('path[stroke="#123456"]');
      return {
        paperShape,
        saved: published.cardStudio.card.border,
        edge: Boolean(edge),
        irregular:
          paperShape === 'rectangle'
            ? edge?.getAttribute('d').length > 3000
            : Boolean(root.querySelector('filter feDisplacementMap')),
        shaped: view.element.hasAttribute('data-torn'),
      };
    });
  });
  assert.equal(result.length, 7);
  assert.ok(
    result.every((row) => row.saved === 'deckle' && row.edge && row.irregular && row.shaped),
    JSON.stringify(result),
  );
}

async function checkShapedLayers(page) {
  const result = await page.evaluate(async () => {
    const { createCardDesign } = await import('/js/shared/card-studio/index.js');
    const { createDocument, publicDocument, validateDocument } = await import('/js/shared/canvas/index.js');
    const { CardView, applyCardResponseTheme } = await import('/js/features/card-studio/render/card.js');
    const { changePaperShape, paperMoveLimit } = await import('/js/features/card-studio/studio/editing/paper-bounds.js');
    const draft = createDocument({ presetId: 'envelope-basic' });
    const design = createCardDesign({ mode: 'greeting', templateId: 'editorial-noir' });
    draft.cardStudio = design;
    const card = changePaperShape(design.card, 'heart');
    design.card = card;
    const photo = card.elements.find((item) => item.type === 'image');
    const view = new CardView({ text: () => '', assetUrl: () => '' });
    globalThis.document.body.append(view.render(design));
    const positions = () =>
      card.elements
        .filter((item) => item !== photo)
        .map((item) => view.node(item.id).getBoundingClientRect().toJSON());
    const before = positions();
    const move = (x, y) => {
      const [dx, dy] = paperMoveLimit(card, [photo])(x - photo.x - photo.width / 2, y - photo.y - photo.height / 2);
      photo.x += dx;
      photo.y += dy;
      return Math.round(photo.x + photo.width / 2);
    };
    const right = move(450, 280);
    const left = move(150, 280);
    const saved = publicDocument(validateDocument(JSON.parse(JSON.stringify(draft))));
    view.render(saved.cardStudio);
    const after = positions();
    view.dispose();
    view.element.remove();
    const response = globalThis.document.createElement('section');
    response.className = 'cs-detail--response';
    response.innerHTML = '<form class="reply-card"></form>';
    applyCardResponseTheme(response, { ...card, pattern: 'leopard-wine', border: 'leopard-print' });
    const tint = response.querySelector('.reply-card__paper path[opacity=".9"]');
    const circle = { paperShape: 'circle' };
    const box = { x: 254, y: 374, width: 92, height: 92, rotation: 0 };
    const [toEdge] = paperMoveLimit(circle, [box])(400, 0);
    box.x += toEdge;
    const [pastEdge] = paperMoveLimit(circle, [box])(400, 0);
    return {
      left,
      right,
      before,
      after,
      pastEdge,
      tintedHeart: Boolean(tint?.hasAttribute('transform')) && !response.hasAttribute('data-response-shade'),
    };
  });
  assert.equal(result.right, 450);
  assert.equal(result.left, 150);
  assert.deepEqual(result.after, result.before);
  assert.equal(result.pastEdge, 0);
  assert.ok(result.tintedHeart);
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
    const view = new CardExperience(host, {
      assetUrl,
      labels: playerLabels(),
      text: cardText,
      initials: cardInitials,
      recipient: () => '',
      paintBackground: false,
    });
    view.render(draft);
    await view.open({ quiet: true });
  });
  const item = page.locator('[data-item="card"]');
  const viewer = page.locator('.cs-viewer');
  await item.evaluate((node) => {
    node.click();
    node.closest('.cs-experience').querySelector('.cs-viewer__back').click();
  });
  assert.ok(await viewer.isHidden(), 'Immediate dismissal must not jump to full size');
  const sample = async (closing) =>
    page.evaluate((closing) => {
      const root = globalThis.document.querySelector('.cs-experience');
      const source = root.querySelector('[data-item="card"]');
      const scene = root.querySelector('.cs-experience__scene');
      if (closing) root.querySelector('.cs-viewer__back').click();
      else source.click();
      const target = root.querySelector('.cs-viewer__card');
      const tracks = [target, source, scene].flatMap((node) => node.getAnimations());
      for (const track of tracks) {
        track.pause();
        track.currentTime = track.effect.getTiming().duration * (closing ? 0.76 : 0.24);
      }
      const opacity = (node) => Number(globalThis.getComputedStyle(node).opacity);
      const state = [
        opacity(source),
        opacity(target),
        opacity(scene),
        target.getBoundingClientRect().width,
        source.getBoundingClientRect().width,
      ];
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
  assert.equal(await item.evaluate((node) => globalThis.getComputedStyle(node).opacity), '1');
}
