import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, devices } from 'playwright';
import {
  PACKAGING_OPENINGS,
  PACKAGING_KINDS,
  PACKAGING_PRESETS,
} from '../../../web/js/shared/card-studio/packaging.js';
import { confirmGiftAccess } from './gift-access.mjs';

const leadPart = { box: 'lid', drawer: 'tray', parcel: 'peel', scroll: 'roll', book: 'cover', gatefold: 'right' };
const closePart = { box: 'lid', drawer: 'handle', scroll: 'roll', book: 'cover', gatefold: 'left' };
const openingByKind = {
  box: 'confetti',
  drawer: 'sparkles',
  parcel: 'hearts',
  scroll: 'sparkles',
  book: 'hearts',
  gatefold: 'confetti',
};

async function checkCardHandoff(page, insert, selector, activate, expand = true) {
  const source = await insert.boundingBox();
  assert(source?.width > 0);
  await page.evaluate((target) => {
    const browser = globalThis;
    const native = browser.Element.prototype.animate;
    browser.__cardHandoff = null;
    browser.Element.prototype.animate = function (frames, options) {
      if (!this.matches(target)) return native.call(this, frames, options);
      browser.Element.prototype.animate = native;
      const rect = this.getBoundingClientRect();
      const animation = native.call(this, frames, options);
      const keyframes = animation.effect.getKeyframes();
      const transform = new browser.DOMMatrix(keyframes[0].transform);
      browser.__cardHandoff = {
        x: rect.left + rect.width / 2 + transform.e,
        y: rect.top + rect.height / 2 + transform.f,
        width: rect.width * Math.abs(transform.a) + rect.height * Math.abs(transform.c),
        finalWidth: rect.width,
        duration: animation.effect.getTiming().duration,
        compositeOnly: keyframes.every((frame) =>
          Object.keys(frame).every((key) =>
            ['transform', 'opacity', 'offset', 'computedOffset', 'easing', 'composite'].includes(key),
          ),
        ),
      };
      return animation;
    };
  }, selector);
  await activate();
  const handoff = await (
    await page.waitForFunction(() => globalThis.__cardHandoff, null, { timeout: 5000 })
  ).jsonValue();
  assert(
    Math.abs(handoff.width - source.width) < 2,
    `First-frame width ${handoff.width}px matches the printed card at ${source.width}px`,
  );
  assert(Math.abs(handoff.x - source.x - source.width / 2) < 2);
  assert(Math.abs(handoff.y - source.y - source.height / 2) < 2);
  assert((expand ? handoff.finalWidth > source.width : handoff.finalWidth < source.width) && handoff.duration >= 300);
  assert(handoff.compositeOnly);
  console.log(
    `PASS ${selector}: ${Math.round(handoff.width)} to ${Math.round(handoff.finalWidth)} px over ${handoff.duration} ms, anchored to the source card.`,
  );
}

async function dragPackage(
  context,
  page,
  trigger,
  part,
  opening,
  fraction,
  complete,
  during,
  { touch = true, body = trigger, grip = trigger, clearance = 0, retain = false } = {},
) {
  const input = touch ? await context.newCDPSession(page) : null;
  const bounds = await body.boundingBox();
  const gripBox = await grip.boundingBox();
  const start = await trigger.evaluate(
    (node, { rect, clearance }) => {
      // A triangular envelope flap can be partially covered by the card.
      for (const yOffset of [0.5, 0.6, 0.25, 0.75, 0.9]) {
        for (const xOffset of [0.5, 0.25, 0.75, 0.12, 0.88]) {
          const x = Math.round(rect.x + rect.width * xOffset);
          const y = Math.round(rect.y + rect.height * yOffset);
          const offsets = [
            [0, 0],
            [-clearance, 0],
            [clearance, 0],
            [0, -clearance],
            [0, clearance],
          ];
          if (offsets.every(([dx, dy]) => node.contains(node.ownerDocument.elementFromPoint(x + dx, y + dy))))
            return { x, y };
        }
      }
      return null;
    },
    { rect: gripBox, clearance },
  );
  assert(start, 'The drag target has an exposed hit area: ' + (await trigger.getAttribute('class')));
  const travel = Math.max(44, (opening.axis === 'x' ? bounds.width : bounds.height) * (opening.travel ?? 0.36));
  const before = await part.evaluate((node) => node.style.transform);
  try {
    if (input) await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
    }
    for (let step = 1; step <= 5; step++) {
      const at = {
        ...start,
        [opening.axis]: start[opening.axis] + ((travel * fraction * step) / 5) * opening.direction,
      };
      if (input) await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at] });
      else await page.mouse.move(at.x, at.y);
      await delay(22);
    }
    const node = await part.elementHandle();
    await page.waitForFunction(
      ({ node, before }) => node.style.transform !== before,
      { node, before },
      { timeout: 2000 },
    );
    await during?.();
    if (!complete) await delay(120);
    if (input) await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.mouse.up();
    if (!complete) {
      if (!retain) await page.waitForFunction(({ node, before }) => node.style.transform === before, { node, before });
      assert(await trigger.isVisible(), 'A short drag leaves the package closed');
    }
  } finally {
    await input?.detach();
  }
}

