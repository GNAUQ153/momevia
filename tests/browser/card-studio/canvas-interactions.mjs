import assert from 'node:assert/strict';

/** Exercise canvas gestures without a login, API or persistent draft. */
export async function checkCanvasInteractions(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.route('**/qa-canvas-interactions', route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="vi">
        <link rel="stylesheet" href="/css/card-studio.css">
        <link rel="stylesheet" href="/css/card-studio-guides.css">
        <link rel="stylesheet" href="/css/card-studio-details.css">
        <style>*{box-sizing:border-box}body{margin:0}main{height:100vh}[hidden]{display:none!important}</style><main></main>`,
    }));
    await page.goto(base + '/qa-canvas-interactions');
    await page.evaluate(async () => {
      const { createDocument, validateDocument } = await import('/js/shared/canvas/index.js');
      const { createCardDesign } = await import('/js/shared/card-studio/index.js');
      const { CardStudio } = await import('/js/features/card-studio/studio/studio.js');
      const { createEditorStore } = await import('/js/features/canvas-editor/store.js');
      const doc = globalThis.document;
      const draft = createDocument({ presetId: 'envelope-basic' });
      const design = draft.cardStudio = createCardDesign({ mode: 'greeting' });
      const layer = (id, x, y, extra = {}) => ({ id, x, y, width: 110, height: 70, rotation: 0, type: 'text',
        props: { text: id, size: 24, font: 'sans', color: '#443344', align: 'center' }, ...extra });
      design.card.elements = [
        layer('left', 40, 70), layer('right', 370, 70), layer('move', 120, 260),
        layer('under', 140, 420), layer('above', 140, 420), layer('hidden', 140, 420, { hidden: true }),
        layer('locked', 160, 590, { locked: true }), layer('small', 80, 780, { width: 9, height: 8 }),
      ];
      const store = createEditorStore({ title: 'QA', document: validateDocument(draft) });
      const controller = new AbortController();
      const view = new CardStudio({
        signal: controller.signal, getDocument: () => store.get().document,
        commit: (mutate, label, options) => store.update(value => {
          mutate(value);
          validateDocument(value.document);
        }, label, options),
        title: doc.createElement('span'), status: doc.createElement('span'), notices: [],
        mountEditorHeader() {}, backLabel: 'QA', assetUrl: () => '', onError: error => { throw error; },
      });
      store.subscribe(() => view.render());
      doc.querySelector('main').append(view.element);
      view.element.querySelector('[data-editor-action="undo"]').addEventListener('click', () => store.undo());
      globalThis.readCanvasLayers = () => store.get().document.cardStudio.card.elements;
    });
    await page.locator('.cs-stage-tab[data-stage="card"]').click();
    const bounds = await page.locator('.cs-editor .cs-card__elements').boundingBox();
    const point = (x, y) => [bounds.x + x * bounds.width / 600, bounds.y + y * bounds.height / 840];
    const layers = () => page.evaluate(() => globalThis.readCanvasLayers());
    const selected = () => page.locator('.cs-editor .cs-el.is-selected').getAttribute('data-element-id');
    const menu = page.locator('.cs-selection-menu');
    const action = name => menu.getByRole('button', { name, exact: true });
    await page.mouse.click(...point(94, 784));
    assert.equal(await selected(), 'small');
    await page.mouse.click(...point(190, 455));
    assert.equal(await selected(), 'above');
    await page.keyboard.down('Alt');
    await page.mouse.click(...point(190, 455));
    await page.keyboard.up('Alt');
    assert.equal(await selected(), 'under');
    await page.keyboard.press('Shift+F10');
    await action('Sao chép').click();
    await page.mouse.click(...point(530, 730), { button: 'right' });
    await action('Dán').click();
    assert.equal((await layers()).at(4).props.text, 'under');
    await page.locator('[data-editor-action="undo"]').click();
    assert.equal((await layers()).length, 8);
    await page.mouse.click(...point(195, 621), { button: 'right' });
    assert(await action('Xoá').isDisabled());
    assert(await action('Căn mép trái').isDisabled());
    await page.keyboard.press('Escape');
    await page.mouse.click(...point(175, 295));
    await page.locator('.cs-editor .moveable-control').first().waitFor();
    await page.mouse.move(...point(175, 295));
    await page.mouse.down();
    await page.mouse.move(...point(263, 108), { steps: 8 });
    assert.equal(await page.locator('.cs-guide-gap').count(), 2);
    await page.mouse.up();
    const moved = (await layers())[2];
    assert.deepEqual([moved.x, moved.y], [205, 70]);
    assert.equal(await page.locator('.cs-canvas-guides span').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
