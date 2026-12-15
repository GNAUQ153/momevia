import assert from 'node:assert/strict';

// Start with a fresh guest draft. All edits use the actual tools and pointer events.
export async function checkInkDrawing(browser, base) {
  const page = await browser.newPage({ viewport: { width: 390, height: 860 }, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', locale: 'vi-VN' });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const studio = page.locator('.cs-studio');
  const surface = studio.locator('.cs-editor .cs-card__ink-input');
  const paths = studio.locator('.cs-editor .cs-card__ink path');
  const ink = () => paths.evaluateAll(elements => elements.map(el => el.getAttribute('d')));
  const tool = id => studio.locator('.cs-ink-panel [data-value="' + id + '"]').click();
  const action = id => studio.locator('[data-editor-action="' + id + '"]').click();
  async function drag(points) {
    await surface.click({ trial: true });
    const box = await surface.boundingBox();
    const move = ([x, y]) => page.mouse.move(box.x + box.width * x, box.y + box.height * y);
    await move(points[0]);
    await page.mouse.down();
    for (const point of points.slice(1)) await move(point);
    await page.mouse.up();
  }
  try {
    await page.goto(base + '/design/new?type=greeting');
    await studio.locator('.cs-rail [data-tab="draw"]').click();
    await surface.waitFor();
    await tool('brush');
    await drag([[.1, .35], [.9, .35]]);
    const original = await ink();
    assert.equal(original.length, 1);
    await tool('eraser');
    assert(await studio.locator('.cs-ink-eraser [data-value="part"]').isChecked());
    const eraserSize = studio.locator('.cs-ink-eraser input');
    await eraserSize.press('ArrowRight');
    assert.equal(await eraserSize.inputValue(), '25');
    await eraserSize.press('ArrowLeft');
    await drag([[.4, .2], [.4, .48], [.6, .48], [.6, .2]]);
    const cut = await ink();
    assert.equal(cut.length, 3);
    await action('undo');
    assert.deepEqual(await ink(), original);
    await action('redo');
    assert.deepEqual(await ink(), cut);
    await tool('stroke');
    await drag([[.5, .2], [.5, .5]]);
    assert.deepEqual(await ink(), [cut[0], cut[2]]);
    await action('undo');
    page.once('dialog', d => d.accept());
    await studio.locator('.cs-ink-clear').click();
    assert.equal(await paths.count(), 0);
    await action('undo');
    assert.deepEqual(await ink(), cut);
    await tool('marker');
    await studio.locator('.cs-ink-settings summary').click();
    const sliders = studio.locator('.cs-ink-sliders input');
    await sliders.first().press('End');
    await sliders.last().press('Home');
    await tool('eraser');
    await tool('marker');
    assert.deepEqual(await sliders.evaluateAll(items => items.map(el => el.value)), ['40', '5']);
    const sample = studio.locator('.cs-ink-preview path');
    assert.equal(await sample.getAttribute('stroke-width'), '40');
    assert.equal(await sample.getAttribute('opacity'), '0.05');
    const zoom = studio.locator('.cs-zoom');
    // The preview changes the panel height. CardEditor fits the paper in ResizeObserver.
    await page.waitForFunction(() => {
      const paper = globalThis.document.querySelector('.cs-editor .cs-card__ink-input');
      const controls = globalThis.document.querySelector('.cs-studio .cs-zoom');
      return paper && controls && controls.getBoundingClientRect().top >= paper.getBoundingClientRect().bottom;
    }, undefined, { timeout: 3000 });
    const area = await surface.boundingBox();
    assert((await zoom.boundingBox()).y >= area.y + area.height);
    await zoom.locator('.cs-zoom__value').click();
    await zoom.getByText('100%', { exact: true }).click();
    const editor = studio.locator('.cs-editor');
    const top = await editor.evaluate(el => el.scrollTop);
    const cdp = await page.context().newCDPSession(page);
    for (let i = 0; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart',
        touchPoints: [120, 230].map((x, id) => ({ x, y: 350 - 12 * i, id })) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert(await editor.evaluate(el => el.scrollTop) > top);
    assert.deepEqual(await ink(), cut);
    await zoom.locator('.cs-zoom__value').click();
    await zoom.locator('[data-kind="fit"]').click();
    await studio.locator('.cs-rail [data-tab="card"]').click();
    await studio.locator('[data-card-binding="message"]').fill('Chúc bạn vui!');
    await editor.getByText('Chúc bạn vui!', { exact: true }).waitFor();
    assert.deepEqual(await ink(), cut);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