async function dragClose(context, page, body, kind, touch) {
  const leaf = kind === 'gatefold' && touch ? 'right' : closePart[kind];
  const part = body.locator('.cs-package__' + leaf);
  const edge = part.locator('.cs-package__close-edge');
  await edge.waitFor();
  const opening = PACKAGING_OPENINGS[kind];
  // The left leaf closes toward the right, independent of the opening swipe.
  const close = { ...opening, direction: leaf === 'left' ? 1 : -opening.direction };
  await dragPackage(context, page, edge, part, close, 0.78, true, undefined, { touch, body });
  await body.locator('.cs-package__trigger').waitFor();
}

async function checkSideDepth(page, body, kind, screenshot) {
  const trigger = body.locator('.cs-package__trigger');
  await trigger.focus();
  const turn = async (key) => {
    for (let step = 0; step < 6; step++) await page.keyboard.press(key);
    return body.evaluate(async (node) => {
      await Promise.allSettled(node.getAnimations().map((animation) => animation.finished));
      const matrix = new globalThis.DOMMatrix(globalThis.getComputedStyle(node).transform);
      return (Math.atan2(matrix.m31, matrix.m11) * 180) / Math.PI;
    });
  };
  assert(Math.abs((await turn('ArrowRight')) - 90) < 0.1, `${kind} turns edge-on with the keyboard`);
  // Measure the projected side itself. The invisible opening button spans the whole package.
  const side = kind === 'scroll' ? '.cs-scroll-cap--start' : '.cs-pack-depth__wall:is([data-wall="left"], [data-wall="right"])';
  const visible = await body.locator(side).evaluateAll((walls) =>
    walls.some((wall) => {
      const rect = wall.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1 && wall.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    }),
  );
  assert(visible, `${kind} has a visible side at 90 degrees`);
  await screenshot(page, `studio-${kind}-side.png`);
  assert(Math.abs(await turn('ArrowLeft')) < 0.1, `${kind} returns to its front with the keyboard`);
  assert(await trigger.evaluate((node) => node.ownerDocument.activeElement === node));
}

