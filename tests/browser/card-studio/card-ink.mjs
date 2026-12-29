import assert from 'node:assert/strict';

// Start with a fresh guest draft. All edits use the actual tools and pointer events.
export async function checkInkDrawing(browser, base) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 860 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    locale: 'vi-VN',
  });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const studio = page.locator('.cs-studio');
  const surface = studio.locator('.cs-editor .cs-card__ink-input');
  const paths = studio.locator('.cs-editor .cs-card__ink path');
  const ink = () => paths.evaluateAll((elements) => elements.map((el) => el.getAttribute('d')));
  const tool = (id) => studio.locator('.cs-ink-panel [data-value="' + id + '"]').click();
  const action = (id) => studio.locator('[data-editor-action="' + id + '"]').click();
  // Switching tools resizes the panel before ResizeObserver fits the paper.
  // Measure the paper and zoom together, after three identical frames.
  async function settledLayout() {
    await surface.waitFor();
    return studio.evaluate(async (root) => {
      const doc = root.ownerDocument;
      await doc.fonts.ready;
      const paper = root.querySelector('.cs-editor .cs-card__ink-input');
      const zoom = root.querySelector('.cs-zoom');
      let previous,
        stable = 0;
      for (let frame = 0; frame < 90; frame++) {
        await new Promise((resolve) => doc.defaultView.requestAnimationFrame(resolve));
        const { x, y, width, height, bottom } = paper.getBoundingClientRect();
        const top = zoom.getBoundingClientRect().top;
        const current = [x, y, width, height, top].join(',');
        stable = current === previous ? stable + 1 : 0;
        if (stable >= 2 && width > 0 && height > 0) return { x, y, width, height, bottom, top };
        previous = current;
      }
      throw new Error('Drawing surface did not settle');
    });
  }
  async function drag(points) {
    const box = await settledLayout();
    const move = ([x, y]) => page.mouse.move(box.x + box.width * x, box.y + box.height * y);
    await move(points[0]);
    await page.mouse.down();
    for (const point of points.slice(1)) await move(point);
    await page.mouse.up();
  }
  try {
    await page.goto(base + '/design/new?type=greeting');
    // Vẽ tay nằm trong nhóm Thành phần, ở giai đoạn Thiệp chính
    const cardStage = studio.locator('.cs-stage-tab[data-stage="card"]');
    if ((await cardStage.getAttribute('aria-current')) !== 'page') await cardStage.click();
    await studio.locator('.cs-rail [data-tab="components"]').click();
    // Màn hẹp hiện bộ chọn mục dạng danh sách thay cho các nút
    await studio.locator('.cs-panel').getByRole('combobox', { name: 'Thành phần', exact: true }).selectOption('draw');
    await surface.waitFor();
    await tool('brush');
    await drag([
      [0.1, 0.35],
      [0.9, 0.35],
    ]);
    const original = await ink();
    assert.equal(original.length, 1);
    await tool('eraser');
    assert(await studio.locator('.cs-ink-eraser [data-value="part"]').isChecked());
    const eraserSize = studio.locator('.cs-ink-eraser input');
    await eraserSize.press('ArrowRight');
    assert.equal(await eraserSize.inputValue(), '25');
    await eraserSize.press('ArrowLeft');
    await drag([
      [0.4, 0.2],
      [0.4, 0.48],
      [0.6, 0.48],
      [0.6, 0.2],
    ]);
    const cut = await ink();
    assert.equal(cut.length, 3);
    await action('undo');
    assert.deepEqual(await ink(), original);
    await action('redo');
    assert.deepEqual(await ink(), cut);
    await tool('stroke');
    await drag([
      [0.5, 0.2],
      [0.5, 0.5],
    ]);
    assert.deepEqual(await ink(), [cut[0], cut[2]]);
    await action('undo');
    page.once('dialog', (d) => d.accept());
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
    assert.deepEqual(await sliders.evaluateAll((items) => items.map((el) => el.value)), ['40', '5']);
    const sample = studio.locator('.cs-ink-preview path');
    assert.equal(await sample.getAttribute('stroke-width'), '40');
    assert.equal(await sample.getAttribute('opacity'), '0.05');
    const zoom = studio.locator('.cs-zoom');
    const area = await settledLayout();
    assert(area.top >= area.bottom, 'Zoom overlaps drawing paper: ' + JSON.stringify(area));
    await zoom.locator('.cs-zoom__value').click();
    await zoom.getByText('100%', { exact: true }).click();
    const editor = studio.locator('.cs-editor');
    const top = await editor.evaluate((el) => el.scrollTop);
    const cdp = await page.context().newCDPSession(page);
    for (let i = 0; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart',
        touchPoints: [120, 230].map((x, id) => ({ x, y: 350 - 12 * i, id })),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert((await editor.evaluate((el) => el.scrollTop)) > top);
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
