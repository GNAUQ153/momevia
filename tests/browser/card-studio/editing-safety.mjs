import assert from 'node:assert/strict';

// Real designer, history and preview. The disposable page keeps all draft saves in memory.
export async function checkEditingSafety(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.route('**/api/**', route => route.abort());
    await page.route('**/qa-editing-safety', route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="vi"><meta name="viewport" content="width=device-width">
        <link rel="stylesheet" href="/css/card-studio.css"><link rel="stylesheet" href="/css/card-studio-text.css">
        <link rel="stylesheet" href="/css/card-studio-preview.css"><link rel="stylesheet" href="/css/card-studio-details.css">
        <style>*{box-sizing:border-box}body{margin:0}main{height:100dvh}[hidden]{display:none!important}</style><main></main>`,
    }));
    await page.goto(base + '/qa-editing-safety');
    await page.evaluate(async () => {
      const { createDocument, validateDocument } = await import('/js/shared/canvas/index.js');
      const { createCardDesign } = await import('/js/shared/card-studio/index.js');
      const { mountDesigner } = await import('/js/pages/designer.js');
      const draft = createDocument({ presetId: 'envelope-basic' });
      const design = draft.cardStudio = createCardDesign({ mode: 'greeting' });
      const label = (id, y, locked) => ({ id, type: 'text', locked, x: 84, y, width: 430, height: 87, rotation: 0,
        props: { text: id, font: 'sans', size: 32, align: 'center', color: '#38243e' } });
      const legacy = label('legacy', 555, false);
      legacy.height = 40;
      legacy.props.text = 'Thiệp mời\nHẹn bạn vào thứ Bảy';
      design.card.elements = [label('editable', 65, false), label('locked', 350, true), legacy];
      const id = globalThis.crypto.randomUUID();
      const record = { id, title: 'QA', source: { kind: 'blank' }, document: validateDocument(draft), revision: 1 };
      const api = { async request(path, options) {
        if (path.startsWith('/designs/studio-catalog?')) return {};
        if (path === '/designs/card-plan/config') return null;
        if (path === '/designs/designs/' + id) return { design: structuredClone(record) };
        if (path.endsWith('/save')) {
          const input = JSON.parse(options.body);
          record.document = validateDocument(input.document);
          return { savedRevision: ++record.revision, mutationId: input.mutationId, documentHash: input.mutationId };
        }
        if (path.includes('/changes?')) return { revision: record.revision };
        throw new Error('Unexpected QA request ' + path);
      } };
      const studio = mountDesigner(globalThis.document.querySelector('main'), {
        id, user: { id: 'qa-editor', role: 'sender' }, api, mountEditorHeader() {}, navigate() {},
      });
      await studio.ready;
      globalThis.editingSafety = studio;
    });
    await page.locator('.cs-stage-tab[data-stage="card"]').click();
    const editable = page.locator('.cs-editor [data-element-id="editable"]');
    const editor = page.locator('.cs-el__edit');
    const layers = () => page.evaluate(() => globalThis.editingSafety.design.document.cardStudio.card.elements);
    const paste = value => editor.evaluate((field, text) => {
      const clipboardData = new globalThis.DataTransfer();
      clipboardData.setData('text/plain', text);
      field.dispatchEvent(new globalThis.ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, value);
    await editable.click();
    await page.keyboard.press('Enter');
    await editor.waitFor();
    assert(await editor.evaluate(field => field.ownerDocument.activeElement === field));
    await paste('x'.repeat(710));
    assert.equal(await editor.innerText(), 'editable');
    assert.match(await page.locator('.editor-error').innerText(), /600/);
    const letter = 'Tình bạn là một món quà. '.repeat(19) + 'DÒNG CUỐI';
    await paste(letter);
    assert.equal(await editor.innerText(), letter);
    assert(await editor.evaluate(field => field.clientHeight <= field.parentElement.clientHeight));
    await page.keyboard.press('Control+Enter');
    await editable.locator('.cs-el__text[data-fitted]').waitFor();
    const grown = (await layers())[0];
    assert(grown.height > 87 && grown.y + grown.height <= 350);
    assert.equal(grown.props.size, 32);
    const fitted = await editable.locator('.cs-el__text').getAttribute('data-fitted');
    const hint = page.locator('.cs-text-fit-hint:visible');
    await hint.filter({ hasText: fitted + ' px' }).waitFor();
    assert.match(await hint.innerText(), /32 px/);
    await page.keyboard.press('Enter');
    await paste('Changed');
    await page.keyboard.press('Control+Enter');
    assert.equal((await layers())[0].props.text, 'Changed');
    await page.keyboard.press('Control+z');
    assert.equal((await layers())[0].props.text, letter);
    const locked = (await layers())[1];
    await page.locator('.cs-editor [data-element-id="locked"]').click();
    for (const key of ['Shift+ArrowRight', 'Control+b', 'Delete']) await page.keyboard.press(key);
    assert.deepEqual((await layers())[1], locked);
    await page.locator('[data-editor-action="preview"]').click();
    const preview = page.locator('dialog.cs-preview[open]');
    await preview.locator('.cs-env__open-surface').press('Enter');
    await preview.locator('.cs-env__items.is-settled .cs-insert--card').press('Enter');
    const displayed = preview.locator('.cs-viewer__card [data-element-id="editable"] .cs-el__text[data-fitted]');
    await displayed.waitFor();
    assert.equal(await displayed.textContent(), letter);
    assert(await displayed.evaluate(box => box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth));
    await preview.locator('.cs-preview__close').click();

    // A legacy free-text layer can use empty space without rewriting the draft.
    const legacy = page.locator('.cs-editor [data-element-id="legacy"]');
    const oldBox = legacy.locator('.cs-el__text[data-extended]');
    await oldBox.waitFor();
    assert.equal(await oldBox.evaluate(node => node.firstElementChild.style.fontSize), '32px');
    const original = (await layers())[2];
    assert.equal(original.height, 40);
    await legacy.click();
    const history = action => page.locator('[data-editor-action="' + action + '"]').click();
    // Reducing the font must not expand even an old, undersized frame.
    await page.locator('[data-selection-tool="sizeDown"]').click();
    assert.deepEqual((await layers())[2], { ...original, props: { ...original.props, size: 30 } });
    await page.waitForFunction(() => {
      const line = globalThis.document.querySelector('.cs-editor .is-selected .cs-el__text[data-extended] > span')?.getBoundingClientRect();
      const bar = globalThis.document.querySelector('.cs-editor .cs-selection-bar')?.getBoundingClientRect();
      return line && bar?.height && (bar.top >= line.bottom + 8 || bar.bottom <= line.top - 8);
    });
    await history('undo');
    assert.deepEqual((await layers())[2], original);
    await hint.locator('button').click();
    const expanded = (await layers())[2];
    assert(expanded.height > 40);
    assert.equal(expanded.y + expanded.height / 2, original.y + original.height / 2);

    const drag = async (direction, dx, dy) => {
      const handle = page.locator('.cs-editor .moveable-control.moveable-' + direction);
      await page.waitForFunction(dir => {
        const box = globalThis.document.querySelector('.cs-editor .cs-selection')?.getBoundingClientRect();
        const grip = globalThis.document.querySelector('.cs-editor .moveable-control.moveable-' + dir)?.getBoundingClientRect();
        return box && grip &&
          Math.abs(grip.left + grip.width / 2 - (dir.includes('e') ? box.right : box.left + box.width / 2)) < 1 &&
          Math.abs(grip.top + grip.height / 2 - (dir.includes('s') ? box.bottom : box.top + box.height / 2)) < 1;
      }, direction);
      await handle.hover();
      const rect = await handle.boundingBox();
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 12 });
      await page.mouse.up();
    };
    await drag('se', 34, 11);
    const scaled = (await layers())[2];
    assert(scaled.width > expanded.width && scaled.props.size > expanded.props.size);
    assert.equal(scaled.props.size, Math.round(expanded.props.size * scaled.width / expanded.width));
    assert(Math.abs(scaled.height - expanded.height * scaled.width / expanded.width) < 2);
    await history('undo');
    assert.deepEqual((await layers())[2], expanded);
    await history('redo');
    assert.deepEqual((await layers())[2], scaled);
    assert(await legacy.evaluate(node => node.classList.contains('is-selected')));
    await drag('e', -46, 0);
    const narrowed = (await layers())[2];
    assert(narrowed.width < scaled.width);
    assert.equal(narrowed.props.size, scaled.props.size);
    await drag('e', 28, 0);
    const wider = (await layers())[2];
    assert(wider.width > narrowed.width);
    assert.equal(wider.props.size, scaled.props.size);
    await drag('s', 0, 18);
    const taller = (await layers())[2];
    assert(taller.height > wider.height);
    assert.equal(taller.props.size, scaled.props.size);

    const size = page.locator('.cs-panel .cs-tt__stepper--size input');
    await size.fill('60');
    await size.press('Enter');
    const larger = (await layers())[2];
    assert.equal(larger.props.size, 60);
    assert.equal(larger.width, taller.width);
    assert(larger.height > taller.height);
    await size.fill('20');
    await size.press('Enter');
    assert.deepEqual((await layers())[2], { ...larger, props: { ...larger.props, size: 20 } });
    assert.deepEqual((await layers())[1], locked);

    // If even the minimum font cannot fit, keep the full text but contain its ink.
    await page.evaluate(async () => {
      const { CardView } = await import('/js/features/card-studio/render/card.js');
      const design = structuredClone(globalThis.editingSafety.design.document.cardStudio);
      design.card.elements = [370, 376, 382].map((y, i) => ({
        ...design.card.elements[0], id: 'tiny-' + i, x: 200, y, width: 4, height: 4,
        props: { ...design.card.elements[0].props, text: i === 1 ? 'X'.repeat(600) : 'X' },
      }));
      const view = new CardView({ assetUrl: () => '', text: layer => layer.props.text, publicView: true });
      globalThis.document.body.append(view.render(design));
    });
    const tiny = page.locator('[data-element-id="tiny-1"] .cs-el__text[data-fitted]');
    await tiny.waitFor({ state: 'attached' });
    assert.equal((await tiny.textContent()).length, 600);
    assert.equal(await tiny.evaluate(box => globalThis.getComputedStyle(box).overflow), 'clip');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// A tap which selects a layer must not activate the floating button that
// appears under that same finger. Use an isolated guest draft, never a live save.
export async function checkMobileSelection(browser, base) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'vi-VN',
  });
  try {
    await page.route('**/api/**', route => {
      const auth = new URL(route.request().url()).pathname === '/api/auth/me';
      return route.fulfill({ status: auth ? 200 : 404, json: auth ? { user: null } : { error: 'Fixture' } });
    });
    await page.goto(base + '/design/new?type=greeting&selectedSet=cherry-post');
    const studio = page.locator('.cs-studio');
    const tool = tab => studio.locator(`.cs-rail__item[data-tab="${tab}"]`);
    await tool('card').tap();
    const toggle = studio.locator('.cs-panel__toggle');
    if (await toggle.getAttribute('aria-expanded') === 'true') await toggle.tap();
    const layers = studio.locator('.cs-editor .cs-el');
    const recipient = layers.filter({ hasText: 'Tên người nhận' }).first();
    await recipient.waitFor();
    const before = await layers.count();
    await recipient.evaluate(async el => { await el.ownerDocument.fonts.ready; });
    const rect = await recipient.boundingBox();
    await recipient.tap({ position: { x: Math.round(rect.width * .88), y: Math.round(rect.height / 2) } });
    await studio.locator('.cs-selection-bar').waitFor();
    assert.equal(await layers.count(), before);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert(await studio.locator('[data-editor-action="undo"]').isDisabled());

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(base + '/design/new?type=greeting&selectedSet=cherry-post');
    await tool('components').tap();
    await studio.locator('.cs-stage-tab[data-stage="card"]').tap();
    await studio.locator('.cs-sticker-search__input').waitFor();
    await page.waitForFunction(() => {
      const editor = globalThis.document.querySelector('.cs-editor');
      const canvas = editor?.getBoundingClientRect();
      const card = editor?.querySelector('.cs-card')?.getBoundingClientRect();
      return canvas && card && canvas.height >= 120 && card.top >= canvas.top - 1 && card.bottom <= canvas.bottom + 1;
    }, null, { timeout: 4500 });
    // Resize an existing tab, including while folded. The side rail must not
    // become a second and third row underneath a landscape canvas.
    await toggle.tap();
    await page.setViewportSize({ width: 568, height: 320 });
    await page.waitForFunction(() => {
      const canvas = globalThis.document.querySelector('.cs-editor')?.getBoundingClientRect();
      return canvas && canvas.height > 120;
    });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    const pager = studio.locator('.cs-rail-page');
    await pager.tap();
    await page.waitForFunction(() => globalThis.document.querySelector('.cs-rail').scrollTop > 0);
    await toggle.tap();
    await page.setViewportSize({ width: 820, height: 600 });
    await studio.locator('.cs-stage-tab[data-stage="envelope"]').tap();
    await studio.locator('.cs-sticker-search__input').waitFor();
    const view = studio.locator('.cs-canvas__view');
    assert((await view.boundingBox()).height > 220, 'Tablet leaves room for the envelope when choosing stickers');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForFunction(() => {
      const rail = globalThis.document.querySelector('.cs-rail');
      const active = rail.querySelector('[aria-current="true"]').getBoundingClientRect();
      const box = rail.getBoundingClientRect();
      return active.left >= box.left - 1 && active.right <= box.right + 1;
    });
  } finally {
    await page.close();
  }
}