export async function runPackagingBrowser(base, account, { browserType = chromium, device = 'Pixel 7' } = {}) {
  const browser = await browserType.launch({
    channel: browserType === chromium ? process.env.BROWSER_CHANNEL || undefined : undefined,
  });
  const senderContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const recipientContext = await browser.newContext({ ...devices[device], reducedMotion: 'no-preference' });
  const errors = [];
  const screenshot = async (page, name) => {
    if (process.env.PACKAGING_SCREENSHOTS)
      await page.screenshot({ path: path.join(process.env.PACKAGING_SCREENSHOTS, name), scale: 'css' });
  };
  try {
    const sender = await senderContext.newPage();
    sender.on('pageerror', (error) => errors.push(error.message));
    await sender.goto(base + '/login');
    const form = sender.locator('#email-login-form');
    await form.locator('[name="email"]').fill(account.email);
    await form.locator('[name="password"]').fill(account.password);
    await form.locator('[type="submit"]').click();
    await sender.waitForURL('**/studio');
    await sender.locator('.studio-space__greeting').waitFor();
    await sender.goto(base + '/design/new?type=greeting&selectedSet=cherry-post');
    await sender.waitForURL(/\/design\/[a-f\d-]{36}$/);
    const studio = sender.locator('.cs-studio');
    const rail = (name) => studio.locator(`.cs-rail__item[data-tab="${name}"]`);
    const body = studio.locator('.cs-canvas__envelope .cs-env');
    const stage = studio.locator('.cs-canvas__envelope .cs-env-stage');
    const turn = studio.getByRole('button', { name: 'Lật phong thư', exact: true });
    const closeWrap = studio.getByRole('button', { name: 'Gói lại', exact: true });
    await rail('design').waitFor();
    if ((await rail('design').getAttribute('aria-expanded')) !== 'true') await rail('design').click();
    const picker = studio.getByRole('radiogroup', { name: 'Cách gói', exact: true });
    assert.equal(await picker.getByRole('radio').count(), PACKAGING_KINDS.length + 2);
    assert.equal(await picker.getByRole('radio').and(picker.locator('[data-value="red-packet"]')).count(), 1);
    assert.equal(await picker.locator('.cs-package__sample .cs-package').count(), PACKAGING_KINDS.length);
    const envelopeStickers = await body.locator('.cs-env__sticker').count();
    assert(envelopeStickers > 0);
    assert(await studio.getByRole('radiogroup', { name: 'Kiểu dáng', exact: true }).isVisible());
    const shapes = studio.getByRole('radiogroup', { name: 'Kiểu dáng', exact: true });
    await turn.press('Enter');
    assert.equal(await stage.getAttribute('data-side'), 'back');
    await shapes.locator('[data-value="pointed"]').click();
    assert.equal(await stage.getAttribute('data-side'), 'front');
    await shapes.locator('[data-value="classic"]').click();
    await turn.press('Enter');
    await screenshot(sender, 'studio-packaging-picker.png');
    for (const kind of PACKAGING_KINDS) {
      await picker.locator(`[data-value="${kind}"]`).click();
      await body.locator(`.cs-package--${kind}`).waitFor();
      const unavailable = ['seal', 'envelope:material', 'envelope:liner', 'envelope:pattern'];
      assert.equal(await studio.locator(unavailable.map(tab => `[data-sub-tab="${tab}"]`).join(',')).count(), 0);
      assert.equal(await body.locator('.cs-env__sticker').count(), 0, 'Legacy envelope motifs stay on the envelope');
      assert(
        await body.locator('.cs-package__prompt').evaluate((node) => {
          const prompt = node.getBoundingClientRect();
          const parts = [...node.closest('.cs-env').querySelectorAll('.cs-package__part')];
          const visible = parts.filter(
            (part) => Number(part.style.opacity) > 0 && !part.matches('.cs-package--scroll .cs-package__base'),
          );
          return prompt.top >= Math.max(...visible.map((part) => part.getBoundingClientRect().bottom)) + 12;
        }),
        'Opening helper has its own line below the package',
      );
      assert.equal(await stage.getAttribute('data-side'), 'front', 'A new package starts at the front');
      const skinSelector = kind === 'scroll' ? '.cs-package__roll' : '.cs-package__part';
      const closedSkin = body.locator(skinSelector).first();
      const skin = await closedSkin.evaluate((node) => globalThis.getComputedStyle(node).backgroundImage);
      assert.match(skin, /packaging\/(?:[a-z]+-grain|roll-parchment)\.webp/);
      const tile = picker.locator(`[data-value="${kind}"] .cs-package`);
      assert.equal(
        await tile.evaluate((node) => node.style.getPropertyValue('--pack-paper')),
        await body.locator('.cs-package').evaluate((node) => node.style.getPropertyValue('--pack-paper')),
      );
      assert.equal(
        await tile
          .locator(skinSelector)
          .first()
          .evaluate((node) => globalThis.getComputedStyle(node).backgroundImage),
        skin,
      );
      await screenshot(sender, `studio-${kind}-closed.png`);
      await checkSideDepth(sender, body, kind, screenshot);
      await body.locator('.cs-package__trigger').press('Enter');
      await body.locator('.cs-env__items.is-settled').waitFor();
      assert.equal(await closeWrap.count(), 1);
      assert(await studio.locator('.cs-envelope-tools .is-primary').isHidden());
      assert.equal(await closedSkin.evaluate((node) => globalThis.getComputedStyle(node).backgroundImage), skin);
      const inside = body.locator('.cs-package__contents');
      const card = inside.locator('[data-item="card"]');
      assert(
        await inside.evaluate((node) => {
          const well = node.getBoundingClientRect();
          const sheet = node.querySelector('[data-item="card"]').getBoundingClientRect();
          return (
            sheet.left >= well.left - 1 &&
            sheet.top >= well.top - 1 &&
            sheet.right <= well.right + 1 &&
            sheet.bottom <= well.bottom + 1
          );
        }),
        `${kind} keeps the card inside the compartment`,
      );
      if (kind === 'drawer') {
        const sleeve = await body.locator('.cs-package__sleeve').boundingBox();
        const grip = await body.locator('.cs-package__handle').boundingBox();
        const sheet = await card.boundingBox();
        assert(sleeve.height > sleeve.width && sheet.height > sheet.width, 'The sleeve and card stand upright');
        assert(
          sheet.x >= sleeve.x + sleeve.width && sheet.x + sheet.width <= grip.x,
          'Fully extended drawer exposes the entire card',
        );
        assert(sheet.height >= (await body.boundingBox()).height * 0.62, 'The main card uses the height of the tray');
      }
      const canvas = await studio.locator('.cs-canvas__view').boundingBox();
      const packageBox = await body.boundingBox();
      assert(packageBox.y + packageBox.height / 2 <= canvas.y + canvas.height / 2 + 2);
      if (kind === 'book') {
        const spread = await body.locator('.cs-package--book').evaluate((node) => {
          const cover = node.querySelector('.cs-package__cover').getBoundingClientRect();
          const spine = node.querySelector('.cs-package__spine').getBoundingClientRect();
          const base = node.querySelector('.cs-package__base').getBoundingClientRect();
          return { size: base.right - cover.left, gap: base.left - cover.right, spine: spine.width };
        });
        assert(spread.size >= packageBox.width * 0.9, 'Open book nearly fills the staging width');
        assert(spread.gap <= spread.spine, 'Spine bridges both covers');
        const start = await card.boundingBox();
        const pageWidth = (await inside.boundingBox()).width;
        const x = start.x + start.width / 2;
        const y = start.y + start.height / 2;
        await sender.mouse.move(x, y);
        await sender.mouse.down();
        await sender.mouse.move(x - pageWidth, y, { steps: 10 });
        await sender.mouse.up();
        assert.equal(await studio.getAttribute('data-view'), 'envelope');
        assert((await card.boundingBox()).x < start.x - pageWidth * .8, 'Kéo thiệp sang trang trái của sổ');
        await studio.locator('[data-editor-action="undo"]').click();
        assert.ok(Math.abs((await card.boundingBox()).x - start.x) < 2, 'Hoàn tác trả thiệp về trang phải');
      }
      await screenshot(sender, `studio-${kind}-open.png`);
      if (closePart[kind]) {
        await dragClose(senderContext, sender, body, kind, false);
        await body.locator('.cs-package__trigger').press('Enter');
        await body.locator('.cs-env__items.is-settled').waitFor();
      } else assert.equal(await body.locator('.cs-package__close-edge').count(), 0);
      const parts = body.locator('.cs-package__part');
      const openPose = await parts.evaluateAll((nodes) => nodes.map((node) => node.style.transform));
      await turn.press('Enter');
      assert.equal(await stage.getAttribute('data-side'), 'back');
      assert.deepEqual(
        await parts.evaluateAll((nodes) => nodes.map((node) => node.style.transform)),
        openPose,
        `${kind} retains its open moving parts after the stage turns over`,
      );
      assert(await inside.isHidden(), 'The printed contents are hidden from the back');
      assert(
        !(await card.evaluate((node) => {
          const bounds = node.getBoundingClientRect();
          return globalThis.document
            .elementsFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
            .some((hit) => node.contains(hit));
        })),
        'The back shields the card from hits',
      );
      await screenshot(sender, `studio-${kind}-back.png`);
      await closeWrap.click();
      await stage.locator('.cs-env.is-open').waitFor({ state: 'detached' });
      assert.notDeepEqual(await parts.evaluateAll((nodes) => nodes.map((node) => node.style.transform)), openPose);
      assert.equal(await stage.getAttribute('data-side'), 'back', 'Closing preserves the side the user is inspecting');
      const finishes = studio.getByRole('radiogroup', { name: 'Mẫu phối', exact: true });
      assert.equal(await finishes.getByRole('radio').count(), 3);
      assert.equal(await finishes.getByRole('radio', { name: 'Theo mẫu thiệp' }).getAttribute('aria-checked'), 'true');
      await finishes.getByRole('radio').last().click();
      assert.equal(await stage.getAttribute('data-side'), 'front');
      assert((await finishes.getByRole('radio').last().getAttribute('aria-checked')) === 'true');
      const finish = PACKAGING_PRESETS.filter((preset) => preset.kind === kind).at(-1);
      assert.equal(
        await body.locator('.cs-package').evaluate((node) => node.style.getPropertyValue('--pack-paper')),
        finish.colors[0],
      );
    }
    await picker.locator('[data-value="envelope"]').click();
    await body.locator('.cs-package').waitFor({ state: 'detached' });
    assert.equal(await body.locator('.cs-env__sticker').count(), envelopeStickers);
    assert(await studio.getByRole('radiogroup', { name: 'Kiểu dáng', exact: true }).isVisible());
    await body.locator('.cs-env__seal[tabindex="0"], .cs-env__open-surface[tabindex="0"]').press('Enter');
    await body.locator('.cs-env__items.is-settled').waitFor();
    const flap = body.locator('.cs-env__flap');
    await dragPackage(
      senderContext,
      sender,
      flap.locator('.cs-env__close-edge'),
      flap,
      { axis: 'y', direction: 1, travel: 0.34 },
      0.76,
      true,
      undefined,
      { touch: false, body },
    );
    await stage.locator('.cs-env.is-open').waitFor({ state: 'detached' });

    const effectMenu = studio.locator('.cs-effects .cs-choice-menu');
    const effectButton = effectMenu.locator('.cs-choice-menu__trigger');
    const effectList = effectMenu.getByRole('radiogroup', { name: 'Hiệu ứng mở thiệp' });
    const openingOption = (kind) => effectList.locator(`[data-value="${kind}"]`);
    await rail('effects').click();
    await effectButton.click();
    await openingOption('petals-spiral').click();
    assert.equal(await openingOption('petals-spiral').getAttribute('aria-checked'), 'true');
    await effectButton.click();
    for (const kind of PACKAGING_KINDS) {
      await rail('design').click();
      await picker.locator(`[data-value="${kind}"]`).click();
      await rail('effects').click();
      await effectButton.click();
      const visible = await effectList
        .locator('.cs-choice:not([hidden])')
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.value));
      assert.deepEqual(visible, ['none', 'confetti', 'sparkles', 'hearts'], `${kind} lists only its supported effects`);
      assert.equal(await openingOption('none').getAttribute('aria-checked'), 'true');
      assert(await studio.getByRole('status').filter({ hasText: 'Đã giữ hiệu ứng Hoa xoáy ốc' }).isVisible());
      await openingOption('none').press('End');
      assert(
        await openingOption('hearts').evaluate((node) => node.ownerDocument.activeElement === node),
        'Keyboard skips filtered choices',
      );
      if (kind === 'drawer') await screenshot(sender, 'studio-drawer-opening-filter.png');
      await effectButton.click();
    }
    await rail('design').click();
    await picker.locator('[data-value="envelope"]').click();
    await rail('effects').click();
    await effectButton.click();
    assert.equal(
      await openingOption('petals-spiral').getAttribute('aria-checked'),
      'true',
      'Returning to the envelope restores the saved choice',
    );
    await openingOption('none').click();
    await effectButton.click();
    await rail('design').click();

    await picker.locator('[data-value="book"]').click();
    await rail('components').click();
    assert.equal(await studio.getAttribute('data-tab'), 'envelope-stickers');
    await studio.locator('.cs-sticker-search__input').fill('heart-stamp');
    await studio.locator('.cs-sticker-tile[data-sticker="heart-stamp"]').click();
    const decal = body.locator('.cs-package__cover .cs-package__decals > .cs-env__sticker');
    await decal.waitFor();
    assert.equal(await body.locator('.cs-env__sticker').count(), 1, 'User-added sticker is on the book cover');
    const decalId = await decal.getAttribute('data-element-id');
    await rail('design').click();
    await picker.locator('[data-value="drawer"]').click();
    await rail('components').click();
    await body.locator('.cs-package__trigger').press('Enter');
    await body.locator('.cs-env__items.is-settled').waitFor();
    const sticker = body.locator(`.cs-env__sticker[data-element-id="${decalId}"][role="button"]`);
    const sleeve = body.locator('.cs-package__sleeve .cs-package__decals');
    const tray = body.locator('.cs-env__stickers--inside');
    const transfer = async (destination) => {
      const from = await sticker.boundingBox();
      const to = await destination.boundingBox();
      await sender.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await sender.mouse.down();
      await sender.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 9 });
      await sender.mouse.up();
      await destination.locator('.cs-env__sticker.is-selected').waitFor();
      assert.equal(await sticker.count(), 1);
      assert.equal(await body.locator('.cs-env__items.is-settled').count(), 1);
    };
    assert.equal(await tray.locator('.cs-env__sticker').count(), 0);
    await transfer(tray);
    await closeWrap.click();
    await body.locator('.cs-package__trigger').waitFor();
    assert.equal(await sticker.count(), 0, 'The closed drawer protects the inside sticker');
    await body.locator('.cs-package__trigger').press('Enter');
    await body.locator('.cs-env__items.is-settled').waitFor();
    await transfer(sleeve);
    await studio.locator('[data-editor-action="undo"]').click();
    await tray.locator('.cs-env__sticker').waitFor();
    await studio.locator('[data-editor-action="redo"]').click();
    await sleeve.locator('.cs-env__sticker').waitFor();
    await closeWrap.click();
    await body.locator('.cs-package__trigger').waitFor();
    await rail('design').click();
    await picker.locator('[data-value="envelope"]').click();
    assert.equal(await body.locator('.cs-env__sticker').count(), envelopeStickers + 1);
    assert.equal(await body.locator(`.cs-env__sticker[data-element-id="${decalId}"]`).count(), 1);
    await picker.locator('[data-value="gatefold"]').click();
    await studio
      .getByRole('radiogroup', { name: 'Mẫu phối', exact: true })
      .locator('[data-value="gatefold-dusk"]')
      .click();
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    await sender.reload();
    await body.locator('.cs-package--gatefold').waitFor();
    const id = new URL(sender.url()).pathname.split('/').at(-1);
    const saved = (await (await sender.request.get(`${base}/api/designs/designs/${id}`)).json()).design;
    assert.equal(saved.document.cardStudio.envelope.packaging, 'gatefold-dusk');
    assert.equal(saved.document.cardStudio.envelope.shape, 'classic');
    await sender.emulateMedia({ reducedMotion: 'no-preference' });
    await body.locator('.cs-package__trigger').press('Enter');
    await body.locator('.cs-env__items.is-settled').waitFor();
    const insert = body.locator('.cs-package__contents [data-item="card"]');
    await checkCardHandoff(sender, insert, '.cs-editor__surround', () => insert.press('Enter'));
    const editor = studio.locator('.cs-editor');
    const paper = editor.locator('.cs-editor__surround');
    await paper.click({ position: { x: 15, y: 15 } });
    assert(await editor.isVisible(), 'A tap on the paper keeps the editor visible');
    const frame = await editor.boundingBox();
    const blank = { x: frame.x + 16, y: frame.y + 20 };
    await sender.mouse.move(blank.x, blank.y);
    await sender.mouse.down();
    await sender.mouse.move(blank.x + 40, blank.y + 30, { steps: 4 });
    await sender.mouse.up();
    assert(await editor.isVisible(), 'Dragging a selection from the background does not collapse the card');
    await checkCardHandoff(
      sender,
      paper,
      '.cs-insert--card .cs-item__card',
      () => sender.mouse.click(blank.x, blank.y),
      false,
    );
    await body.locator('.cs-package__contents.is-settled [data-item="card"]').waitFor();
    await studio.locator('[data-editor-action="preview"]').click();
    const preview = sender.locator('dialog.cs-preview:visible');
    await preview.locator('.cs-package__trigger').press('Enter');
    const previewInsert = preview.locator('.cs-package__contents.is-settled [data-item="card"]');
    await checkCardHandoff(sender, previewInsert, '.cs-viewer__card', () => previewInsert.click());
    await preview.locator('.cs-viewer__card').waitFor();
    await preview.getByRole('button', { name: 'Quay lại gói quà', exact: true }).click();
    await preview.locator('.cs-viewer__card').waitFor({ state: 'hidden' });
    await preview.getByRole('button', { name: 'Gói lại', exact: true }).click();
    await preview.locator('.cs-package__trigger').waitFor();
    await preview.locator('[data-editor-action="preview-reset"]').click();
    await preview.locator('.cs-package__trigger').waitFor();
    await preview.locator('.cs-viewer__card').waitFor({ state: 'hidden' });
    await preview.locator('[data-editor-action="preview-close"]').click();

    await rail('effects').click();
    await effectButton.click();
    await openingOption(openingByKind.gatefold).click();
    await sender.locator('.cs-particle-burst[data-effect="confetti"]').waitFor();
    await effectButton.click();

    await rail('card').click();
    await studio.locator('[data-send-details]').waitFor();
    for (const [name, value] of Object.entries({
      recipientName: 'Mai',
      senderName: 'An',
      message: 'Cảm ơn vì có bạn.',
    })) {
      await studio.locator(`[data-card-binding="${name}"]:visible`).fill(value);
    }
    await studio.locator('[data-editor-action="publish"]').click();
    await confirmGiftAccess(sender, { send: 'disabled' });
    await sender.waitForURL(/\/success\//);
    const gatefoldLink = await sender.locator('#share-link').inputValue();
    assert.equal(new URL(gatefoldLink).origin, base);

    async function publish(kind, effect = openingByKind[kind]) {
      const post = async (route, data, status = 200) => {
        const response = await sender.request.post(base + route, { headers: { origin: base }, data });
        assert.equal(response.status(), status, await response.text());
        return response.json();
      };
      const { design } = await post(
        '/api/designs/designs',
        {
          source: { kind: 'blank' },
          presetId: 'envelope-basic',
          editor: 'card',
          cardTemplate: 'cherry-post',
          title: 'Packaging QA ' + kind,
          mutationId: randomUUID(),
        },
        201,
      );
      const document = design.document;
      const preset = PACKAGING_PRESETS.find((preset) => preset.kind === kind);
      if (preset) document.cardStudio.envelope.packaging = preset.id;
      for (const [name, value] of Object.entries({
        recipientName: 'Mai',
        senderName: 'An',
        message: 'Cảm ơn vì có bạn.',
      }))
        document.bindings[name].value = value;
      if (effect) {
        document.cardStudio.openEffect = { kind: effect, intensity: 2, sound: false };
        document.cardStudio.backgroundEffect = { kinds: [], intensity: 1 };
      }
      if (kind === 'drawer') {
        document.cardStudio.items.paper = { kind: 'paper', card: { ...document.cardStudio.card, elements: [] } };
      }
      if (kind === 'book') {
        const card = { ...document.cardStudio.card, elements: [] };
        document.cardStudio.pages = [
          { id: 'main', title: 'Trang đầu' },
          { id: 'next', title: 'Một kỷ niệm', card, transition: 'flip' },
        ];
      }
      await post(`/api/designs/designs/${design.id}/save`, {
        document,
        title: design.title,
        expectedRevision: design.revision,
        mutationId: randomUUID(),
      });
      const { design: saved } = await (await sender.request.get(`${base}/api/designs/designs/${design.id}`)).json();
      const preflight = await post(`/api/designs/designs/${design.id}/preflight`, { expectedRevision: saved.revision });
      assert(preflight.canPublish);
      const { gift } = await post(
        '/api/gifts/gifts/from-design',
        {
          designId: design.id,
          expectedRevision: saved.revision,
          expectedDocumentHash: preflight.documentHash,
          idempotencyKey: randomUUID(),
          access: { open: 'link', send: 'link', read: 'link' },
        },
        201,
      );
      return `${base}/g/${gift.slug}`;
    }

    const recipient = await recipientContext.newPage();
    recipient.on('pageerror', (error) => errors.push(error.message));
    if (browserType === chromium) {
      await recipient.goto(await publish('envelope'));
      const body = recipient.locator('.cs-env');
      const opener = body.locator('.cs-env__seal[tabindex="0"], .cs-env__open-surface[tabindex="0"]');
      await opener.tap();
      await body.locator('.cs-env__items.is-settled').waitFor();
      const flap = body.locator('.cs-env__flap');
      await dragPackage(
        recipientContext,
        recipient,
        flap.locator('.cs-env__close-edge'),
        flap,
        { axis: 'y', direction: 1, travel: 0.34 },
        0.82,
        true,
        undefined,
        { body, clearance: 9 },
      );
      await opener.tap();
      await body.locator('.cs-env__items.is-settled').waitFor();
    }
    const coverHashes = new Set();
    for (const kind of PACKAGING_KINDS) {
      const link = kind === 'gatefold' ? gatefoldLink : await publish(kind);
      assert.equal(new URL(link).origin, base);
      const slug = new URL(link).pathname.split('/').at(-1);
      const previewImage = await sender.request.get(`${base}/api/gifts/gifts/${slug}/share-preview.jpg`);
      assert.equal(previewImage.status(), 200);
      assert.match(previewImage.headers()['content-type'], /^image\/jpeg/);
      coverHashes.add(
        createHash('sha256')
          .update(await previewImage.body())
          .digest('hex'),
      );
      await recipient.goto(link, { waitUntil: 'domcontentloaded' });
      const wrapper = recipient.locator(`.cs-env[data-packaging="${kind}"]`);
      const trigger = wrapper.locator('.cs-package__trigger');
      await trigger.waitFor();
      const target = await trigger.boundingBox();
      assert(target.width >= 44 && target.height >= 44);
      await screenshot(recipient, `${device}-${kind}-closed.png`);
      if (browserType === chromium) {
        const part = wrapper.locator('.cs-package__' + leadPart[kind]);
        const opening = PACKAGING_OPENINGS[kind];
        if (kind === 'drawer') {
          const grip = wrapper.locator('.cs-package__handle');
          const sleeve = wrapper.locator('.cs-package__sleeve');
          const sleeveStart = await sleeve.boundingBox();
          await dragPackage(
            recipientContext,
            recipient,
            trigger,
            part,
            opening,
            0.22,
            false,
            async () => {
              const pull = (node) => node.style.transform;
              assert.equal(
                await grip.evaluate(pull),
                await part.evaluate(pull),
                'Fabric grip and tray travel together',
              );
              assert.deepEqual(await sleeve.boundingBox(), sleeveStart, 'The outer sleeve stays still');
              assert.equal(
                await recipient.locator('.cs-particle-burst').count(),
                0,
                'There are no particles during a partial pull',
              );
            },
            { grip },
          );
          await dragPackage(recipientContext, recipient, trigger, part, opening, 0.72, true, undefined, { grip });
        }
        if (kind === 'box') {
          const loop = wrapper.locator('.cs-package__loop-right');
          const lid = () => part.evaluate((node) => node.style.transform);
          const closed = await lid();
          await dragPackage(recipientContext, recipient, trigger, loop, opening, 0.3, false, async () => {
            assert.equal(await lid(), closed, 'The lid stays seated while the knot loosens');
            const ribbon = wrapper.locator('.cs-package__ribbon-loose');
            assert.equal(
              await wrapper.locator('.cs-package__bow').evaluate((node) => node.style.opacity),
              '0',
              'The loose ribbon replaces the tied pieces',
            );
            assert(
              await ribbon.evaluate((node) => node.style.opacity === '1' && node.style.clipPath.startsWith('polygon(')),
              'The free ribbon is one continuous band',
            );
            await screenshot(recipient, `${device}-box-untie.png`);
          });
          await dragPackage(recipientContext, recipient, trigger, part, opening, 0.79, true, async () => {
            for (const name of ['bow', 'ribbon-v', 'ribbon-loose']) {
              assert.equal(
                await wrapper.locator(`.cs-package__${name}`).evaluate((node) => node.style.opacity),
                '0',
                'Ribbon clears the lid before it lifts',
              );
            }
          });
        }
        if (kind === 'parcel') {
          const strip = wrapper.locator('.cs-package__strip');
          const flap = wrapper.locator('.cs-package__flap');
          const contents = wrapper.locator('.cs-package__contents');
          const aperture = () => contents.evaluate((node) => node.style.clipPath);
          const sealed = await aperture();
          assert.match(sealed, /^inset\(100%/);
          const closed = await flap.evaluate((node) => node.style.transform);
          const before = await strip.evaluate((node) => node.style.clipPath);
          let torn;
          await dragPackage(
            recipientContext,
            recipient,
            trigger,
            part,
            opening,
            0.28,
            false,
            async () => {
              torn = await strip.evaluate((node) => node.style.clipPath);
              assert.notEqual(torn, before, 'Only the attached part of the strip remains');
              assert.equal(await flap.evaluate((node) => node.style.transform), closed, 'Tearing leaves the flap shut');
              assert.equal(await aperture(), sealed, 'The card remains fully covered during the tear');
              await screenshot(recipient, `${device}-parcel-tear.png`);
            },
            { retain: true, grip: part },
          );
          assert.equal(
            await strip.evaluate((node) => node.style.clipPath),
            torn,
            'The partial tear remains after release',
          );
          await dragPackage(
            recipientContext,
            recipient,
            trigger,
            part,
            opening,
            0.52,
            true,
            async () => {
              assert.equal(
                await flap.evaluate((node) => node.style.transform),
                closed,
                'The strip can nearly detach with the flap still shut',
              );
              assert.equal(await aperture(), sealed, 'There is no print-through at the end of the tear');
            },
            { grip: part },
          );
          await wrapper.locator('.cs-env__items.is-settled').waitFor();
          assert.equal(await strip.evaluate((node) => node.style.opacity), '0');
          assert.equal(await aperture(), 'none', 'The flap has uncovered the card');
        }
        if (kind === 'scroll') {
          const scrollGeometry = () =>
            wrapper.evaluate((node) => {
              const roll = node.querySelector('.cs-package__roll').getBoundingClientRect();
              const guide = node.querySelector('.cs-package__prompt').getBoundingClientRect();
              const paper = node.querySelector('.cs-package__base').getBoundingClientRect();
              return { gap: guide.top - roll.bottom, edge: paper.bottom, top: roll.top, bottom: roll.bottom };
            });
          const start = await scrollGeometry();
          await dragPackage(recipientContext, recipient, trigger, part, opening, 0.72, true, async () => {
            const current = await scrollGeometry();
            assert(Math.abs(current.gap - start.gap) < 2, 'Guide follows the lower edge of the roll');
            assert(
              current.edge >= current.top && current.edge <= current.bottom,
              'The parchment reaches the roll throughout the drag',
            );
            await screenshot(recipient, `${device}-scroll-drag.png`);
          });
        } else if (!['box', 'parcel', 'drawer'].includes(kind))
          await dragPackage(recipientContext, recipient, trigger, part, opening, 0.72, true);
      } else await trigger.tap();
      await wrapper.locator('.cs-env__items.is-settled').waitFor();
      const opening = openingByKind[kind];
      const burst = recipient.locator(`.cs-particle-burst[data-effect="${opening}"]`);
      await burst.waitFor();
      if (kind === 'drawer') {
        const card = await wrapper.locator('.cs-package__contents [data-item="card"]').boundingBox();
        const paper = await wrapper.locator('.cs-package__contents [data-item="paper"]').boundingBox();
        assert(
          card.height > paper.height && card.y + card.height <= paper.y,
          'Accessories have a separate row under the larger card',
        );
        const origin = await burst
          .locator('svg')
          .first()
          .evaluate((node) => {
            const [{ transform }] = node.getAnimations()[0].effect.getKeyframes();
            const [, x] = /^translate\(([-\d.]+)px/.exec(transform);
            return Number(x) + node.parentElement.getBoundingClientRect().left;
          });
        assert(origin > card.x && origin < card.x + card.width, 'The opening effect originates at the drawer');
        await screenshot(recipient, `${device}-drawer-effect.png`);
      }
      if (browserType === chromium && closePart[kind]) {
        await dragClose(recipientContext, recipient, wrapper, kind, true);
        if (kind === 'drawer')
          assert.equal(
            await recipient.locator('.cs-particle-burst').count(),
            0,
            'Closing the drawer clears the effect',
          );
        await trigger.tap();
        await wrapper.locator('.cs-env__items.is-settled').waitFor();
      }
      const viewer = recipient.locator('.cs-viewer:visible');
      await recipient.evaluate(() => {
        const inputs = [];
        globalThis.__packageInputs = inputs;
        for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) {
          globalThis.document.addEventListener(
            type,
            (event) => {
              inputs.push([
                type,
                event.target.closest('[data-item]')?.dataset.item,
                event.target.getAttribute('class'),
              ]);
            },
            { capture: true, once: true },
          );
        }
      });
      await wrapper.locator('.cs-package__contents [data-item="card"]').tap();
      await viewer
        .locator('.cs-viewer__card')
        .getByText('Cảm ơn vì có bạn.', { exact: true })
        .waitFor()
        .catch(async (error) => {
          await screenshot(recipient, `${device}-${kind}-read-failure.png`);
          const state = await recipient.locator('.cs-experience').evaluate((node) => ({
            side: node.querySelector('.cs-env-stage')?.dataset.side,
            viewerHidden: node.querySelector('.cs-viewer')?.hidden,
            itemsInert: node.querySelector('.cs-package__contents')?.inert,
            viewerText: node.querySelector('.cs-viewer__card')?.textContent,
            inputs: globalThis.__packageInputs,
          }));
          throw new Error(`Package ${kind} did not enter the reader: ${JSON.stringify({ ...state, errors })}`, {
            cause: error,
          });
        });
      assert.equal(
        await recipient.evaluate(() => globalThis.document.documentElement.scrollWidth),
        devices[device].viewport.width,
      );
      if (kind === 'book') {
        const forward = viewer.locator('.cs-page-nav button').last();
        await forward.tap();
        assert.equal(await viewer.locator('.cs-page-nav__label').textContent(), 'Một kỷ niệm');
      }
    }
    if (browserType === chromium) {
      for (const effect of ['confetti', 'hearts', 'paper-popup']) {
        await recipient.goto(await publish('drawer', effect));
        await recipient.locator('.cs-package__trigger').tap();
        await recipient.locator('.cs-env__items.is-settled').waitFor();
        if (effect === 'paper-popup') assert.equal(await recipient.locator('.cs-particle-burst').count(), 0);
        else await recipient.locator(`.cs-particle-burst[data-effect="${effect}"]`).waitFor();
      }
      await recipient.emulateMedia({ reducedMotion: 'reduce' });
      await recipient.goto(await publish('drawer'));
      await recipient.locator('.cs-package__trigger').tap();
      await recipient.locator('.cs-env__items.is-settled').waitFor();
      assert.equal(
        await recipient.locator('.cs-particle-burst').count(),
        0,
        'Reduced motion leaves the drawer usable without a burst',
      );
    }
    assert.equal(coverHashes.size, PACKAGING_KINDS.length);
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${browserType.name()} ${device}: side-pull drawer, large upright card, tray effects, six packages, edge closing, reading and share covers.`,
    );
  } finally {
    await browser.close();
  }
}
