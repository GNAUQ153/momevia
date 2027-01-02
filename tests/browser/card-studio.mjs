import assert from 'node:assert/strict';
import vi from '../../web/assets/locales/vi.json' with { type: 'json' };
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { cardTemplate } from '../../web/js/shared/card-studio/index.js';
import { encodeWav } from '../../web/js/shared/canvas/resources/audio-pcm.js';
import { confirmGiftAccess } from './gifts/gift-access.mjs';
import { checkGiftPasswordBrowser } from './gifts/gift-password.mjs';
import { checkEditingSafety, checkMobileSelection } from './card-studio/editing-safety.mjs';
import { checkCanvasInteractions } from './card-studio/canvas-interactions.mjs';
import { checkRecipientSwitch } from './gifts/recipient-switch.mjs';
import { checkEnvelopePaper } from './card-studio/envelope-paper.mjs';
import { checkPageTurn } from './card-studio/card-page-turn.mjs';
import { checkRecipientOpening } from './card-studio/recipient-opening.mjs';
import { checkMobileTools } from './card-studio/studio-mobile-tools.mjs';
import { checkInkDrawing } from './card-studio/card-ink.mjs';
import { checkGuestCard } from './card-studio/guest-card.mjs';
import { checkPlanAppearance } from './workspace/card-plan-appearance.mjs';
import { selectHeaderLocale } from './shared/site-locale.mjs';
import { assertTextContrast } from './shared/text-contrast.mjs';
import {
  assertInsertScale,
  checkEnvelopeRiseSpin,
  checkPocketPopup,
  checkStampEdge,
  checkViewerBackground,
  clickExposed,
  exposedPoint,
  openAndCheckPocket,
} from './card-studio/card-studio-preview.mjs';

export { clickExposed };

// A short VP8 clip made from the same encoder used by the image fixtures.
async function localVideoFixture() {
  const webp = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#779aa8' } })
    .webp()
    .toBuffer();
  const chunk = webp.indexOf('VP8 ');
  assert(chunk >= 12);
  const frame = webp.subarray(chunk + 8, chunk + 8 + webp.readUInt32LE(chunk + 4));
  const tag = (id, ...parts) => {
    const data = Buffer.concat(parts.map((part) => (Buffer.isBuffer(part) ? part : Buffer.from(part))));
    const size =
      data.length < 127
        ? Buffer.from([data.length | 0x80])
        : Buffer.from([0x40 | (data.length >> 8), data.length & 255]);
    return Buffer.concat([Buffer.from(id, 'hex'), size, data]);
  };
  const duration = Buffer.alloc(8);
  duration.writeDoubleBE(1000);
  const header = tag(
    '1a45dfa3',
    tag('4286', [1]),
    tag('42f7', [1]),
    tag('42f2', [4]),
    tag('42f3', [8]),
    tag('4282', 'webm'),
    tag('4287', [4]),
    tag('4285', [2]),
  );
  const info = tag(
    '1549a966',
    tag('2ad7b1', [15, 66, 64]),
    tag('4489', duration),
    tag('4d80', 'Fixture'),
    tag('5741', 'Fixture'),
  );
  const tracks = tag(
    '1654ae6b',
    tag(
      'ae',
      tag('d7', [1]),
      tag('73c5', [1]),
      tag('83', [1]),
      tag('86', 'V_VP8'),
      tag('e0', tag('b0', [32]), tag('ba', [32])),
    ),
  );
  const cluster = tag(
    '1f43b675',
    tag('e7', [0]),
    tag('a3', [0x81, 0, 0, 0x80], frame),
    tag('a3', [0x81, 1, 244, 0x80], frame),
  );
  return Buffer.concat([header, tag('18538067', info, tracks, cluster)]);
}

// Card Studio (Envelope Studio bản nâng cấp), đầu cuối: tạo → chỉnh phong thư/thiệp/sticker → hoàn tác → lưu →
// xem trước bằng cùng bộ render → xuất bản lấy link + QR → người nhận mở phong thư và xem thiệp chính.
// Thông tin gửi thiệp (người nhận, người gửi, lời nhắn) luôn mở sẵn ở đầu bảng Nội dung, không còn là mục gập.
async function sendDetails(scope) {
  const details = scope.locator('[data-send-details]');
  await details.waitFor();
  assert.equal(await details.locator('h3').first().textContent(), 'Thông tin gửi thiệp');
  return details;
}

// Cùng bản nháp đã chọn tự điền: đường dẫn mới vẫn hỏi tên khi không có quyền hồi đáp.
async function checkSelfEntry(context, recipient, designUrl) {
  const sender = await context.newPage();
  try {
    await sender.goto(designUrl);
    await sender.locator('.cs-rail__item[data-tab="card"]').click();
    const panel = sender.locator('.cs-panel');
    await sendDetails(panel);
    assert(await panel.getByRole('radio', { name: 'Người nhận tự điền', exact: true }).isChecked());
    await sender.locator('.cs-studio [data-editor-action="publish"]').click();
    await confirmGiftAccess(sender, { send: 'disabled' });
    await sender.waitForURL(/\/success\//);
    await recipient.goto(await sender.locator('#share-link').inputValue());
    const gate = recipient.locator('[data-recipient-gate]');
    await gate.getByLabel('Tên bạn muốn ghi trên thiệp').fill('Quỳnh Anh');
    await gate.getByRole('button', { name: 'Mở thiệp', exact: true }).click();
    const player = recipient.locator('.cs-player');
    await player.locator('.cs-env__seal').click();
    await clickExposed(player.locator('.cs-env__items.is-risen [data-item="card"]'), recipient);
    const viewer = player.locator('.cs-viewer:not([hidden])');
    await viewer.getByText('Quỳnh Anh', { exact: true }).waitFor();
    assert.equal(await viewer.locator('[data-response-page]').count(), 0);
    await sender.reload();
    await sender
      .locator('.recipient-result strong')
      .filter({ hasText: /^Quỳnh Anh$/ })
      .waitFor();
  } finally {
    await sender.close();
  }
}

export async function runCardStudioBrowser(
  base,
  { email = 'env-qa@example.test', password = 'EnvFixturePass123' } = {},
) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  const shot = async (page, name) => {
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, name) });
  };
  try {
    await checkEditingSafety(browser, base);
    await checkCanvasInteractions(browser, base);
    await checkMobileSelection(browser, base);
    await checkEnvelopePaper(browser, base);
    await checkPageTurn(browser, base);
    await checkRecipientOpening(browser, base);
    await checkInkDrawing(browser, base);
    const guestContext = await browser.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
    try {
      await checkGuestCard(await guestContext.newPage(), base);
    } finally {
      await guestContext.close();
    }
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      globalThis.cardQaViolations = [];
      globalThis.document.addEventListener('securitypolicyviolation', (event) =>
        globalThis.cardQaViolations.push(event.violatedDirective),
      );
      // Ghi 40 lần focus gần nhất để khi test gõ chữ trên thiệp hỏng (ô sửa chữ không có focus) biết focus đã đi đâu.
      const trail = (globalThis.cardQaFocus = []);
      const label = (node) =>
        !node?.tagName
          ? String(node)
          : node.tagName.toLowerCase() +
            (typeof node.className === 'string' && node.className
              ? '.' + node.className.trim().split(/\s+/).slice(0, 3).join('.')
              : '');
      for (const type of ['focusin', 'focusout']) {
        globalThis.addEventListener(
          type,
          (event) => {
            trail.push(
              `${Math.round(globalThis.performance.now())} ${type} ${label(event.target)} -> ${label(event.relatedTarget)}`,
            );
            if (trail.length > 40) trail.shift();
          },
          true,
        );
      }
    });
    // Khám phá chỉ còn bộ thiết kế của Card Studio; link mẫu/tạo từ mẫu cũ quay về Khám phá/Studio.
    await page.goto(base + '/template/polaroid');
    await page.waitForURL('**/explore');
    const sets = page.locator('.design-sets-results .design-set');
    const waitForCatalog = () =>
      sets.locator('.design-set__use[data-design-set-name]').first().waitFor({ state: 'attached' });
    await waitForCatalog();
    assert.equal(await page.locator('.template-card').count(), 0, 'Không còn thẻ mẫu Canvas');
    const setIds = (cards) =>
      cards
        .locator('.design-set__use')
        .evaluateAll((links) => links.map((link) => new URL(link.href).searchParams.get('selectedSet')));
    const templateIds = await setIds(sets);
    assert(templateIds.length >= 3);
    // Bộ lọc bên trái (bám dưới header khi cuộn) theo dịp/phong cách, không theo loại thiệp:
    // The Y2K filter preserves only matching templates and tracks the filter in the URL.
    const visibleSets = page.locator('.design-sets-results .design-set:not([hidden])');
    const firstPageCount = await visibleSets.count();
    const y2kIds = await setIds(sets.and(page.locator('[data-themes~="y2k"]')));
    assert(y2kIds.includes('y2k-starlight') && y2kIds.length < templateIds.length);
    assert.equal(
      await page.locator('.design-sets-filters').evaluate((node) => globalThis.getComputedStyle(node).position),
      'sticky',
    );
    assert.equal(await page.locator('.design-sets-filters input[name="mode"]').count(), 0, 'Không lọc theo loại thiệp');
    await page.locator('.design-filter', { hasText: 'Y2K' }).click();
    await page.waitForURL((url) => url.searchParams.get('style') === 'y2k');
    assert.deepEqual(await setIds(visibleSets), y2kIds.slice(0, 9));
    assert.equal(new URL(page.url()).searchParams.get('style'), 'y2k');
    const invitationFilter = page.locator('.design-filter:has([value="invitation"])');
    const y2kInvitations = sets.and(page.locator('[data-mode="invitation"][data-themes~="y2k"]'));
    assert.equal(
      Number(await invitationFilter.locator('.design-filter__count').innerText()),
      await y2kInvitations.count(),
    );
    const sample = visibleSets.first();
    const previewButton = sample.locator('[data-set-preview]');
    const filteredUrl = page.url();
    await previewButton.click();
    const samplePreview = page.getByRole('dialog', { name: await sample.locator('h3').textContent(), exact: true });
    await samplePreview.locator('.cs-env').waitFor();
    await page.keyboard.press('Escape');
    await samplePreview.waitFor({ state: 'detached' });
    assert.equal(page.url(), filteredUrl);
    assert(await previewButton.evaluate((button) => button === button.ownerDocument.activeElement));
    await invitationFilter.click();
    const topicOptions = page.locator('.design-filter--topic');
    assert(
      await topicOptions.evaluateAll((options) =>
        options.every(
          (option) =>
            option.hidden ===
            (!option.querySelector('input').checked &&
              Number(option.querySelector('.design-filter__count').textContent) === 0),
        ),
      ),
    );
    await page.locator('[data-design-filters-reset]').click();
    await page.waitForFunction(
      (n) => globalThis.document.querySelectorAll('.design-sets-results .design-set:not([hidden])').length === n,
      firstPageCount,
    );
    assert.equal(new URL(page.url()).search, '');
    await page.locator('.design-set__art .cs-env.is-open').first().waitFor({ state: 'attached' });
    // Chế độ thiệp được chọn cùng bộ thiết kế trên trang Khám phá.
    const openedDesign = async () => {
      await page.waitForURL((url) => /^\/design\/[0-9a-f-]{36}$/.test(url.pathname));
      await page.locator('.cs-studio[data-view]').waitFor();
      const id = new URL(page.url()).pathname.split('/').at(-1);
      return (await (await page.request.get(`${base}/api/designs/designs/${id}`)).json()).design.document.cardStudio;
    };
    const waitForTemplate = async (id, mode) => {
      const design = await openedDesign();
      assert.equal(design.templateId, id);
      if (mode) assert.equal(design.mode, mode);
      const studio = page.locator('.cs-studio[data-tab="envelope"][data-view="envelope"]');
      await studio.locator('.cs-env').first().waitFor();
      // Thiệp mời chưa chọn cách soạn: Studio hỏi ngay khi mở; chọn các phần có sẵn để chạy tiếp.
      if (design.mode === 'invitation' && !design.details?.layout) {
        const start = page.locator('dialog.cs-start[open]');
        await start
          .getByRole('heading', { name: 'Phần thông tin bên dưới thiệp, bạn muốn soạn theo cách nào?' })
          .waitFor();
        await start.locator('.cs-mode-choice[data-mode="sections"]').click();
        await start.waitFor({ state: 'detached' });
      }
      if (id === null) {
        assert.equal(design.envelope.color, '#ffffff');
        assert.equal(await studio.locator('.cs-env__sticker').count(), 0);
        assert.equal(await studio.locator('.cs-env__seal').isHidden(), true);
        assert.deepEqual(design.card.elements, []);
      }
      assert.equal(await page.locator('.cs-rail__item[data-tab="templates"]').count(), 0);
      assert.equal(await page.locator('.cs-mode, .cs-template').count(), 0);
    };
    // Tạo thiết kế luôn hỏi loại thiệp (chúc/mời) trước; loại đã chọn được khoá cho bản nháp.
    async function checkDesignOpening() {
      await page.locator('[data-editor-action="preview"]').click();
      const preview = page.locator('dialog.cs-preview');
      for (const device of ['desktop', 'phone']) {
        await preview.locator(`.cs-preview__device[data-device="${device}"]`).click();
        await openAndCheckPocket(preview);
      }
      await preview.locator('[data-editor-action="preview-close"]').click();
    }
    // "Dùng bộ này" mở popup chọn loại thiệp (kèm tên bộ) thay vì chuyển trang.
    const chooseMode = async (mode, setName) => {
      const popup = page.locator('dialog.create-dialog[open]');
      await popup.waitFor();
      if (setName) await popup.getByText(setName, { exact: false }).waitFor();
      await popup.locator(`.create-choice--${mode}`).click();
    };
    // Keep the draft round-trip on built-in fixture templates, not mutable catalog entries.
    const fixtureIds = ['cherry-post', 'y2k-starlight', 'editorial-noir', 'ivory-romance', 'christmas-classic'];
    for (const id of fixtureIds) {
      const use = sets.locator(`a[href*="selectedSet=${id}"]`);
      await use.waitFor({ state: 'attached' });
      const position = (await setIds(sets)).indexOf(id);
      assert(position >= 0, id);
      if (position >= 9) await page.locator(`.pagination__number[data-page="${Math.floor(position / 9) + 1}"]`).click();
      const coverPhoto = page.locator(`[data-design-set-art="${id}"] .cs-photo__window img`);
      assert(
        await coverPhoto.evaluate(async (image) => {
          await image.decode();
          return image.naturalWidth > 0;
        }),
      );
      await use.click();
      const mode = cardTemplate(id).mode;
      await chooseMode(mode, id === 'cherry-post' ? 'Cherry Post' : undefined);
      if (id === fixtureIds[0]) {
        await page.locator('[data-editor-action="save-draft"]').click();
        await page.locator('[data-guest-choice="login"]').click();
        await page.waitForURL('**/login');
        const form = page.locator('#email-login-form');
        await form.locator('[name="email"]').fill(email);
        await form.locator('[name="password"]').fill(password);
        await form.locator('[type="submit"]').click();
      }
      await waitForTemplate(id, mode);
      await checkDesignOpening();
      const draftPath = new URL(page.url()).pathname;
      await page.reload();
      await waitForTemplate(id);
      await page.goto(base + '/studio');
      await page.locator(`[data-studio-draft-link][href="${draftPath}"]`).click();
      await waitForTemplate(id);
      await page.goto(base + '/explore');
      await waitForCatalog();
    }
    for (const mode of ['invitation', 'greeting']) {
      await page.goto(base);
      // Nút cuối trang mở thiệp trắng; nút ở hero Tết gắn sẵn bộ Tết (kiểm ở admin-studio.mjs và test đơn vị trang chủ).
      await page.locator('.landing-closing [data-home-create]').click();
      // Người gửi vào thẳng Studio thiệp cá nhân; bản dành cho Admin kiểm ở admin-studio.mjs.
      await chooseMode(mode);
      await waitForTemplate(null, mode);
      // Cả thiệp chúc và thiệp mời đều cho phép soạn vật phẩm bên trong.
      assert.deepEqual(
        await page.locator('.cs-studio .cs-rail__item').evaluateAll((nodes) => nodes.map((node) => node.dataset.tab)),
        ['card', 'design', 'components', 'enclosures', 'effects', 'music', 'utilities', 'layers'],
      );
      await page.locator('.cs-rail__item[data-tab="enclosures"]').click();
      const enclosure = page.locator('.cs-subnav__button[data-sub-tab="card-item"]');
      assert.equal(await enclosure.count(), 1, `Đồ kèm trong Studio: ${mode}`);
      await enclosure.click();
      await page.locator('.cs-studio .cs-env__items.is-risen').waitFor();
      await page.locator('.cs-rail__item[data-tab="design"]').click();
      const unsealed = page.locator('.cs-studio .cs-env__open-surface');
      await unsealed.press('Enter');
      await page.locator('.cs-studio .cs-env__items.is-risen').waitFor();
      await page.locator('.cs-studio').getByRole('button', { name: 'Đóng lại', exact: true }).click();
      await page.locator('.cs-studio .cs-env:is(.is-opening, .is-open, .is-folding)').waitFor({ state: 'detached' });
      await checkDesignOpening();
      if (mode === 'invitation') {
        const editor = page.locator('.cs-studio');
        // Thiệp mời: Chi tiết sự kiện là mục con của Nội dung; Phản hồi thuộc Tiện ích.
        assert.equal(await editor.locator('.cs-rail__item[data-tab="details"]').count(), 0);
        // Khung thiết kế có tab Phong thư, Thiệp chính (nội dung chi tiết nằm ngay dưới thiệp chính)
        // và Lời hồi đáp, vì thiệp mời mới đã bật sẵn xác nhận tham dự.
        assert.deepEqual(
          await editor
            .locator('.cs-stage-tab:not([hidden])')
            .evaluateAll((nodes) => nodes.map((node) => node.dataset.stage)),
          ['envelope', 'card', 'reply'],
        );
        // Bìa (chữ trên phong thư đang đóng) thuộc nhóm Phong thư.
        await editor.locator('[data-sub-tab="cover"]').click();
        // Bìa chỉ có dòng mở đầu (chưa có tên, ngày sự kiện): không được hiện chữ "null" ở chỗ trống.
        const kicker = editor.locator('.cs-panel').getByLabel('Dòng mở đầu', { exact: true });
        await kicker.fill('Thân mời');
        await editor.locator('.cs-canvas .cs-cover__kicker').getByText('Thân mời').waitFor();
        assert(
          !/null/.test(await editor.locator('.cs-canvas .cs-cover').first().textContent()),
          'Bìa thiệp mời không hiện chữ null',
        );
        await kicker.fill('');
        await editor.locator('.cs-panel').getByLabel('Tiêu đề', { exact: true }).fill('Daisy & Ben');
        await editor.locator('.cs-canvas .cs-cover__title').getByText('Daisy & Ben').waitFor();
        await editor.locator('.cs-canvas .cs-cover__open').click();
        await editor.locator('.cs-env__items.is-risen').waitFor();
        // Chọn trước, sau đó mới vào trình sửa qua nút riêng.
        await clickExposed(editor.locator('.cs-insert--card'), editor.page());
        assert.equal(await editor.getAttribute('data-view'), 'envelope');
        await editor.getByRole('button', { name: 'Sửa thiệp', exact: true }).click();
        await editor.locator('.cs-stage-tab[data-stage="card"][aria-current="page"]').waitFor();
        // Thiệp chính và các trang A4 thông tin chi tiết chung một khung cuộn, đúng thứ tự khách lướt xem.
        await editor.locator('.cs-canvas__flow > .cs-editor').waitFor();
        // Chưa có trang A4 nào: chỉ có tờ Xác nhận tham dự tự thêm ở cuối (thiệp mời mới bật sẵn).
        await editor.locator('.cs-canvas__details .cs-details--pages > .cs-detail--rsvp').waitFor();
        assert.equal(await editor.locator('.cs-canvas__details .cs-detail-page').count(), 0);
        // Không hỏi cách soạn nữa: thiệp mời mới dùng trang A4, dải trang luôn có nút Thêm trang.
        assert.equal(await page.locator('dialog.cs-start').count(), 0);
        await editor.locator('.cs-page-strip:not([hidden]) .cs-page-chip--add').click();
        const details = editor.locator('.cs-panel');
        const templates = details.locator('[data-page-templates]');
        await templates.waitFor();
        await details.locator('.cs-event-section > summary').click();
        for (const colorScheme of ['dark', 'light']) {
          await page.emulateMedia({ colorScheme });
          await page.locator(`html[data-color-mode="${colorScheme}"]`).waitFor();
          await details.evaluate((panel) =>
            Promise.allSettled(
              panel
                .getAnimations({ subtree: true })
                .filter((animation) => animation.transitionProperty)
                .map((animation) => animation.finished),
            ),
          );
          await assertTextContrast(
            details.locator('.cs-event-section :is(summary, .cs-panel__note, label, input), .cs-page-template__name'),
          );
          if (colorScheme === 'dark') {
            const pickers = details.locator('.cs-event-section :is(input[type="date"], input[type="time"])');
            assert.deepEqual(
              await pickers.evaluateAll((nodes) => nodes.map((node) => globalThis.getComputedStyle(node).colorScheme)),
              ['dark', 'dark'],
            );
          }
        }
        assert.deepEqual(
          await templates.locator('[data-template]').evaluateAll((nodes) => nodes.map((node) => node.dataset.template)),
          ['blank', 'invitation', 'schedule', 'location', 'date', 'album', 'rsvp', 'randomGift'],
        );
        assert.equal(
          await details.getByRole('button', { name: 'Chuyển sang dùng các phần có sẵn', exact: true }).count(),
          0,
        );
        // Trang mẫu Địa điểm: dựng sẵn tiêu đề, địa chỉ và bản đồ; mở soạn ngay như một tấm thiệp.
        await templates.locator('[data-template="location"]').click();
        await editor
          .locator('.cs-page-chip.is-custom[aria-current="page"]')
          .getByText('Địa điểm', { exact: true })
          .waitFor();
        await editor.locator('.cs-editor .cs-card[data-detail-theme="main"]').waitFor();
        assert.equal(await editor.locator('.cs-editor .cs-detail-paper').count(), 0);
        const palette = details.locator('.cs-detail-palette');
        await palette.locator('.cs-choice-menu__trigger').click();
        await palette.locator('[data-value="iris"]').click();
        assert.equal(await palette.locator('.cs-choice-menu__current').innerText(), 'Diên vĩ');
        await editor.locator('.cs-editor .cs-card[data-detail-theme="iris"]').waitFor();
        await editor.locator('.cs-canvas__view > .cs-editor .cs-utility--map').waitFor();
        assert.ok((await editor.locator('.cs-editor .cs-el').count()) > 3);
        // Chữ trên trang chi tiết dùng cùng thanh định dạng với thiệp chính.
        await editor
          .locator('.cs-editor .cs-el--text')
          .filter({ hasText: /^Nơi tổ chức$/ })
          .click();
        const formatting = details.locator('[data-text-toolbar]');
        await formatting.locator('.cs-tt__color').click();
        for (const colorScheme of ['dark', 'light']) {
          await page.emulateMedia({ colorScheme });
          await page.locator(`html[data-color-mode="${colorScheme}"]`).waitFor();
          await formatting.evaluate((node) =>
            Promise.allSettled(
              node
                .getAnimations({ subtree: true })
                .filter((animation) => animation.transitionProperty)
                .map((animation) => animation.finished),
            ),
          );
          await assertTextContrast(
            formatting.locator('.cs-tt__value, .cs-tt__button:enabled, .cs-tt__symbol, .cs-tt__tray .cs-field__label'),
          );
        }
        await details.locator('.cs-panel__back').click();
        // Trang trắng: không có phần tử; thêm lịch cả tháng ngay trên canvas.
        await editor.locator('.cs-page-chip--add').click();
        await templates.locator('[data-template="blank"]').click();
        await editor
          .locator('.cs-page-chip.is-custom[aria-current="page"]')
          .getByText('Trang 2', { exact: false })
          .waitFor();
        await editor.locator('.cs-canvas__view > .cs-editor').waitFor();
        assert.equal(await editor.locator('.cs-editor .cs-el').count(), 0);
        const keepsakes = details.locator('details[data-panel-fold="cardStudio.utility.keepsakes"]');
        assert.equal(await details.locator('.cs-section .cs-page-tools [data-add-utility]').count(), 8);
        assert.equal(await keepsakes.locator('[data-add-utility]').count(), 8);
        assert.equal(await keepsakes.evaluate((node) => node.parentElement.closest('.cs-section') === null), true);
        await keepsakes.locator('summary').click();
        await keepsakes.getByRole('button').first().waitFor();
        await keepsakes.locator('summary').click();
        await editor.locator('.cs-panel').getByRole('button', { name: 'Lịch', exact: true }).click();
        await editor.locator('.cs-panel').getByLabel('Ngày', { exact: true }).fill('2027-12-24');
        await details.locator('.cs-part-fonts select').selectOption('days');
        await details.locator('.cs-font-select__trigger').click();
        await details.locator('.cs-font-option[data-value="display"]').click();
        await editor
          .locator('.cs-editor .cs-utility__calendar .is-event-day')
          .getByText('24', { exact: true })
          .waitFor();
        assert.match(
          await editor.locator('.cs-editor .cs-utility__calendar .is-event-day').evaluate((el) => el.style.fontFamily),
          /Fraunces/,
        );
        await editor.locator('.cs-panel .cs-panel__back').click();
        await editor.locator('.cs-page-chip--add').click();
        await templates.locator('[data-template="rsvp"]').click();
        const rsvpPage = editor.locator('.cs-canvas__view > .cs-editor');
        const rsvpUtility = rsvpPage.locator('.cs-utility--rsvp');
        await rsvpUtility.click();
        const rsvpLabel = 'Bạn sẽ đến chứ?';
        const rsvpInput = details.getByLabel('Chữ trên nút', { exact: true });
        await rsvpInput.fill(rsvpLabel);
        await rsvpUtility.getByText(rsvpLabel, { exact: true }).waitFor();
        await rsvpPage.locator('.cs-el--text').getByText('Xác nhận tham dự', { exact: true }).waitFor();
        const rsvpPageKey = await editor
          .locator('.cs-page-chip.is-custom[aria-current="page"]')
          .getAttribute('data-page');
        await editor.locator('.editor-save-status[data-tone="saved"]').waitFor();
        await page.reload();
        await openedDesign();
        await editor.locator('.cs-stage-tab[data-stage="card"]').click();
        await editor.locator(`.cs-page-chip[data-page="${rsvpPageKey}"]`).click();
        await rsvpUtility.getByText(rsvpLabel, { exact: true }).waitFor();
        // Về thiệp chính: các trang A4 nối ngay dưới thiệp, cùng bề rộng với thiệp chính, vùng cuộn không có thanh cuộn.
        await editor.locator('.cs-page-chip[data-page="main"]').click();
        await editor.locator('.cs-canvas__flow .cs-canvas__details .cs-detail-page').nth(1).waitFor();
        assert.equal(
          await editor.locator('.cs-canvas__flow').evaluate((node) => node.offsetWidth - node.clientWidth),
          0,
          'khung cuộn không hiện thanh cuộn',
        );
        // Phản hồi: hai nút mẫu đúng chỗ khách bấm (tự thêm ở cuối thiệp mời mới).
        await editor
          .locator('.cs-canvas__details .cs-detail--rsvp')
          .getByText('Không thể tham dự', { exact: true })
          .waitFor();
        await editor.locator('.cs-rail__item[data-tab="utilities"]').click();
        await editor.locator('[data-sub-tab="reply"]').click();
        const settings = editor.locator('.cs-panel');
        await settings.getByText('Bật lời hồi đáp', { exact: true }).waitFor();
        // Lời hồi đáp: tab Nội dung/Giao diện, ô trống hiện chữ mặc định trên thiệp, nhãn tham dự gập lại,
        // màu thu thành ba ô và chỉ mở bảng màu khi bấm.
        const replyTitle = settings.getByRole('textbox', { name: 'Tiêu đề', exact: true });
        assert.equal(await replyTitle.getAttribute('placeholder'), 'Lời hồi đáp');
        await settings.locator('.cs-reply-pane:not([hidden]) .cs-field__default').first().waitFor();
        assert.equal(
          await settings.locator('details[data-panel-fold="cardStudio.replyCard.choices"]').evaluate((node) => node.open),
          false,
        );
        await settings.getByRole('tab', { name: 'Giao diện', exact: true }).click();
        const paperChip = settings.locator('.cs-color-chip[data-color-key="paper"]');
        assert.equal(await settings.locator('.cs-color-row__picker:not([hidden])').count(), 0);
        await paperChip.click();
        assert.equal(await paperChip.getAttribute('aria-expanded'), 'true');
        await settings.locator('.cs-color-row__picker:not([hidden]) .cs-swatch').first().waitFor();
        await settings.getByRole('tab', { name: 'Nội dung', exact: true }).click();
        // Thanh trên canvas có tab Lời hồi đáp; ở trang này thanh thu phóng ẩn đi vì trang tự co vừa khung.
        const replyStage = editor.locator('.cs-stage-tab[data-stage="reply"]');
        assert.equal(await replyStage.getAttribute('aria-current'), 'page');
        assert.equal(await editor.locator('.cs-canvas > .cs-zoom').isVisible(), false);
        await editor.locator('.cs-stage-tab[data-stage="card"]').click();
        await editor.locator('.cs-canvas > .cs-zoom').waitFor();
        await replyStage.click();
        await editor.locator('.cs-subnav__trail').waitFor();
        assert.equal(await replyStage.getAttribute('aria-current'), 'page');
        // Người nhận tự điền tên khi mở thiệp (bộ chọn ba cách điền tên thay cho công tắc cũ).
        await editor.locator('.cs-rail__item[data-tab="card"]').click();
        await sendDetails(settings);
        await settings.getByRole('radio', { name: 'Người nhận tự điền', exact: true }).click();
        // Phản hồi không lặp lại công tắc và ngày giờ RSVP: phần Xác nhận tham dự đang hiện là đã bật, chỉ thiếu ngày giờ.
        await editor.locator('[data-sub-tab="details"]').click();
        const eventFold = settings.locator('.cs-event-section');
        await eventFold.locator('summary').click();
        await eventFold
          .getByLabel('Ngày', { exact: true })
          .fill(new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10));
        await eventFold.getByLabel('Giờ', { exact: true }).fill('18:30');
        assert.equal(
          await eventFold.locator('.cs-event-section__meta').isVisible(),
          false,
          'Không lặp lại thông tin khi đang nhập',
        );
        await eventFold.locator('summary').click();
        await eventFold.locator('.cs-event-section__meta').getByText('18:30', { exact: false }).waitFor();
        await assertTextContrast(eventFold.locator('.cs-event-section__meta'));
        await editor.locator('[data-editor-action="preview"]').click();
        const preview = page.locator('.cs-preview');
        // Mở phong thư: thiệp chính tự bật ra và phóng to, các trang A4 nối liền bên dưới (lướt được, không có thanh cuộn).
        await preview.locator('.cs-cover__title').getByText('Daisy & Ben').waitFor();
        await preview.locator('.cs-cover__open').click();
        const opened = preview.locator('.cs-viewer:not([hidden])');
        await opened.locator('.cs-viewer__card').waitFor();
        await opened
          .locator('.cs-viewer__stage > .cs-details--pages .cs-detail-page')
          .nth(1)
          .waitFor({ state: 'attached' });
        const rsvpAction = opened
          .locator('.cs-detail-page .cs-utility--rsvp')
          .getByRole('button', { name: rsvpLabel, exact: true });
        await rsvpAction.waitFor();
        await preview.locator('.cs-viewer:not([hidden]):not(.is-revealing)').waitFor();
        const viewerBox = await opened
          .locator('.cs-viewer__stage')
          .evaluate((node) => ({
            bar: node.offsetWidth - node.clientWidth,
            scrollable: node.scrollHeight > node.clientHeight,
            card: node.querySelector('.cs-viewer__card').getBoundingClientRect().width,
            page: node.querySelector('.cs-detail-page__frame').getBoundingClientRect().width,
          }));
        assert.equal(viewerBox.bar, 0, 'không hiện thanh cuộn');
        assert.ok(viewerBox.scrollable, 'lướt xuống được tới các trang A4');
        assert.ok(
          Math.abs(viewerBox.card - viewerBox.page) <= 2,
          `trang A4 và tờ xác nhận rộng bằng thiệp chính: ${JSON.stringify(viewerBox)}`,
        );
        // Chọn một trong ba trạng thái, sau đó gửi thiệp hồi âm.
        const rsvp = opened.locator('[data-response-page] .rsvp-panel');
        await rsvpAction.click();
        assert(await rsvp.evaluate((node) => node.contains(node.ownerDocument.activeElement)));
        assert.equal(await preview.locator('.cs-player__reply').count(), 0);
        await rsvp.waitFor();
        assert.ok(Math.abs((await rsvp.boundingBox()).width - viewerBox.card) <= 2);
        assert.equal(await rsvp.locator('button[name=status]').count(), 3);
        const guestName = rsvp.locator('[name="guestName"]');
        assert(await guestName.evaluate((input) => input.required && !input.checkValidity()));
        await guestName.fill('Minh Anh');
        await rsvp.getByRole('button', { name: 'Xác nhận tham dự', exact: true }).click();
        await rsvp.getByRole('button', { name: 'Gửi xác nhận', exact: true }).click();
        await rsvp.getByText('Lời hồi đáp của bạn đã được gửi', { exact: true }).waitFor();
        assert.equal(
          await rsvp.getByRole('button', { name: 'Xác nhận tham dự', exact: true }).getAttribute('aria-pressed'),
          'true',
        );
        // Esc đóng thiệp trước, lần nữa đóng Xem trước.
        await page.keyboard.press('Escape');
        await opened.waitFor({ state: 'hidden' });
        await page.keyboard.press('Escape');
      }
    }
    await page.goto(base + '/design/new');
    await page.locator('.card-type-page a[href="/design/new?type=greeting"]').click();
    const studio = page.locator('.cs-studio');
    await waitForTemplate(null, 'greeting');
    // Thiệp chúc không có mục Chi tiết sự kiện.
    await page.locator('.cs-rail__item[data-tab="card"]').click();
    assert.equal(await page.locator('[data-sub-tab="details"]').count(), 0);
    await page.reload();
    await waitForTemplate(null, 'greeting');
    await checkPlanAppearance(context, base, page.url());
    // Phần còn lại chạy trên một bản nháp Starlight Y2K (bộ thiết kế chọn từ trang Khám phá).
    await page.goto(base + '/explore');
    await sets
      .filter({ has: page.locator('[data-design-set-art="y2k-starlight"]') })
      .locator('.design-set__use')
      .click();
    await chooseMode('greeting', 'Starlight Y2K');
    await waitForTemplate('y2k-starlight', 'greeting');
    const designId = new URL(page.url()).pathname.split('/').at(-1);
    const read = async () => (await (await page.request.get(`${base}/api/designs/designs/${designId}`)).json()).design;
    const tab = (name) => page.locator(`.cs-rail__item[data-tab="${name}"]`);
    const subTab = (name) => studio.locator('[data-sub-tab="' + name + '"]');
    // Mỗi mục con thuộc một nhóm thanh bên; Thiết kế, Thành phần, Các lớp đổi theo phần chọn ở thanh trên canvas.
    const groupOf = {
      card: 'card',
      details: 'card',
      envelope: 'design',
      seal: 'design',
      background: 'design',
      cover: 'design',
      'card-paper': 'design',
      shapes: 'components',
      'card-stickers': 'components',
      draw: 'components',
      'envelope-stickers': 'components',
      'card-item': 'enclosures',
      'loose-paper': 'enclosures',
      photos: 'enclosures',
      stickers: 'enclosures',
      effects: 'effects',
      music: 'music',
      'card-utilities': 'utilities',
      reply: 'utilities',
      gift: 'enclosures',
      countdown: 'enclosures',
      sound: 'enclosures',
      video: 'enclosures',
      layers: 'layers',
      items: 'layers',
      decor: 'layers',
    };
    const cardTabs = new Set(['card-paper', 'shapes', 'card-stickers', 'draw', 'layers']);
    const stagedGroups = new Set(['design', 'components', 'layers']);
    // Tham số đầu là tên nhóm cũ (giữ cho dễ đọc lịch sử); mục con quyết định nhóm mới.
    const openPanel = async (_legacy, name = _legacy) => {
      const group = groupOf[name];
      if (stagedGroups.has(group)) {
        const stage = studio.locator(`.cs-stage-tab[data-stage="${cardTabs.has(name) ? 'card' : 'envelope'}"]`);
        if ((await stage.getAttribute('aria-current')) !== 'page') await stage.click();
      }
      if ((await tab(group).getAttribute('aria-expanded')) !== 'true') await tab(group).click();
      if (await studio.locator('.cs-panel__back').count()) await studio.locator('.cs-panel__back').click();
      // Tiện ích đang sửa một mục thì lưới thu thành một dòng: bấm dòng đó để mở lại lưới.
      const trail = studio.locator('.cs-subnav__trail');
      if ((await trail.count()) && (await trail.isVisible())) await trail.click();
      // Mục có nhóm (Phong thư, Giấy thiệp) hiện thành nhiều nút "mục:nhóm"; mục đang mở ở nhóm nào cũng được.
      const entries = studio.locator(`[data-sub-tab="${name}"], [data-sub-tab^="${name}:"]`);
      if (!(await entries.count())) return;
      const pressed = await entries.evaluateAll((nodes) =>
        nodes.some((node) => node.getAttribute('aria-pressed') === 'true'),
      );
      if (pressed) return;
      const entry = entries.first();
      // Màn hẹp ẩn các nút mục con, chỉ còn ô chọn.
      if (await entry.isVisible()) await entry.click();
      else await studio.locator('.cs-subnav select').selectOption(await entry.getAttribute('data-sub-tab'));
    };
    const action = (name) => page.locator(`.cs-studio [data-editor-action="${name}"]`);
    // Chờ một điều kiện trên trang (ví dụ chữ trên canvas đổi sau khi hoàn tác).
    const until = async (check, label) => {
      for (let tries = 0; tries < 100; tries++) {
        if (await check()) return;
        await page.waitForTimeout(30);
      }
      assert.fail(label);
    };
    // Lựa chọn dạng thả xuống: mở danh sách theo tên ô (nếu đang đóng).
    const openMenu = async (label) => {
      const trigger = panel
        .locator('.cs-field')
        .filter({ has: page.getByText(label, { exact: true }) })
        .locator('.cs-choice-menu__trigger');
      if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
    };
    // Sticker kèm theo và Trang trí đã rời Vật phẩm, chỉ còn ở thiệp cũ: dựng sẵn qua API lưu bản nháp rồi tải lại Studio.
    const seedItems = async (items) => {
      await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
      const design = await read();
      const document = structuredClone(design.document);
      Object.assign(document.cardStudio.items, items);
      const response = await page.request.post(`${base}/api/designs/designs/${designId}/save`, {
        headers: { origin: base },
        data: { expectedRevision: design.revision, mutationId: randomUUID(), title: design.title, document },
      });
      assert.equal(response.status(), 200, await response.text());
      await page.reload();
      await studio.locator('.cs-env').waitFor();
    };

    // Thanh biểu tượng và bảng công cụ mở cạnh canvas lúc vào Studio.
    assert.equal(await page.locator('.cs-rail__item').count(), 8);
    assert.equal(await page.locator('.cs-env.is-open').count(), 0);
    const panelBox = await page.locator('.cs-panel').boundingBox();
    const canvasBox = await page.locator('.cs-canvas').boundingBox();
    assert(panelBox.x < canvasBox.x, 'Bảng chỉnh sửa luôn ở bên trái canvas');
    // Phong thư / Thiệp chính chỉ còn ở thanh phía trên canvas, không lặp lại trên thanh bên.
    assert.deepEqual(await studio.locator('.cs-rail__item .cs-rail__label').allTextContents(), [
      'Nội dung',
      'Thiết kế',
      'Thành phần',
      'Vật phẩm',
      'Hiệu ứng',
      'Âm nhạc',
      'Tiện ích',
      'Các lớp',
    ]);
    const toolbar = studio.locator('.cs-topbar');
    assert.equal(await action('save').count(), 0);
    assert.equal(await toolbar.locator('[data-locale-select]').count(), 0);
    await action('preview').click();
    const draftPreview = page.getByRole('dialog').filter({ has: page.locator('.cs-player') });
    // Hộp Xem trước có tiêu đề riêng và đổi giữa khung máy tính / điện thoại.
    await draftPreview.getByRole('heading', { name: 'Xem trước món quà' }).waitFor();
    assert.equal(await draftPreview.getAttribute('data-device'), 'desktop');
    await draftPreview.locator('[data-editor-action="preview-device"][data-device="phone"]').click();
    assert.equal(await draftPreview.getAttribute('data-device'), 'phone');
    assert.equal(await draftPreview.locator('[data-device="phone"][aria-pressed="true"]').count(), 1);
    await draftPreview.locator('[data-editor-action="preview-send"]').click();
    const notice = studio.getByRole('region', { name: 'Hoàn thiện thiệp trước khi gửi' });
    await notice.getByText('Còn 2 mục cần kiểm tra').waitFor();
    await shot(page, 'studio-send-notice-desktop.png');
    await page.setViewportSize({ width: 320, height: 740 });
    const noticeBox = await notice.boundingBox();
    assert(noticeBox && noticeBox.x >= 0 && noticeBox.x + noticeBox.width <= 320 && noticeBox.height <= 120);
    assert.equal(await notice.getByRole('button').count(), 3);
    await shot(page, 'studio-send-notice-mobile.png');
    for (const [width, height] of [
      [320, 568],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      const view = await studio.locator('.cs-canvas__view').boundingBox();
      assert(view?.height >= 90, `Canvas remains visible with validation open at ${width} × ${height}`);
      const tabs = await studio.locator('.cs-stage-tabs').boundingBox();
      const zoom = await studio.locator('.cs-zoom').boundingBox();
      assert(!zoom || zoom.y >= tabs.y + tabs.height, 'Zoom controls must not cover the stage tabs');
    }
    await page.setViewportSize({ width: 320, height: 740 });
    await notice.getByRole('button', { name: 'Đóng', exact: true }).click();
    await notice.waitFor({ state: 'hidden' });
    assert.equal(await action('publish').evaluate((node) => node === node.ownerDocument.activeElement), true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('#site-header').waitFor({ state: 'hidden' });
    for (const width of [1440, 1024, 861]) {
      await page.setViewportSize({ width, height: 900 });
      const row = await Promise.all([
        toolbar.locator('.brand').boundingBox(),
        toolbar.locator('.editor-title').boundingBox(),
        action('publish').boundingBox(),
      ]);
      const [brand, title, publish] = row;
      assert(
        row.every((box) => box && box.width > 0 && box.x + box.width <= width),
        'Thanh trên vừa trong màn hình',
      );
      assert(brand.x < title.x && title.x + title.width < publish.x);
      assert(
        Math.max(...row.map((box) => box.y)) < Math.min(...row.map((box) => box.y + box.height)),
        'Các nút nằm trên cùng một hàng',
      );
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    const tools = studio.locator('.cs-studio__tools');
    const rail = tools.locator('.cs-rail');
    const panel = tools.locator('.cs-panel');
    const railBox = await rail.boundingBox();
    const toolsBox = await tools.boundingBox();
    assert(Math.abs(panelBox.x - railBox.x - railBox.width) < 1, 'Dải icon và bảng công cụ nằm sát nhau');
    assert(
      Math.abs(railBox.y - panelBox.y) < 1 &&
        toolsBox.x < railBox.x &&
        toolsBox.x + toolsBox.width > panelBox.x + panelBox.width,
    );
    // Nút cuối thanh điều khiển cả bảng, các tab chỉ đổi nội dung.
    assert(railBox.width >= 76 && railBox.width <= 96, 'Thanh biểu tượng gọn, vẫn đọc được nhãn');
    await tab('design').locator('.cs-rail__label').waitFor({ state: 'visible' });
    const expandRail = studio.locator('.cs-rail__expand');
    assert.equal(await expandRail.getAttribute('aria-expanded'), 'true');
    assert((await rail.boundingBox()).width <= 96);
    assert.equal(await tab('design').getAttribute('title'), 'Thiết kế');
    assert.equal(await tab('design').getAttribute('aria-expanded'), 'true');
    // Chỉ một mục thanh bên được đánh dấu đang mở.
    assert.equal(await studio.locator('.cs-rail__item[aria-current="true"]').count(), 1);
    await shot(page, 'studio-workspace-desktop.png');

    await expandRail.press('Enter');
    await panel.waitFor({ state: 'hidden' });
    assert.equal(await expandRail.getAttribute('aria-expanded'), 'false');
    assert.equal(await expandRail.evaluate((button) => button === globalThis.document.activeElement), true);
    assert.equal((await rail.boundingBox()).width, railBox.width);
    await tab('design').locator('.cs-rail__label').waitFor();
    assert.equal(await tab('design').getAttribute('aria-expanded'), 'false');
    assert((await studio.locator('.cs-canvas').boundingBox()).width > canvasBox.width + 280);
    await shot(page, 'studio-workspace-desktop-collapsed.png');
    await tab('components').press('Enter');
    assert.ok(await panel.isHidden());
    assert.equal(await tab('components').getAttribute('aria-current'), 'true');
    await expandRail.press('Space');
    await panel.getByRole('heading', { name: 'Hình dán trang trí Phong thư', exact: true }).waitFor();
    assert.equal(await tab('components').getAttribute('aria-expanded'), 'true');
    await shot(page, 'studio-workspace-desktop-stickers.png');
    await tab('components').click();
    assert.ok(await panel.isVisible());
    await tab('design').click();
    await panel.getByRole('heading', { name: 'Thiết kế Phong thư', exact: true }).waitFor();

    const view = (name) => studio.locator(`.cs-stage-tab[data-stage="${name}"]`);
    assert.equal(await view('envelope').getAttribute('aria-current'), 'page');
    // Các lớp quản lý thứ tự các món trong nhóm Vật phẩm.
    const subTabs = () =>
      studio.locator('.cs-subnav__button').evaluateAll((nodes) => nodes.map((node) => node.dataset.subTab));
    await openPanel('items', 'envelope-stickers');
    assert.equal(await studio.getAttribute('data-tab'), 'envelope-stickers');
    assert.equal(await subTab('stickers').count(), 0);
    await openPanel('items', 'stickers');
    assert.deepEqual(await subTabs(), ['card-item', 'loose-paper', 'photos', 'stickers', 'gift', 'countdown', 'sound', 'video']);
    await openPanel('items', 'reply');
    // Đang sửa Lời hồi đáp: lưới tiện ích thu thành một dòng, bấm vào mới mở lại đủ các mục.
    const trail = studio.locator('.cs-subnav__trail');
    assert.equal((await trail.innerText()).replace(/\s+/g, ' '), 'Tiện ích / Lời hồi đáp');
    assert.deepEqual(await subTabs(), []);
    await trail.click();
    assert.deepEqual(await subTabs(), ['card-utilities', 'reply']);
    assert.equal(await studio.locator('.cs-subnav__button[aria-pressed="true"]').evaluate((node) => node === globalThis.document.activeElement), true);
    await openPanel('items');
    assert.equal(await subTab('decor').count(), 0);
    await openPanel('items', 'countdown');
    const timerToggle = panel.locator('.cs-toggle');
    await timerToggle.click();
    const timerItem = studio.locator('.cs-env__items.is-risen [data-item="countdown"]');
    await timerItem.waitFor();
    const timerTarget = panel.getByLabel('Ngày giờ đích', { exact: true });
    await timerTarget.fill('2099-01-01T00:00');
    await panel.getByLabel('Múi giờ cố định', { exact: true }).selectOption('+05:30');
    await panel.locator('.cs-font-select__trigger').click();
    await panel.locator('.cs-font-option[data-value="display"]').click();
    assert.equal(await timerItem.locator('[data-countdown-at]').getAttribute('datetime'), '2098-12-31T18:30:00.000Z');
    assert.match(await timerItem.locator('.cs-timer').evaluate((node) => node.style.fontFamily), /Fraunces/);
    await action('preview').click();
    const timerPreview = page.locator('dialog.cs-preview');
    await timerPreview.locator('.cs-env').click();
    await clickExposed(timerPreview.locator('.cs-env__items.is-settled [data-item="countdown"]'), page);
    await checkViewerBackground(timerPreview);
    await timerPreview.locator('[data-editor-action="preview-close"]').click();
    await panel.getByLabel('Lời nhắn khi hết giờ', { exact: true }).fill('Đến giờ mở quà!');
    await timerTarget.fill('2020-01-01T00:00');
    await timerItem.getByText('Đến giờ mở quà!', { exact: true }).waitFor();
    await timerToggle.click();
    await timerItem.waitFor({ state: 'detached' });
    await openPanel('items', 'stickers');
    await panel.locator('[data-sticker-category="vintage"]').click();
    await studio.locator('.cs-env__items.is-risen').waitFor();
    await panel.getByRole('button', { name: 'Tem trái tim', exact: true }).click();
    const stamp = studio.locator('.cs-env__items.is-risen [data-item="sticker"]');
    // Use the real keyboard target after a click, a drag and undo; locator.press would focus the stamp for us.
    const stampPosition = () =>
      stamp.evaluate((node) =>
        ['x', 'y'].map((axis) => parseFloat(node.style.getPropertyValue('--item-shift-' + axis))),
      );
    const stampFocused = () => stamp.evaluate((node) => node === node.ownerDocument.activeElement);
    await clickExposed(stamp, page);
    assert(await stampFocused());
    const initialStamp = await stampPosition();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+ArrowRight');
    assert.deepEqual(await stampPosition(), [initialStamp[0] + 10, initialStamp[1] + 1]);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await stampPosition(), [initialStamp[0], initialStamp[1] + 1]);
    assert(await stampFocused());
    await page.keyboard.press('Control+Shift+z');
    assert.deepEqual(await stampPosition(), [initialStamp[0] + 10, initialStamp[1] + 1]);
    await page.keyboard.press('Delete');
    await stamp.waitFor({ state: 'detached' });
    await page.keyboard.press('Control+z');
    assert.deepEqual(await stampPosition(), [initialStamp[0] + 10, initialStamp[1] + 1]);
    const dragStampTo = async (side) => {
      const start = await exposedPoint(stamp);
      const envelope = await studio.locator('.cs-env').boundingBox();
      const endX = side === 'bottom' ? start.x : side === 'left' ? envelope.x - 30 : envelope.x + envelope.width + 30;
      const endY = side === 'bottom' ? envelope.y + envelope.height + 30 : start.y;
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(endX, endY, { steps: 8 });
      await page.mouse.up();
      await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
      await checkStampEdge(studio, side);
    };
    const stampAngle = panel.getByRole('slider', { name: 'Góc xoay', exact: true });
    assert.equal(await stampAngle.inputValue(), '-7');
    await stampAngle.press('PageUp');
    const rotation = Number(await stampAngle.inputValue());
    assert(rotation > -7);
    assert.equal(await stamp.evaluate((n) => n.style.getPropertyValue('--item-angle')), rotation + 'deg');
    for (const side of ['left', 'right', 'bottom']) await dragStampTo(side);
    const bottomGrip = await exposedPoint(stamp);
    const restingY = (await stampPosition())[1];
    await page.mouse.move(bottomGrip.x, bottomGrip.y);
    await page.mouse.down();
    await page.mouse.move(bottomGrip.x, bottomGrip.y - 42, { steps: 6 });
    // Khung đổi cỡ giữa lúc kéo (thanh địa chỉ điện thoại co giãn, máy CI chậm) không kéo tem về chỗ cũ.
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: viewport.width, height: viewport.height - 1 });
    await page.evaluate(
      () => new Promise((resolve) => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))),
    );
    const liftPercent = restingY - (await stampPosition())[1];
    assert(liftPercent > 5, `Kéo phần tem lộ trên miệng túi để đưa tem lên lại (dịch ${liftPercent}%)`);
    await page.mouse.up();
    await page.setViewportSize(viewport);
    // Sau khi thả, khung có thể tự co lại theo vật phẩm. Kiểm tra vị trí lưu theo tỉ lệ phong thư.
    assert((await stampPosition())[1] < restingY);
    await dragStampTo('bottom');
    assert(await stampFocused());
    const beforeNudge = await stampPosition();
    await page.keyboard.press('ArrowLeft');
    assert.equal((await stampPosition())[0], beforeNudge[0] - 1);
    await page.keyboard.press('ArrowRight');
    await checkStampEdge(studio, 'right');
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    const placedStamp = (await read()).document.cardStudio.items.sticker;
    assert(placedStamp.x > 35 && placedStamp.y > 0);
    assert.equal(placedStamp.rotation, rotation);
    await page.reload();
    await openPanel('items', 'stickers');
    assert.equal(Number(await stampAngle.inputValue()), rotation);
    await checkStampEdge(studio, 'right');
    await checkStampEdge(studio, 'bottom');
    await action('preview').click();
    const edgePreview = page.locator('dialog.cs-preview');
    await edgePreview.locator('.cs-env').click();
    await edgePreview.locator('.cs-env__items.is-settled').waitFor();
    await checkStampEdge(edgePreview, 'bottom');
    assert.equal(
      await edgePreview.locator('[data-item="sticker"]').evaluate((n) => n.style.getPropertyValue('--item-angle')),
      rotation + 'deg',
    );
    await clickExposed(edgePreview.locator('[data-item="sticker"]'), page);
    await edgePreview.locator('.cs-viewer__sticker').waitFor();
    await edgePreview.locator('.cs-viewer__back').click();
    await edgePreview.locator('[data-editor-action="preview-close"]').click();
    await view('envelope').click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await studio.getByRole('button', { name: 'Đóng lại', exact: true }).click();
    await studio.locator('.cs-env__seal').press('Space');
    await studio.locator('.cs-env__items.is-settled').waitFor();
    assert.equal(await page.evaluate(() => globalThis.document.activeElement.dataset.item), 'card');
    await page.keyboard.press('Tab');
    assert(await stampFocused());
    await page.keyboard.press('Enter');
    await studio.locator('.cs-viewer:not([hidden]) .cs-viewer__sticker').waitFor();
    await page.keyboard.press('Escape');
    assert(await stampFocused());
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openPanel('items', 'stickers');
    await panel.locator('.cs-enclosed-sticker .cs-icon-button').click();
    await view('envelope').click();
    // Chuyển bảng phải giữ phong thư đang mở. Đóng rõ ràng để thử kéo xoay.
    assert.equal(await studio.getAttribute('data-tab'), 'envelope');
    assert.equal(await studio.locator('.cs-env.is-open .cs-env__items.is-settled').count(), 1);
    await studio.getByRole('button', { name: 'Đóng lại', exact: true }).click();
    await studio.locator('.cs-env.is-folding').waitFor();
    await studio.locator('.cs-env.is-open').waitFor({ state: 'detached' });
    const env = studio.locator('.cs-env');
    const bounds = await env.boundingBox();
    const grip = { x: bounds.x + bounds.width / 4, y: bounds.y + bounds.height * 0.7 };
    await page.mouse.move(grip.x, grip.y);
    await page.mouse.down();
    await page.mouse.move(grip.x + 60, grip.y - 18, { steps: 5 });
    await page.mouse.up();
    assert.notEqual(await env.evaluate((node) => node.style.transform), 'rotateX(0deg) rotateY(0deg)');
    assert.equal(await studio.locator('.cs-env.is-opening, .cs-env.is-open').count(), 0);
    await studio.getByRole('button', { name: 'Chính diện', exact: true }).click();
    await env.click({ position: { x: 45, y: 40 } });
    const cardInsert = studio.locator('.cs-env__items.is-risen [data-item="card"]');
    await cardInsert.waitFor();
    // Chọn, sau đó sửa thiệp (không mở khung xem như người nhận).
    await clickExposed(cardInsert, page);
    await studio.locator('.cs-edit-insert').click();
    await studio.locator('.cs-stage-tab[data-stage="card"][aria-current="page"]').waitFor();
    assert.equal(await studio.locator('.cs-viewer:not([hidden])').count(), 0);
    await openPanel('items');
    await clickExposed(cardInsert, page);
    assert.equal(await studio.getAttribute('data-tab'), 'items');
    assert(await studio.locator('.cs-edit-insert').isVisible());
    await view('envelope').click();
    await studio.getByRole('button', { name: 'Lật phong thư', exact: true }).press('Enter');
    assert.equal(await studio.locator('.cs-env-stage').getAttribute('data-side'), 'back');
    await studio.getByRole('button', { name: 'Chính diện', exact: true }).click();
    assert.equal(await studio.locator('.cs-env-stage').getAttribute('data-side'), 'front');
    await view('card').press('Enter');
    await studio.locator('.cs-editor').waitFor();
    assert.equal(await view('card').getAttribute('aria-current'), 'page');
    assert.equal(await studio.locator('.cs-envelope-tools').isHidden(), true);

    // Rời thiệp chính về phong thư: bản nháp Starlight Y2K mang phong thư nhọn của bộ.
    await openPanel('envelope', 'background');
    assert.equal(await page.locator('.cs-env').getAttribute('data-shape'), 'pointed');

    // Swatch tròn đổi màu phong thư; hoàn tác/làm lại.
    await openPanel('envelope');
    // Thiết kế chỉ còn một hàng nút: bốn nhóm Phong thư đứng cùng hàng Niêm phong, Phông nền (không còn hàng tab thứ hai trong bảng).
    // Mỗi lúc chỉ dựng một nhóm; Studio nhớ nhóm đang mở khi đổi qua thiệp chính rồi quay lại.
    const designTabs = studio.locator('.cs-subnav--tabs .cs-subnav__button');
    const shownGroup = () => panel.locator('[data-panel-groups]').getAttribute('data-panel-group');
    const envelopeTabs = await designTabs.allInnerTexts();
    assert.deepEqual(envelopeTabs.slice(0, 4), ['Giấy', 'Chất liệu', 'Họa tiết', 'Lớp lót']);
    assert.ok(envelopeTabs.includes('Niêm phong') && envelopeTabs.includes('Phông nền'), envelopeTabs.join(', '));
    assert.equal(await panel.getByRole('tablist').count(), 0);
    assert.equal(await shownGroup(), 'paper');
    await subTab('envelope:liner').click();
    assert.equal(await subTab('envelope:liner').getAttribute('aria-pressed'), 'true');
    assert.equal(await shownGroup(), 'liner');
    await view('card').click();
    assert.deepEqual((await designTabs.allInnerTexts()).slice(0, 4), ['Giấy', 'Chất liệu', 'Họa tiết', 'Viền']);
    await view('envelope').click();
    assert.equal(await shownGroup(), 'liner');
    await subTab('envelope:paper').click();
    assert.equal(await shownGroup(), 'paper');
    const envelopeColours = panel.getByRole('radiogroup', { name: 'Màu giấy', exact: true });
    const navyPaper = envelopeColours.locator('.cs-swatch[data-value="#1f2a44"]');
    // Bảng màu dài chỉ hiện vài màu đầu; nút "+" mở các màu còn lại.
    assert.equal(await navyPaper.isHidden(), true);
    await envelopeColours.locator('.cs-swatch--more').click();
    await navyPaper.click();
    await navyPaper.and(page.locator('[aria-checked="true"]')).waitFor();
    await action('undo').click();
    await navyPaper.and(page.locator('[aria-checked="false"]')).waitFor();
    await action('redo').click();
    await navyPaper.and(page.locator('[aria-checked="true"]')).waitFor();

    // Thiệp chính: chọn tên người nhận trên thiệp, nhập ở bảng trái, canvas cập nhật ngay.
    // Các lớp là nhóm riêng: chọn từ danh sách lớp rồi dùng phím ngay, kể cả khi bảng thuộc tính vừa thay nút đang có focus.
    await openPanel('layers');
    const cardElements = studio.locator('.cs-editor .cs-el');
    const selectedElement = studio.locator('.cs-editor .cs-el.is-selected');
    const elementCount = await cardElements.count();
    const layers = panel.locator('.cs-content-layers');
    const firstLayer = layers.locator('.cs-layer__name').first();
    await firstLayer.press('Enter');
    assert.equal(await tab('layers').getAttribute('aria-current'), 'true', 'Chọn lớp vẫn ở nhóm Các lớp');
    const originalId = await selectedElement.getAttribute('data-element-id');
    await page.keyboard.press('Control+d');
    assert.equal(await cardElements.count(), elementCount + 1);
    assert.notEqual(await selectedElement.getAttribute('data-element-id'), originalId);
    const getLeft = () => selectedElement.evaluate((node) => parseFloat(node.style.left));
    const duplicateLeft = await getLeft();
    await page.keyboard.press('Shift+ArrowRight');
    assert.equal(await getLeft(), duplicateLeft + 10);
    await page.keyboard.press('Delete');
    assert.equal(await cardElements.count(), elementCount);

    assert(await layers.isVisible(), 'Danh sách lớp hiện lại sau khi xóa bản sao');
    await firstLayer.press('Enter');
    assert.equal(await selectedElement.getAttribute('data-element-id'), originalId);
    const moreActions = studio.getByRole('button', { name: 'Thao tác với vùng chọn', exact: true });
    const actionsMenu = studio.locator('.cs-selection-menu');
    await moreActions.click();
    assert(await actionsMenu.getByRole('button', { name: 'Lên trên', exact: true }).isDisabled());
    await actionsMenu.getByRole('button', { name: 'Khóa phần tử', exact: true }).click();
    await moreActions.click();
    assert(await actionsMenu.getByRole('button', { name: 'Xoá', exact: true }).isDisabled());
    await actionsMenu.getByRole('button', { name: 'Mở khóa phần tử', exact: true }).click();
    await moreActions.click();
    await actionsMenu.getByRole('button', { name: 'Nhân bản', exact: true }).click();
    assert.equal(await cardElements.count(), elementCount + 1);
    await moreActions.click();
    await actionsMenu.getByRole('button', { name: 'Xoá', exact: true }).click();
    assert.equal(await cardElements.count(), elementCount);
    await firstLayer.press('Enter');
    assert.equal(await selectedElement.getAttribute('data-element-id'), originalId);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Escape');
    assert.equal(await selectedElement.count(), 0);
    const pastedCount = async (expected) => {
      for (let tries = 0; tries < 50 && (await cardElements.count()) !== expected; tries++)
        await page.waitForTimeout(20);
      assert.equal(await cardElements.count(), expected);
    };
    await page.keyboard.press('Control+v');
    await pastedCount(elementCount + 1);
    await page.keyboard.press('Control+x');
    assert.equal(await cardElements.count(), elementCount);
    await page.keyboard.press('Control+v');
    await pastedCount(elementCount + 1);
    await page.keyboard.press('Delete');

    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
    const clipboardText = 'Chữ từ bên ngoài\nDòng thứ hai';
    await page.evaluate((value) => navigator.clipboard.writeText(value), clipboardText);
    await page.keyboard.press('Control+v');
    assert.equal(await cardElements.count(), elementCount + 1);
    assert.equal(await selectedElement.locator('.cs-el__text').textContent(), clipboardText);
    await page.keyboard.press('Delete');
    assert.equal(await cardElements.count(), elementCount);

    // Thanh công cụ nổi theo phần đang chọn: chữ có Sửa chữ, Đậm, Nghiêng, cỡ chữ; Nhân bản và Xoá luôn có.
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    const plain = (await read()).document.cardStudio.card.elements.find(
      (item) =>
        item.type === 'text' &&
        !item.locked &&
        !item.hidden &&
        (!item.props.binding || item.props.binding === 'none') &&
        !item.props.curve &&
        item.props.text.trim(),
    );
    assert(plain, 'Thiệp mẫu có một đoạn chữ tự do');
    const plainNode = studio.locator(`.cs-editor .cs-el[data-element-id="${plain.id}"]`);
    const words = async () => (await plainNode.innerText()).replace(/\s+/g, ' ').trim().toLowerCase();
    await layers
      .locator('.cs-layer__name')
      .filter({ hasText: plain.props.text.trim().slice(0, 32) })
      .first()
      .press('Enter');
    assert.equal(await selectedElement.getAttribute('data-element-id'), plain.id);
    const bar = studio.locator('.cs-selection-bar');
    await bar.waitFor();
    assert.deepEqual(
      await bar
        .locator('[data-selection-tool]')
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.selectionTool)),
      ['editText', 'bold', 'italic', 'sizeDown', 'sizeUp', 'duplicate', 'delete'],
    );
    const fontSize = () => plainNode.locator('.cs-el__text').evaluate((node) => node.style.fontSize);
    const sizeBefore = await fontSize();
    await bar.getByRole('button', { name: 'Chữ lớn hơn', exact: true }).click();
    await until(
      async () => (await fontSize()) === Math.min(200, Math.round(plain.props.size) + 2) + 'px',
      'Tăng cỡ chữ từ thanh nổi',
    );
    await action('undo').click();
    await until(async () => (await fontSize()) === sizeBefore, 'Hoàn tác cỡ chữ');
    // Enter khi đang chọn đoạn chữ: gõ ngay trên thiệp (thanh nổi ẩn đi); Esc là xong, Hoàn tác trả lại chữ cũ.
    const original = await words();
    await studio.locator('.cs-editor').focus();
    await page.keyboard.press('Enter');
    const inline = studio.locator('.cs-el__edit');
    await inline.waitFor();
    // Thỉnh thoảng trên CI ô sửa chữ có mặt nhưng không có focus. Chờ ngắn; vẫn không có thì ghi lại trạng thái để tìm nguyên nhân.
    // Đọc thẳng trên trang (không qua locator) để ô đã đóng thì báo ngay, không đứng chờ.
    const inlineFocused = () =>
      page.evaluate(() => {
        const field = globalThis.document.querySelector('.cs-el__edit');
        return Boolean(field) && field.ownerDocument.activeElement === field;
      });
    for (let tries = 0; tries < 40 && !(await inlineFocused()); tries++) await page.waitForTimeout(50);
    if (!(await inlineFocused())) {
      const state = await page.evaluate(() => {
        const doc = globalThis.document;
        const field = doc.querySelector('.cs-el__edit');
        const active = doc.activeElement;
        const ancestors = [];
        for (let node = field; node && node !== doc.body; node = node.parentElement) {
          const style = globalThis.getComputedStyle(node);
          if (
            node.inert ||
            style.display === 'none' ||
            style.visibility !== 'visible' ||
            style.contentVisibility !== 'visible'
          ) {
            ancestors.push({
              node: node.className,
              inert: node.inert,
              display: style.display,
              visibility: style.visibility,
            });
          }
        }
        return {
          active: active?.tagName + '.' + (typeof active?.className === 'string' ? active.className : ''),
          fields: doc.querySelectorAll('.cs-el__edit').length,
          connected: field?.isConnected,
          rects: field?.getClientRects().length,
          editable: field?.isContentEditable,
          editor: field?.closest('.cs-editor')?.className,
          hasFocus: doc.hasFocus(),
          visibility: doc.visibilityState,
          hiddenOrInert: ancestors,
          focusTrail: globalThis.cardQaFocus,
        };
      });
      throw new Error('Ô gõ chữ trên thiệp không có focus: ' + JSON.stringify(state, null, 2));
    }
    // Thanh nổi ẩn ở khung hình kế tiếp sau khi vào chế độ gõ chữ, nên chờ thay vì kiểm tra ngay.
    await bar.waitFor({ state: 'hidden', timeout: 2000 });
    await page.keyboard.type('Chào QA');
    await page.keyboard.press('Escape');
    await inline.waitFor({ state: 'detached' });
    assert.equal(await words(), 'chào qa');
    assert.equal(await page.evaluate(() => globalThis.document.activeElement?.classList.contains('cs-editor')), true);
    await bar.waitFor();
    await action('undo').click();
    await until(async () => (await words()) === original, 'Hoàn tác chữ gõ trên thiệp');
    // Nhấp đúp vào chữ cũng mở chế độ gõ; nhấp ra ngoài thiệp là xong.
    const plainBox = await plainNode.boundingBox();
    await plainNode.dblclick({ position: { x: plainBox.width * 0.3, y: plainBox.height * 0.5 }, force: true });
    await inline.waitFor();
    await page.keyboard.press('End');
    await page.keyboard.type(' 2');
    await studio.locator('.cs-canvas__tools').click({ position: { x: 4, y: 4 } });
    await inline.waitFor({ state: 'detached' });
    assert.equal(await words(), original + ' 2');
    await action('undo').click();
    await until(async () => (await words()) === original, 'Hoàn tác chữ gõ sau khi nhấp đúp');
    await studio.locator('.cs-editor').focus();
    await page.keyboard.press('Escape');

    // Chọn nhiều: Ctrl+A chọn mọi phần tử, Ctrl+G gom nhóm (một bước hoàn tác), nhấn vào phần tử trong nhóm là chọn cả nhóm.
    await page.keyboard.press('Control+a');
    const panelName = panel.locator('.cs-panel__name');
    await panelName.filter({ hasText: /^Đã chọn \d+ phần tử$/ }).waitFor();
    const selectedCount = await selectedElement.count();
    assert(selectedCount > 1, 'Ctrl+A chọn nhiều phần tử');
    await page.keyboard.press('Control+g');
    await panel.getByRole('button', { name: 'Bỏ nhóm', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await selectedElement.count(), 0);
    await layers.locator('.cs-layer__name').first().press('Enter');
    assert.equal(await selectedElement.count(), 1, 'Chọn từ bảng lớp vẫn chọn riêng một phần tử');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+a');
    await panel.getByRole('button', { name: 'Gom nhóm', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    // Thu phóng khung thiết kế: chọn 200% trong danh sách mức, rồi về Vừa khung.
    const zoomValue = studio.locator('.cs-zoom__value');
    const fitText = await zoomValue.textContent();
    await zoomValue.click();
    await studio.getByRole('menuitemradio', { name: '200%', exact: true }).click();
    assert.equal(await zoomValue.textContent(), '200%');
    assert.equal(await zoomValue.getAttribute('aria-expanded'), 'false');
    await zoomValue.click();
    await studio.getByRole('menuitemradio', { name: 'Vừa', exact: true }).click();
    assert.equal(await zoomValue.textContent(), fitText);
    await zoomValue.click();
    assert.equal(
      await studio.getByRole('menuitemradio', { name: 'Vừa', exact: true }).getAttribute('aria-checked'),
      'true',
    );
    await page.keyboard.press('Escape');
    assert.equal(await zoomValue.getAttribute('aria-expanded'), 'false');
    // Nút Vừa khung luôn thấy cạnh ô phần trăm: phóng to rồi bấm là về vừa khung.
    const fitButton = studio.getByRole('button', { name: 'Vừa khung', exact: true });
    assert.equal(await fitButton.getAttribute('aria-pressed'), 'true');
    await zoomValue.click();
    await studio.getByRole('menuitemradio', { name: '200%', exact: true }).click();
    assert.equal(await fitButton.getAttribute('aria-pressed'), 'false');
    await fitButton.click();
    assert.equal(await zoomValue.textContent(), fitText);
    assert.equal(await fitButton.getAttribute('aria-pressed'), 'true');

    const recipientText = page.locator('.cs-editor .cs-el--text').filter({ hasText: 'Tên người nhận' });
    await recipientText.click();
    const recipientField = panel.locator('textarea');
    const saveStatus = studio.locator('.editor-save-status');
    const savedStatus = saveStatus.and(studio.locator('[data-tone="saved"]'));
    const cardArea = studio.locator('.cs-canvas');
    await savedStatus.waitFor();
    const canvasTop = (await cardArea.boundingBox()).y;
    const longName = 'Nguyễn Hoàng Phương Thảo – Bé Mây của cả nhà 💗';
    await recipientField.fill(longName);
    const nameBox = page.locator('.cs-editor .cs-el__text').filter({ hasText: longName });
    await nameBox.waitFor();
    await page.evaluate(() => globalThis.document.fonts.ready);
    await page.waitForFunction(
      (box) => {
        const line = box.firstElementChild;
        return line && line.offsetHeight <= box.clientHeight && line.scrollWidth <= box.clientWidth;
      },
      await nameBox.elementHandle(),
    );
    assert.equal(await recipientField.inputValue(), longName, 'Thu chữ trong khung, không cắt tên đã nhập');
    await recipientField.fill('Minh Anh');
    // Autosave can already be writing when Playwright returns from fill().
    assert.match(await saveStatus.getAttribute('data-tone'), /^(pending|saving|saved)$/);
    assert.equal((await cardArea.boundingBox()).y, canvasTop);
    await recipientField.press('Home');
    await recipientField.press('Delete');
    assert.equal(await recipientField.inputValue(), 'inh Anh');
    assert.equal(await cardElements.count(), elementCount);
    await recipientField.fill('Minh Anh');
    await savedStatus.waitFor();
    assert.equal((await cardArea.boundingBox()).y, canvasTop);
    const editedRecipient = page.locator('.cs-editor .cs-el--text').filter({ hasText: 'Minh Anh' });
    await editedRecipient.waitFor();
    assert(
      (await page.locator('.editor-transform-controls .moveable-control').count()) >= 8,
      'Có tay cầm đổi cỡ và xoay',
    );
    await recipientField.press('Control+d');
    assert.equal(await cardElements.count(), elementCount + 1);
    await page.keyboard.press('Delete');
    assert.equal(await cardElements.count(), elementCount);
    await editedRecipient.click();

    // Lời nhắn và tên người gửi (bắt buộc khi xuất bản) cũng sửa ngay trên thiệp.
    for (const [placeholder, value] of [
      ['Lời nhắn của bạn', 'Chúc bạn một tuổi mới rực rỡ.'],
      ['Tên người gửi', 'Khôi'],
    ]) {
      await page.locator('.cs-panel__back').click();
      await page.locator('.cs-editor .cs-el--text').filter({ hasText: placeholder }).click();
      if (placeholder === 'Lời nhắn của bạn') {
        const letter = 'Chúc bạn tuổi mới nhiều niềm vui. Hẹn gặp vào thứ Bảy ở quán cũ nhé! 🌿\n\n'.repeat(11).trim();
        await page.locator('.cs-panel textarea').fill(letter);
        const box = studio.locator('.cs-editor .cs-el__message[data-fitted]').first();
        await box.waitFor();
        assert.equal(await box.textContent(), letter);
        assert(
          await box.evaluate(
            (node) =>
              node.firstElementChild.offsetHeight <= node.clientHeight &&
              node.firstElementChild.scrollWidth <= node.clientWidth,
          ),
        );
        // Lời nhắn dài hơn 1000 ký tự (Card Studio cho tới 5000): gõ thêm trên thiệp không được cắt bớt lời nhắn.
        const longLetter = (letter + '\n\n').repeat(2).slice(0, 1500).trim();
        assert(longLetter.length > 1000);
        const messageField = page.locator('.cs-panel textarea');
        await messageField.fill(longLetter);
        // Lời nhắn trên 1000 ký tự hiện thành trích đoạn trên thiệp; ô gõ trên thiệp vẫn chứa đủ cả lá thư.
        await studio.locator('.cs-editor .cs-el__message[data-excerpt]').waitFor();
        await studio.locator('.cs-editor').focus();
        await page.keyboard.press('Enter');
        const messageEdit = studio.locator('.cs-el__edit');
        await messageEdit.waitFor();
        assert.equal(await messageEdit.evaluate((node) => node.innerText.replace(/\r/g, '').trimEnd()), longLetter);
        await page.keyboard.press('Control+End');
        await page.keyboard.type('!');
        await page.keyboard.press('Escape');
        await messageEdit.waitFor({ state: 'detached' });
        await until(
          async () => (await messageField.inputValue()) === longLetter + '!',
          'Gõ trên thiệp giữ nguyên lời nhắn dài',
        );
      }
      await page.locator('.cs-panel textarea').fill(value);
    }

    // Ảnh đã tải lên cũng xuất hiện trong bản in nằm trong phong thư.
    await studio.locator('.cs-editor .cs-el--image').first().click();
    await panel.getByRole('button', { name: 'Thay ảnh', exact: true }).waitFor();
    const photo = await sharp({ create: { width: 96, height: 96, channels: 3, background: '#779aa8' } })
      .png()
      .toBuffer();
    await panel
      .locator('input[type="file"]')
      .setInputFiles({ name: 'studio-qa.png', mimeType: 'image/png', buffer: photo });
    const uploadedImage = studio.locator('.cs-editor .cs-el--image img[src^="/api/"]').first();
    await uploadedImage.waitFor();
    const imageSource = await uploadedImage.getAttribute('src');
    await studio
      .locator('.cs-editor .cs-el--image')
      .filter({ has: page.locator('img') })
      .first()
      .click();
    // Safari chỉ phát copy/cut khi trang chặn mặc định beforecopy/beforecut (chọn lớp không tạo vùng chọn chữ);
    // ô nhập chữ vẫn để trình duyệt tự xử lý.
    const enablesClipboard = (type, selector) =>
      page.evaluate(
        ([type, selector]) => {
          const doc = globalThis.document;
          const target = selector ? doc.querySelector(selector) : doc.activeElement;
          const event = new globalThis.Event(type, { bubbles: true, cancelable: true });
          target.dispatchEvent(event);
          return event.defaultPrevented;
        },
        [type, selector],
      );
    assert.equal(await enablesClipboard('beforecopy'), true);
    assert.equal(await enablesClipboard('beforecut'), true);
    assert.equal(await enablesClipboard('beforepaste'), true);
    assert.equal(await enablesClipboard('beforecopy', '.cs-panel input'), false);
    await page.keyboard.press('Control+x');
    await uploadedImage.waitFor({ state: 'detached' });
    await page.keyboard.press('Control+v');
    assert.equal(await uploadedImage.getAttribute('src'), imageSource);

    // Ảnh chụp quá 2 MB và quá 16 triệu điểm ảnh (như ảnh 48 MP của điện thoại) được thu nhỏ trên máy
    // thành WebP cạnh dài 2560 px rồi mới tải lên, thay vì báo lỗi hay thu nhỏ xuống 1024 px.
    const large = await sharp({
      create: { width: 6000, height: 3000, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 12 } },
    })
      .jpeg({ quality: 85 })
      .toBuffer();
    assert(large.length > 2 * 1024 * 1024 && large.length < 25 * 1024 * 1024);
    await studio.locator(`.cs-editor .cs-el--image:has(img[src="${imageSource}"])`).first().click();
    const sent = page.waitForRequest(
      (request) => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/assets'),
    );
    await panel
      .locator('input[type="file"][data-photo-upload]')
      .setInputFiles({ name: 'large.jpg', mimeType: 'image/jpeg', buffer: large });
    const resized = await sent;
    assert.equal(resized.headers()['content-type'], 'image/webp');
    // Máy chủ trả 413 cho ảnh quá 2 MB: nhận thành công nghĩa là ảnh đã được thu nhỏ đủ.
    const resizedResponse = await resized.response();
    assert(resizedResponse.ok());
    const { asset: resizedAsset } = await resizedResponse.json();
    assert.deepEqual([resizedAsset.width, resizedAsset.height], [2560, 1280]);
    // Giới hạn 25 MB chỉ áp cho chỗ tải ảnh của Card Studio: khung chỉnh ảnh của Creator vẫn thu nhỏ tệp lớn rồi mở ra.
    const creatorEditor = await page.evaluate(async () => {
      const doc = globalThis.document;
      const { editCreatorImage } = await import('/js/features/creator/image-editor.js');
      const canvas = doc.createElement('canvas');
      canvas.width = 64;
      canvas.height = 48;
      canvas.getContext('2d').fillRect(0, 0, 64, 48);
      const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      // Bộ giải mã bỏ qua dữ liệu sau khối IEND: tệp 26 MB nhưng vẫn là ảnh PNG hợp lệ.
      const file = new File([png, new Uint8Array(26 * 1024 * 1024)], 'creator-large.png', { type: 'image/png' });
      const controller = new AbortController();
      const result = editCreatorImage({ file, signal: controller.signal }).then(
        () => 'closed',
        (error) => error.message,
      );
      const started = Date.now();
      while (!doc.querySelector('dialog.creator-image-editor[open]') && Date.now() - started < 15000) {
        const settled = await Promise.race([result, new Promise((resolve) => globalThis.setTimeout(resolve, 100))]);
        if (settled) return settled;
      }
      const opened = Boolean(doc.querySelector('dialog.creator-image-editor[open]'));
      controller.abort();
      return opened ? 'opened:' + (await result) : 'not opened';
    });
    assert.equal(creatorEditor, 'opened:closed');
    await page.waitForFunction(
      (source) =>
        [...globalThis.document.querySelectorAll('.cs-editor .cs-el--image.is-selected img')].some(
          (image) => image.getAttribute('src')?.startsWith('/api/') && image.getAttribute('src') !== source,
        ),
      imageSource,
    );

    // Độ trong suốt của khung ảnh: thanh 40% lưu thành độ đậm 60%.
    await panel.getByRole('slider', { name: 'Độ trong suốt', exact: true }).fill('40');
    await page.waitForFunction(
      () =>
        globalThis.document.querySelector('.cs-editor .cs-el--image.is-selected .cs-photo')?.style.opacity === '0.6',
    );

    // Dán ảnh từ bộ nhớ tạm khi không chọn gì: thêm một khung ảnh mới mang ảnh vừa dán.
    const framesBefore = await studio.locator('.cs-editor .cs-el--image').count();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.evaluate(
      (bytes) => {
        const data = new globalThis.DataTransfer();
        data.items.add(new File([new Uint8Array(bytes)], 'clipboard.png', { type: 'image/png' }));
        globalThis.document.activeElement?.blur();
        globalThis.document.body.dispatchEvent(
          new globalThis.ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
        );
      },
      [...photo],
    );
    await page.waitForFunction(
      (count) =>
        globalThis.document.querySelectorAll('.cs-editor .cs-el--image').length === count + 1 &&
        [...globalThis.document.querySelectorAll('.cs-editor .cs-el--image img')].filter((image) =>
          image.getAttribute('src')?.startsWith('/api/'),
        ).length >= 2,
      framesBefore,
    );

    // Sticker vẽ tay dán lên thiệp rồi kéo bằng chuột.
    await openPanel('stickers', 'card-stickers');
    await panel.locator('[data-sticker-category="birthday"]').click();
    await panel.getByRole('button', { name: 'Bánh kem', exact: true }).click();
    const sticker = page.locator('.cs-editor .cs-el--sticker.is-selected');
    await sticker.waitFor();
    const before = await sticker.boundingBox();
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    await page.mouse.move(before.x + before.width / 2 + 60, before.y + before.height / 2 + 30, { steps: 6 });
    await page.mouse.up();
    await page.waitForFunction((x) => {
      const node = globalThis.document.querySelector('.cs-editor .cs-el--sticker.is-selected');
      return node && node.getBoundingClientRect().x > x + 20;
    }, before.x);
    await shot(page, 'card-studio-card-1440.png');

    await openPanel('stickers', 'card-stickers');
    const tiles = panel.locator('.cs-sticker-tile');
    const themeMenu = panel.getByRole('combobox', { name: 'Chủ đề', exact: true });
    const catalogResponse = await page.request.get(base + '/api/designs/studio-catalog?kind=sticker');
    assert.equal(catalogResponse.status(), 200);
    const { stickers: catalogStickers } = await catalogResponse.json();
    const cardStickers = catalogStickers.filter((item) => item.placements.includes('card'));
    const ids = (items) => items.map((item) => item.id).sort();
    const tileIds = () => tiles.evaluateAll((nodes) => nodes.map((node) => node.dataset.sticker).sort());
    assert(cardStickers.length >= 600, 'The expanded card sticker catalog is loaded');
    const stickerBack = panel.getByRole('button', { name: 'Về các chủ đề', exact: true });
    await stickerBack.click();
    await panel.locator('[data-recent-sticker="cake"]').waitFor();
    assert.equal(await themeMenu.count(), 0);
    const geometry = panel.getByRole('button', { name: 'Hình cơ bản', exact: true });
    const categoryArt = await geometry.locator('.cs-sticker').boundingBox();
    assert(categoryArt.width >= 60 && categoryArt.height >= 60, 'Category artwork is readable at desktop width');
    await geometry.press('Enter');
    assert.deepEqual(await tileIds(), ids(cardStickers.filter((item) => item.topics.includes('geometry'))));
    await stickerBack.click();
    assert(await geometry.evaluate((node) => node === node.ownerDocument.activeElement));
    await panel.getByRole('button', { name: 'Tất cả', exact: true }).click();
    assert.deepEqual(await tileIds(), ids(cardStickers));
    assert.equal(await themeMenu.inputValue(), 'all');
    assert.equal(await themeMenu.locator('option[value="cutout-lunar-new-year"]').count(), 0);
    assert.equal(await themeMenu.locator('option[value="cutout-tet-2027"]').count(), 1);
    assert.equal(await tiles.locator('image[href*="/vintage-stickers/"]').count(), 36);
    const christmasArt = tiles.locator('image[href*="/christmas-stickers/"]');
    const sourcePaths = () =>
      christmasArt.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')).sort());
    const allChristmas = await sourcePaths();
    assert.equal(allChristmas.length, 44);
    assert.equal(new Set(allChristmas).size, 44);
    const illustrations = tiles.locator('image[href*="/assets/card-studio/"]');
    await illustrations.evaluateAll((nodes) =>
      Promise.all(
        nodes.map(async (node) => {
          const image = new globalThis.Image();
          image.src = node.getAttribute('href');
          await image.decode();
        }),
      ),
    );
    const stickerThemes = [
      'cutout-butterflies',
      'cutout-cats',
      'cutout-party',
      'cutout-romance',
      'cutout-vietnam',
      'graduation',
      'birthday',
      'cutout-blue',
      'media-frames',
      'cutout-flowers',
    ];
    for (const theme of stickerThemes) {
      const expected = ids(cardStickers.filter((item) => item.topics.includes(theme)));
      assert(expected.length > 0, theme);
      await themeMenu.selectOption(theme);
      assert.deepEqual(await tileIds(), expected, theme);
    }
    await tiles.getByText('Hoa hướng dương', { exact: true }).click();
    await studio.locator('.cs-editor .cs-el.is-selected image[href$="/08-sunflower.webp"]').waitFor();
    await openPanel('stickers', 'card-stickers');
    for (const [filter, directory, count] of [
      ['y2k', 'chrome', 32],
      ['kawaii', 'sushi', 14],
      ['doodle', 'ink', 42],
      ['clay', 'clay', 2],
      ['letters', 'letters', 188],
      ['pop-art', 'comic', 16],
    ]) {
      await themeMenu.selectOption(filter);
      const sources = await tiles
        .locator('image[href*="/style-stickers/"]')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
      assert.equal(new Set(sources).size, count);
      assert(
        sources.every((src) => src.includes(`/style-stickers/${directory}/`)),
        filter,
      );
    }
    await tiles.getByText('WOW!', { exact: true }).click();
    const comicWow = 'image[href$="/comic-wow.png"]';
    await studio.locator('.cs-editor .cs-el.is-selected').locator(comicWow).waitFor();
    await openPanel('stickers', 'card-stickers');
    for (const theme of ['christmas', 'vintage']) {
      await themeMenu.selectOption(theme);
      assert.deepEqual(await sourcePaths(), allChristmas);
    }
    await tiles.getByText('Dây cờ Merry Christmas', { exact: true }).click();
    const bunting = 'image[href$="/christmas-merry-bunting.png"]';
    await studio.locator('.cs-editor .cs-el.is-selected').locator(bunting).waitFor();
    await openPanel('stickers', 'card-stickers');
    await tiles.getByText('Khung tim vàng', { exact: true }).click();
    const framePhoto = studio.locator('.cs-editor .cs-el.is-selected image[clip-path]');
    const frameInput = panel.locator('[data-frame-upload="card"]');
    const frameFile = { name: 'heart.png', mimeType: 'image/png', buffer: photo };
    assert.equal(await framePhoto.count(), 0);
    await frameInput.setInputFiles(frameFile);
    await framePhoto.waitFor();
    await panel.getByRole('button', { name: 'Để lòng khung trong suốt' }).click();
    await framePhoto.waitFor({ state: 'detached' });
    await frameInput.setInputFiles(frameFile);
    await framePhoto.waitFor();
    const heartPhotoId = (await framePhoto.getAttribute('href')).split('/').at(-1);
    await openPanel('stickers', 'card-stickers');
    await themeMenu.selectOption('media-frames');
    await tiles.and(panel.locator('[data-sticker="camera-blue-portrait"]')).click();
    const cameraFrame = studio.locator('.cs-editor .cs-el.is-selected .cs-sticker');
    await cameraFrame.locator('image[href$="/camera-blue-portrait.webp"]').waitFor();
    await panel.locator('[data-frame-upload="card"]').setInputFiles(frameFile);
    await cameraFrame.locator('image[clip-path]').waitFor();
    const cameraVideoInput = panel.locator('[data-frame-video-upload="card"]');
    const frameVideoEnabled = (await cameraVideoInput.count()) === 1;
    if (frameVideoEnabled) {
      await cameraVideoInput.setInputFiles({
        name: 'frame.webm',
        mimeType: 'video/webm',
        buffer: await localVideoFixture(),
      });
      await cameraFrame.locator('foreignObject[clip-path] video').waitFor({ state: 'attached' });
      assert.equal(await cameraFrame.locator('image[clip-path]').count(), 0);
    }
    await openPanel('stickers', 'card-stickers');
    await themeMenu.selectOption('all');
    await openPanel('stickers', 'envelope-stickers');
    await tiles.getByText('Bưu thiếp', { exact: true }).click();
    await themeMenu.selectOption('animated');
    const animatedEnvelope = catalogStickers.filter(
      (item) => item.placements.includes('envelope') && item.definition.animated,
    );
    assert(animatedEnvelope.length >= 60, 'The expanded animated envelope catalog is loaded');
    assert.deepEqual(await tileIds(), ids(animatedEnvelope));
    for (const item of animatedEnvelope) {
      const tile = tiles.and(panel.locator(`[data-sticker="${item.id}"]`));
      await tile.hover();
      assert(
        await tile
          .locator('.cs-sticker__moving')
          .last()
          .evaluate((node) => node.getAnimations().length > 0),
        item.id,
      );
    }
    await tiles.getByText('Bướm vỗ cánh', { exact: true }).click();
    const envelopeButterfly = panel.locator('.cs-layer').filter({ hasText: 'Bướm vỗ cánh' });
    const envelopeMotion = envelopeButterfly.getByRole('button', {
      name: vi['cardStudio.sticker.animate'],
      exact: true,
    });
    const envelopeFlip = envelopeButterfly.getByRole('button', {
      name: vi['cardStudio.sticker.flipX'],
      exact: true,
    });
    await envelopeMotion.click();
    assert.equal(await envelopeMotion.getAttribute('aria-pressed'), 'false');
    await envelopeFlip.click();
    assert.equal(await envelopeFlip.getAttribute('aria-pressed'), 'true');
    assert.equal(await envelopeMotion.getAttribute('aria-pressed'), 'false');
    await envelopeFlip.click();
    await envelopeMotion.click();
    const envelopeLoop = panel
      .locator('.cs-sticker-layer')
      .filter({ hasText: 'Bướm vỗ cánh' })
      .getByRole('combobox', { name: 'Vòng lặp' });
    await envelopeLoop.selectOption('infinite');
    assert.equal(await envelopeLoop.inputValue(), 'infinite');
    await tiles.getByText('Ảnh trượt ra', { exact: true }).click();
    await panel
      .locator('[data-print-upload="envelope"]')
      .setInputFiles({ name: 'envelope-photo.png', mimeType: 'image/png', buffer: photo });
    await panel.locator('.cs-camera-layer .cs-print-photos img').waitFor();
    await openPanel('stickers', 'card-stickers');
    await tiles.getByText('Chong chóng', { exact: true }).click();
    const pinwheel = studio.locator('.cs-editor .cs-el.is-selected .cs-sticker');
    await pinwheel.locator('.cs-sticker__moving').first().waitFor({ state: 'attached' });
    assert.equal(await pinwheel.getAttribute('data-motion'), 'pinwheel');
    const drift = await pinwheel.evaluate((svg) => {
      const rotor = [...svg.querySelectorAll('[data-part="rotor"]')];
      const pin = new globalThis.DOMPoint(50, 41);
      const fixed = pin.matrixTransform(svg.getScreenCTM());
      let max = 0;
      for (const group of rotor) {
        const [animation] = group.getAnimations();
        animation.pause();
        if (animation.effect.getTiming().duration !== 7000) throw new Error('Pinwheel timing');
        for (const ms of [0, 600, 1600, 3500, 5500, 7000]) {
          animation.currentTime = ms;
          const live = pin.matrixTransform(group.getScreenCTM());
          max = Math.max(max, Math.hypot(live.x - fixed.x, live.y - fixed.y));
        }
      }
      return max;
    });
    assert(drift < 0.1, `Pinwheel axle drifted ${drift} CSS pixels`);
    const loopMode = panel.getByRole('combobox', { name: 'Vòng lặp' });
    const loopCount = panel.getByRole('spinbutton', { name: 'Số lượt phát' });
    assert.equal(await loopMode.inputValue(), 'default');
    if (await loopMode.evaluate((select) => globalThis.getComputedStyle(select).appearance === 'base-select')) {
      await loopMode.focus();
      await page.keyboard.press('Space');
      await panel.locator('.cs-loop-settings select:open').waitFor();
      await page.keyboard.press('Escape');
      assert(
        await loopMode.evaluate((select) => select === select.ownerDocument.activeElement && !select.matches(':open')),
      );
    }
    await loopMode.selectOption('count');
    await loopCount.fill('5');
    await loopCount.press('Enter');
    assert.equal(
      await pinwheel
        .locator('[data-part="rotor"]')
        .last()
        .evaluate((node) => node.getAnimations()[0].effect.getTiming().iterations),
      5,
    );
    await loopMode.selectOption('default');
    assert.equal(
      await pinwheel
        .locator('[data-part="rotor"]')
        .last()
        .evaluate((node) => node.getAnimations()[0].effect.getTiming().iterations),
      1,
    );
    await loopMode.selectOption('count');
    await loopCount.fill('5');
    await loopCount.press('Enter');
    const motionToggle = panel.getByRole('switch', { name: 'Chuyển động nhẹ' });
    await motionToggle.press('Space');
    assert.equal(await pinwheel.getAttribute('data-motion'), null);
    await motionToggle.press('Space');
    await openPanel('stickers', 'card-stickers');
    await tiles.getByText('Ảnh trượt ra', { exact: true }).click();
    const printFiles = await Promise.all(
      ['#bb565d', '#89ad97', '#8d99bd'].map(async (background, index) => ({
        name: `frame-${index}.png`,
        mimeType: 'image/png',
        buffer: await sharp({ create: { width: 82, height: 48, channels: 3, background } })
          .png()
          .toBuffer(),
      })),
    );
    await panel.locator('[data-print-upload="card"]').setInputFiles(printFiles);
    const printList = panel.locator('.cs-print-photos');
    await printList.locator('img').nth(2).waitFor();
    const photoOrder = () =>
      printList.locator('img').evaluateAll((images) => images.map((image) => image.src.split('/').at(-1)));
    const uploaded = await photoOrder();
    await printList.getByRole('button', { name: 'Đưa ảnh 3 lên trước' }).click();
    const printOrder = [uploaded[0], uploaded[2], uploaded[1]];
    assert.deepEqual(await photoOrder(), printOrder);
    const camera = studio.locator('.cs-editor .cs-el.is-selected [data-motion="print"]');
    const exposure = await camera.evaluate((svg) => {
      const poses = [1200, 3600, 6000, 7800];
      const animations = svg.getAnimations({ subtree: true });
      animations.forEach((a) => a.pause());
      return poses.map((ms) => {
        animations.forEach((a) => {
          a.currentTime = ms;
        });
        return [...svg.querySelectorAll('.cs-print-frame')]
          .filter((node) => Number(globalThis.getComputedStyle(node).opacity) > 0.9)
          .map((node) => node.querySelector('image').getAttribute('href').split('/').at(-1));
      });
    });
    assert.deepEqual(
      exposure,
      [...printOrder, printOrder[2]].map((id) => [id]),
    );
    await loopMode.selectOption('infinite');
    const secondAlbum = await camera.evaluate((svg) => {
      const animations = svg.getAnimations({ subtree: true });
      for (const a of animations) {
        a.pause();
        a.currentTime = 8400;
      }
      return [...svg.querySelectorAll('.cs-print-frame')]
        .filter((el) => Number(globalThis.getComputedStyle(el).opacity) > 0.9)
        .map((el) => el.dataset.frame);
    });
    assert.deepEqual(secondAlbum, ['1']);
    await loopMode.selectOption('default');
    await openPanel('effects');
    const playback = studio.locator('.cs-env:is(.is-opening, .is-open)');
    await playback.waitFor();
    await studio.locator('.cs-env.is-open .cs-env__items.is-settled').waitFor();
    const openInsert = await studio.locator('.cs-env__items [data-item="card"]').elementHandle();
    await openPanel('envelope');
    assert.equal(await studio.locator('.cs-env.is-open').count(), 1);
    await openPanel('effects');
    assert.ok(await openInsert.evaluate((item) => item.isConnected && item.closest('.cs-env.is-open') !== null));
    await openInsert.dispose();
    const openingPicker = panel.locator('.cs-choice-menu');
    const backgroundPicker = panel.getByRole('group', { name: 'Hiệu ứng nền', exact: true });
    const fallingPetals = backgroundPicker.getByRole('checkbox', { name: /Cánh hoa rơi/ });
    const fireflies = backgroundPicker.getByRole('checkbox', { name: /Đom đóm/ });
    const clearBackground = panel.getByRole('button', { name: 'Bỏ chọn tất cả' });
    const openingTrigger = openingPicker.locator('.cs-choice-menu__trigger');
    const openingList = openingPicker.locator('.cs-choice-menu__list');
    const shownOpening = openingPicker.locator('.cs-choice-menu__current .cs-choice__label');
    const chooseOpening = async (kind) => {
      await openMenu('Hiệu ứng mở thiệp');
      await openingPicker.locator(`[role="radio"][data-value="${kind}"]`).check();
      assert(await openingList.isVisible());
    };
    const previewEffect = panel.getByRole('button', { name: 'Phát lại hiệu ứng' });
    assert(await openingList.isHidden());
    assert(await backgroundPicker.isVisible());
    const backgroundOptions = backgroundPicker.getByRole('checkbox');
    assert(
      await backgroundOptions.evaluateAll((items) =>
        items.every(
          (item) => item.querySelector('.cs-effect-thumbnail > :is(svg, img)') && !item.querySelector(':scope > svg'),
        ),
      ),
    );
    assert(await previewEffect.isVisible());
    const effectRows = () =>
      panel
        .locator('.cs-effects .cs-field')
        .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().toJSON()));
    const closedRows = await effectRows();
    await openingTrigger.press('ArrowDown');
    assert.deepEqual(await effectRows(), closedRows);
    const petals = openingPicker.locator('[role="radio"][data-value="petals"]');
    const thumbnail = (option) => option.locator('.cs-effect-thumbnail').evaluate((node) => node.outerHTML);
    for (const kind of ['confetti', 'sparkles', 'snow', 'hearts']) {
      const selector = `[data-value="${kind}"]`;
      assert.equal(await thumbnail(openingList.locator(selector)), await thumbnail(backgroundPicker.locator(selector)));
    }
    await petals.press('Enter');
    assert(await openingList.isVisible());
    assert.equal(await petals.evaluate((node) => node === node.ownerDocument.activeElement), true);
    await petals.press('Escape');
    assert(await openingList.isHidden());
    assert.equal(await openingTrigger.evaluate((node) => node === node.ownerDocument.activeElement), true);
    assert.equal(await shownOpening.textContent(), 'Hoa bung thẳng');
    assert.equal(await thumbnail(openingTrigger), await thumbnail(petals));
    assert.notEqual(await thumbnail(openingTrigger), await thumbnail(fallingPetals));
    assert.notEqual(await thumbnail(openingList.locator('[data-value="fireflies"]')), await thumbnail(fireflies));
    const beforeBackground = await effectRows();
    await fallingPetals.check();
    await fireflies.check();
    assert.deepEqual(await effectRows(), beforeBackground);
    await fallingPetals.uncheck();
    assert(await fireflies.isChecked());
    const checkmark = (item) => item.evaluate((node) => globalThis.getComputedStyle(node, '::after').content);
    assert.equal(await checkmark(fallingPetals), 'none');
    assert.match(await checkmark(fireflies), /✓/);
    await clearBackground.click();
    assert.equal(await backgroundPicker.getByRole('checkbox', { checked: true }).count(), 0);
    assert.equal(await shownOpening.textContent(), 'Hoa bung thẳng');
    await fallingPetals.check();
    const firstPetal = await studio.locator('.cs-ambient__particle[data-effect="petals"]').first().elementHandle();
    const petalCount = () => studio.locator('.cs-ambient__particle[data-effect="petals"]').count();
    const singleCount = await petalCount();
    const shadows = backgroundPicker.locator('[data-value="leaf-shadows"]');
    await shadows.check();
    await fireflies.check();
    assert.equal(await petalCount(), singleCount);
    await shadows.uncheck();
    assert(
      await firstPetal.evaluate((node) => node.isConnected),
      'Adding a background must keep the current animation running',
    );
    await firstPetal.dispose();
    await studio.locator('.cs-ambient-toggle').click();
    await clearBackground.click();
    await fallingPetals.check();
    assert.equal(await studio.locator('.cs-ambient-toggle').getAttribute('aria-pressed'), 'true');
    await fireflies.check();
    await chooseOpening('petals-spiral');
    assert.equal(await petals.getAttribute('aria-checked'), 'false');
    assert(await fallingPetals.isChecked());
    assert(await fireflies.isChecked());
    await chooseOpening('petals');
    const bloom = studio.locator('.cs-flower-bloom');
    await bloom.waitFor();
    await page.waitForFunction(() => {
      const canvas = globalThis.document.querySelector('.cs-flower-bloom');
      return (
        canvas &&
        canvas
          .getContext('2d')
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((channel, index) => index % 4 === 3 && channel > 0)
      );
    });
    assert.equal(await bloom.evaluate((node) => globalThis.getComputedStyle(node).pointerEvents), 'none');
    const trailingPetal = studio.locator('.cs-ambient__particle[data-effect="petals"] img').first();
    await trailingPetal.waitFor();
    assert(
      await trailingPetal.evaluate(async (image) => {
        await image.decode();
        return image.naturalWidth > 0;
      }),
    );
    await bloom.waitFor({ state: 'detached' });
    await chooseOpening('petals-spiral');
    assert.equal(await shownOpening.textContent(), 'Hoa xoáy ốc');
    await studio.locator('.cs-flower-bloom[data-effect="petals-spiral"]').waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await bloom.waitFor({ state: 'detached' });
    await previewEffect.click();
    await studio.locator('.cs-env.is-open').waitFor();
    assert.equal(await bloom.count(), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const flap = await studio.locator('.cs-env__flap').elementHandle();
    const printedCard = await studio.locator('.cs-insert--card .cs-card').elementHandle();
    await chooseOpening('rise-spin');
    await checkEnvelopeRiseSpin(studio);
    assert(await flap.evaluate((node) => node.isConnected), 'Choosing an opening keeps the existing envelope');
    assert(await printedCard.evaluate((node) => node.isConnected), 'Choosing an opening keeps the printed card');
    await studio.locator('.cs-ambient__particle[data-effect="petals"]').first().waitFor();
    assert(await openingList.isVisible());
    const scrollBeforeReplay = await openingList.evaluate((list) => list.scrollTop);
    await openingPicker.locator('[role="radio"][data-value="rise-spin"]').click();
    await checkEnvelopeRiseSpin(studio);
    assert(await openingList.isVisible());
    assert.equal(await openingList.evaluate((list) => list.scrollTop), scrollBeforeReplay);
    await openingTrigger.click();
    assert(await openingList.isHidden());
    assert(await flap.evaluate((node) => node.isConnected), 'Replaying an opening keeps the existing envelope');
    assert(await printedCard.evaluate((node) => node.isConnected), 'Replaying keeps the printed card');
    await flap.dispose();
    await printedCard.dispose();
    // Bấm vào sticker trên bì ngay trong bảng Hiệu ứng. Lần đầu chỉ chọn, lần thứ hai mở.
    const decal = studio.locator('.cs-env__sticker[data-element-id]:visible').last();
    const decalBox = await decal.boundingBox();
    const decalX = decalBox.x + decalBox.width / 2;
    const decalY = decalBox.y + decalBox.height / 2;
    await page.mouse.click(decalX, decalY);
    assert.equal(await studio.locator('.cs-env__sticker.is-selected').count(), 1);
    assert.equal(await playback.count(), 0);
    await page.mouse.click(decalX, decalY);
    await studio.locator('.cs-env.is-open .cs-env__items.is-settled').waitFor();
    const envelopeCard = studio.locator('.cs-env__items [data-item="card"]');
    const cardViewer = studio.locator('.cs-viewer:not([hidden])');
    const closeCanvas = studio.getByRole('button', { name: 'Đóng lại', exact: true });
    await clickExposed(envelopeCard, page);
    assert(await studio.locator('.cs-edit-insert').isVisible());
    assert.equal(await cardViewer.count(), 0);
    assert.equal(await studio.getAttribute('data-tab'), 'effects');
    await closeCanvas.click();
    await studio.locator('.cs-env.is-open').waitFor({ state: 'detached' });
    assert(await studio.locator('.cs-edit-insert').isHidden());
    assert.equal(await studio.locator('.cs-env.is-open').count(), 0);
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    assert.equal((await read()).document.cardStudio.openEffect.kind, 'rise-spin');
    // Thu phóng phong thư: chỉ phong thư đổi cỡ; hiệu ứng nền phủ đúng khung đang thấy và nút Nhạc/Hiệu ứng neo góc trên phải, kể cả khi cuộn.
    const envelopeFrame = () =>
      page.evaluate(() => {
        const doc = globalThis.document;
        const view = doc.querySelector('.cs-canvas__view').getBoundingClientRect();
        const ambient = doc.querySelector('.cs-canvas__envelope .cs-experience > .cs-ambient').getBoundingClientRect();
        const corner = doc
          .querySelector('.cs-canvas__envelope .cs-experience > .cs-experience__corner')
          .getBoundingClientRect();
        const envelope = doc.querySelector('.cs-canvas__envelope .cs-env').getBoundingClientRect();
        return {
          ambient: [
            ambient.x - view.x,
            ambient.y - view.y,
            ambient.width - view.width,
            ambient.height - view.height,
          ].map(Math.round),
          corner: [view.right - corner.right, corner.top - view.top].map(Math.round),
          envelope: envelope.width,
        };
      });
    const fitFrame = await envelopeFrame();
    // Mức preset đầu tiên là mức phóng to nhất.
    for (const kind of ['preset', 'fit']) {
      await zoomValue.click();
      await studio.locator(`.cs-zoom__option[data-kind="${kind}"]`).first().click();
      if (kind === 'preset') {
        await studio.locator('.cs-canvas__view').evaluate((view) => view.scrollTo(view.scrollWidth, view.scrollHeight));
      }
      // Chỉ chờ chuyển động của phong thư và các khung bọc nó (cảnh đổi đệm trên 520ms).
      // Hạt hiệu ứng nền được tạo mới liên tục bằng animation có thời lượng hữu hạn nên không thể chờ chúng dừng.
      await studio.locator('.cs-canvas__envelope .cs-env').evaluate(async (node) => {
        const view = node.ownerDocument.defaultView;
        await new Promise((resolve) => view.requestAnimationFrame(() => view.requestAnimationFrame(resolve)));
        const settling = node.ownerDocument
          .getAnimations()
          .filter(
            (animation) =>
              animation.effect?.target?.contains?.(node) &&
              Number.isFinite(animation.effect.getComputedTiming().endTime),
          );
        await Promise.all(settling.map((animation) => animation.finished.catch(() => {})));
      });
      const frame = await envelopeFrame();
      assert(
        frame.ambient.every((gap) => Math.abs(gap) <= 3),
        `Hiệu ứng nền phải phủ đúng khung phong thư (${kind}): ${frame.ambient}`,
      );
      assert.deepEqual(frame.corner, fitFrame.corner, `Nút Nhạc/Hiệu ứng phải giữ góc trên phải (${kind})`);
      if (kind === 'preset') assert(frame.envelope > fitFrame.envelope * 1.5, 'Phong thư vẫn phóng to');
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await previewEffect.click();
    await studio.locator('.cs-env-stage[data-envelope-pose="resting"]').waitFor();
    assert.equal(await studio.locator('.cs-env-stage[data-envelope-pose="moving"]').count(), 0);
    assert.equal(await studio.locator('.cs-env__impact').count(), 0);
    assert.equal(await studio.locator('.cs-env.is-open').count(), 0);
    await openPanel('envelope');
    await studio.locator('.cs-env__seal').press('Enter');
    await studio.locator('.cs-env.is-open .cs-env__items.is-settled').waitFor();
    await envelopeCard.press('Enter');
    assert.notEqual(await studio.getAttribute('data-view'), 'envelope');
    await closeCanvas.click();
    assert.equal(await studio.getAttribute('data-view'), 'envelope');
    assert.equal(await studio.locator('.cs-env.is-open').count(), 0);
    await openPanel('effects');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.equal(await openingPicker.locator('[data-value="gatefold"], [data-value="tear-strip"]').count(), 0);
    await chooseOpening('paper-popup');
    await checkPocketPopup(studio);
    for (const kind of [
      'silk-ribbons',
      'soap-bubbles',
      'fireflies',
      'music-notes',
      'cap-toss',
      'wedding-rings',
      'star-fountains',
    ]) {
      await chooseOpening(kind);
      if (kind === 'wedding-rings') {
        const pair = studio.locator('.cs-env .cs-ring-pair');
        await pair.waitFor();
        const photo = pair.locator('img');
        const thumbnail = openingTrigger.locator('img');
        assert.equal(await photo.getAttribute('src'), await thumbnail.getAttribute('src'));
        assert(
          await photo.evaluate(async (image) => {
            await image.decode();
            return image.naturalWidth >= 400;
          }),
        );
        assert.equal(await pair.locator('.cs-ring-sweep').evaluate((node) => node.getAnimations().length), 1);
        await pair.waitFor({ state: 'detached' });
        continue;
      }
      const particle = studio.locator(`.cs-paper-surprise[data-effect="${kind}"] svg`).first();
      await particle.waitFor();
      assert(await particle.evaluate((node) => node.getAnimations()[0].effect.getKeyframes().length >= 3), kind);
      if (kind === 'star-fountains') {
        const jets = await particle.evaluate((node) =>
          [...node.parentElement.children].slice(0, 2).map((star) => {
            const effect = star.getAnimations()[0].effect;
            return [effect.getTiming().delay, effect.getKeyframes().length];
          }),
        );
        assert.equal(jets.length, 2);
        assert.deepEqual(jets[0], jets[1]);
        assert(jets[0][1] > 10);
      }
      if (kind === 'fireflies') {
        const ambience = studio.locator('.cs-ambient[data-effect~=fireflies][data-effect~=petals]');
        const toggle = studio.locator('.cs-ambient-toggle');
        await ambience.locator('.cs-ambient__particle').first().waitFor();
        await toggle.click();
        assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
        assert.equal(
          await ambience
            .locator('.cs-ambient__particle')
            .first()
            .evaluate((node) => globalThis.getComputedStyle(node).animationPlayState),
          'paused',
        );
      }
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await studio.locator('.cs-paper-surprise').waitFor({ state: 'detached' });
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Tên và nội dung được tự lưu lên máy chủ sau khi chỉnh, kể cả khi người dùng không gửi thiệp.
    const draftTitle = toolbar.locator('.editor-title');
    await draftTitle.fill('Thiệp dành cho Minh Anh');
    await draftTitle.blur();
    await page.locator('.editor-save-status[data-tone="saved"]').filter({ hasText: 'Đã lưu' }).waitFor();
    const saved = await read();
    assert.equal(saved.title, 'Thiệp dành cho Minh Anh');
    await page.reload();
    assert.equal(await draftTitle.inputValue(), saved.title);
    const savedBunting = saved.document.cardStudio.card.elements.find(
      (el) => el.props.sticker === 'christmas-merry-bunting',
    );
    assert(savedBunting.width > savedBunting.height);
    assert(saved.document.cardStudio.card.elements.some((el) => el.props.sticker === 'comic-wow'));
    assert.deepEqual(
      saved.document.cardStudio.card.elements.find((el) => el.props.sticker === 'gilt-heart-frame').props.photoAssetIds,
      [heartPhotoId],
    );
    assert.equal(saved.document.cardStudio.templateId, 'y2k-starlight');
    assert.equal(saved.document.cardStudio.envelope.color, '#1f2a44');
    assert.equal(saved.document.bindings.recipientName.value, 'Minh Anh');
    assert(saved.document.cardStudio.card.elements.some((element) => element.props.sticker === 'cake'));
    assert(
      saved.document.cardStudio.card.elements.some(
        (element) => element.props.sticker === 'pinwheel' && element.props.animate,
      ),
    );
    assert.equal(
      saved.document.cardStudio.card.elements.find((element) => element.props.sticker === 'pinwheel').props.loopCount,
      5,
    );
    assert.equal(
      saved.document.cardStudio.envelope.stickers.find((element) => element.props.sticker === 'butterfly').props
        .loopCount,
      'infinite',
    );
    assert(
      !Object.hasOwn(
        saved.document.cardStudio.card.elements.find((element) => element.props.sticker === 'instant-print').props,
        'loopCount',
      ),
    );
    assert.deepEqual(
      saved.document.cardStudio.card.elements.find((element) => element.props.sticker === 'instant-print').props
        .photoAssetIds,
      printOrder,
    );
    assert(saved.document.cardStudio.envelope.stickers.some((element) => element.props.sticker === 'postcard'));
    assert(
      saved.document.cardStudio.envelope.stickers.some(
        (element) => element.props.sticker === 'butterfly' && element.props.animate,
      ),
    );
    assert.equal(saved.document.cardStudio.openEffect.kind, 'star-fountains');
    assert(saved.document.cardStudio.backgroundEffect.kinds.includes('petals'));
    assert(saved.document.cardStudio.backgroundEffect.kinds.includes('fireflies'));

    // Màn nhỏ vẫn có Xem trước/Gửi, và thu gọn bảng để lấy thêm chỗ cho thiệp.
    for (const width of [390, 375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      await openPanel('stickers', 'card-stickers');
      const picker = panel.getByRole('combobox', { name: 'Thành phần', exact: true });
      await picker.selectOption('card-stickers');
      if (await stickerBack.isVisible()) await stickerBack.click();
      assert((await picker.boundingBox()).height >= 44);
      assert(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
      // Nút tải sticker riêng chỉ dành cho Admin (kích thước chạm kiểm ở admin-studio.mjs).
      assert.equal(await panel.getByRole('button', { name: /Tải sticker vào thiệp/ }).count(), 0);
      const stickerGeometry = await panel.locator('.cs-sticker-categories').evaluate(async (grid) => {
        await grid.ownerDocument.fonts.ready;
        const body = grid.closest('.cs-panel__body');
        const { top, bottom } = body.getBoundingClientRect();
        const firstRow = [...grid.children].slice(0, 3).map((tile) => {
          const box = tile.getBoundingClientRect();
          return { top: box.top, bottom: box.bottom, height: box.height };
        });
        return { top, bottom, firstRow, scrollTop: body.scrollTop, overflow: body.scrollWidth - body.clientWidth };
      });
      const { top, bottom, firstRow, scrollTop, overflow } = stickerGeometry;
      assert(
        scrollTop === 0 &&
          overflow <= 1 &&
          firstRow.length === 3 &&
          firstRow.every((tile) => tile.height >= 44 && tile.top >= top - 1 && tile.bottom <= bottom + 1),
        'First sticker row is visible without scrolling at ' + width + 'px: ' + JSON.stringify(stickerGeometry),
      );
      if (width === 390) await shot(page, 'studio-enclosed-sticker-mobile.png');
      await openPanel('envelope');
      await tab('design').locator('.cs-rail__label').waitFor();
      const envelopePicker = panel.getByRole('combobox', { name: 'Thiết kế', exact: true });
      assert(
        await envelopePicker.evaluate((control) => {
          const style = globalThis.getComputedStyle(control);
          return (
            control.getBoundingClientRect().height >= 44 &&
            (style.appearance !== 'base-select' ||
              (style.display === 'flex' && style.alignItems === 'center' && style.flexDirection === 'row'))
          );
        }),
        'Tên mục và mũi tên chọn phong thư cùng hàng ở ' + width + 'px',
      );
      const mobilePanelBox = await panel.boundingBox();
      const mobileRailBox = await rail.boundingBox();
      assert(mobileRailBox.height <= 64, 'Mobile tools fit on one row');
      // Tám mục nằm một hàng; thiếu chỗ thì lướt ngang, mục đang mở luôn nằm trọn trong khung nhìn.
      assert.equal(await rail.evaluate((node) => globalThis.getComputedStyle(node).overflowX), 'auto');
      const activeBox = await tab('design').boundingBox();
      assert(
        activeBox.width >= 44 &&
          activeBox.x >= mobileRailBox.x - 1 &&
          activeBox.x + activeBox.width <= mobileRailBox.x + mobileRailBox.width + 1,
        'Mục đang mở nằm trọn trên thanh mobile',
      );
      assert(
        Math.abs(mobileRailBox.y - mobilePanelBox.y - mobilePanelBox.height) < 1,
        'Bảng chỉnh sửa liền với thanh công cụ trên mobile',
      );
      const settings = studio.locator('#card-studio-settings');
      const toggle = studio.locator('.cs-panel__toggle');
      const stage = studio.locator('.cs-canvas__view');
      const initial = await stage.boundingBox();
      assert(initial && initial.height > 120);
      await checkMobileTools(studio);
      assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
      for (const name of ['preview', 'publish']) {
        const box = await action(name).boundingBox();
        assert(box && box.width >= 44 && box.height >= 44 && box.x + box.width <= width, name);
      }
      const brandBox = await toolbar.locator('.brand').boundingBox();
      const undo = await action('undo').boundingBox();
      const redo = await action('redo').boundingBox();
      assert(
        brandBox && undo && redo && brandBox.x + brandBox.width < undo.x && redo.x + redo.width <= width,
        `Các nút không chồng lên nhau ở ${width}px`,
      );
      const titleBox = await draftTitle.boundingBox();
      const saveState = await studio.locator('.editor-save-status').boundingBox();
      assert(titleBox && titleBox.width >= 96 && saveState && saveState.y >= titleBox.y + titleBox.height);
      const previewBox = await action('preview').boundingBox();
      assert(
        saveState.y + saveState.height <= previewBox.y || saveState.x + saveState.width < previewBox.x,
        'Trạng thái lưu nằm trên hoặc bên trái nút Xem trước',
      );
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      await settings.waitFor({ state: 'hidden' });
      assert((await stage.boundingBox()).height > initial.height + 40);
      await view('envelope').click();
      assert.equal(await view('envelope').getAttribute('aria-current'), 'page');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      if (width === 390) await shot(page, 'studio-workspace-mobile-collapsed.png');
      await tab('design').click();
      await settings.waitFor();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      if (width === 390) await shot(page, 'studio-workspace-mobile.png');
    }
    const home = await context.newPage();
    try {
      await home.goto(base + '/');
      await selectHeaderLocale(home, 'en');
      await studio.getByRole('button', { name: 'Collapse editor panel' }).waitFor();
      assert.equal(await tab('design').getAttribute('title'), 'Design');
      await studio.getByRole('button', { name: 'Preview', exact: true }).waitFor();
      await selectHeaderLocale(home, 'vi');
      await studio.getByRole('button', { name: 'Thu gọn bảng chỉnh sửa' }).waitFor();
    } finally {
      await home.close();
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // Vật phẩm kèm theo có cấu hình riêng và giữ nguyên sau tự lưu.
    await openPanel('items', 'photos');
    const logo = new URL('../../web/assets/momevia-brand.webp', import.meta.url);
    const portrait = await sharp(await readFile(logo))
      .resize(192, 288, { fit: 'cover' })
      .png()
      .toBuffer();
    await panel
      .locator('[data-packet-upload="photo"]')
      .setInputFiles({ name: 'memory.png', mimeType: 'image/png', buffer: portrait });
    await panel.getByText('Đã kèm ảnh.', { exact: true }).waitFor();
    // Ảnh có thêm nút chụp selfie; không còn khung hay chú thích.
    await panel.getByRole('button', { name: 'Chụp selfie', exact: true }).waitFor();
    assert.equal(
      await panel.getByRole('textbox', { name: 'Chú thích cho từng ảnh (mỗi dòng một ảnh)', exact: true }).inputValue(),
      '',
    );
    await openPanel('items', 'sound');
    await panel.locator('[data-value="music-wintery"]').click();
    await panel.locator('[data-value="music-wintery"][aria-checked="true"]').waitFor();
    await action('preview').click();
    const musicPreview = page.getByRole('dialog').filter({ has: page.locator('.cs-player') });
    await musicPreview.locator('.cs-env__seal').click();
    const musicItem = musicPreview.locator('.cs-env__items.is-risen [data-item="record"]');
    await musicItem.waitFor();
    await musicItem.evaluate(async (node) => {
      await Promise.allSettled(node.getAnimations().map((animation) => animation.finished));
    });
    await clickExposed(musicItem, page);
    await musicPreview.getByRole('button', { name: 'Tạm dừng' }).waitFor();
    assert.match(await musicPreview.locator('audio').getAttribute('src'), /music-wintery\.mp3/);
    await musicPreview.locator('.cs-viewer__back').click();
    // Khi còn hiệu ứng thu vật phẩm, khung xem vẫn bắt Escape.
    await musicPreview.locator('.cs-viewer').waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await musicPreview.waitFor({ state: 'detached' });
    const wav = Buffer.from(encodeWav(Float32Array.from({ length: 88200 }, (_, i) => 0.12 * Math.sin(i * 0.063))));
    await panel
      .locator('[data-packet-upload="record"]')
      .setInputFiles({ name: 'recording.wav', mimeType: 'audio/wav', buffer: wav });
    await panel.getByText('Đã kèm âm thanh của bạn.').waitFor();
    const recordTitle = 'Bài của tụi mình';
    const recordSaved = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/designs/designs/${designId}/save`) &&
        response.request().postDataJSON().document.cardStudio.items.record?.title === recordTitle,
    );
    await panel.getByRole('textbox', { name: 'Tiêu đề', exact: true }).fill(recordTitle);
    const recordAck = await recordSaved;
    assert.equal(recordAck.status(), 200, await recordAck.text());
    await page.locator('.editor-save-status[data-tone="saved"]').waitFor();
    assert.equal((await read()).document.cardStudio.items.record.title, recordTitle);
    await seedItems({
      sticker: { kind: 'sticker', stickerId: 'cake' },
      decor: { kind: 'decor', stickers: [{ id: 'decorpine1', stickerId: 'pine', effect: 'shake' }] },
    });
    await openPanel('items', 'stickers');
    await panel.getByRole('button', { name: 'Tất cả', exact: true }).click();
    const pine = panel.getByRole('button', { name: 'Cây thông', exact: true });
    await pine.click();
    assert.equal(await pine.getAttribute('aria-pressed'), 'true');
    await panel.locator('.cs-enclosed-sticker').getByText('Cây thông', { exact: true }).waitFor();
    const enclosed = panel.locator('[data-enclosed-sticker-key]');
    assert.equal(await enclosed.count(), 2);
    const pineKey = await enclosed.last().getAttribute('data-enclosed-sticker-key');
    const stickerNote = panel.getByRole('textbox', { name: 'Ghi chú cho người nhận' });
    await stickerNote.fill('Ghi chú cây thông');
    await enclosed.first().click();
    assert.equal(await stickerNote.inputValue(), '');
    await enclosed.last().click();
    assert.equal(await stickerNote.inputValue(), 'Ghi chú cây thông');
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    const withBoth = (await read()).document.cardStudio.items;
    assert.equal(withBoth.sticker.stickerId, 'cake');
    assert.equal(withBoth[pineKey].stickerId, 'pine');
    assert.equal(withBoth[pineKey].note, 'Ghi chú cây thông');
    // Xóa riêng sticker mới để tiếp tục thử đổi lớp với bộ vật phẩm gốc.
    await panel.locator('.cs-enclosed-sticker .cs-icon-button').click();
    await studio.locator('.cs-env__items [data-item^="sticker:"]').waitFor({ state: 'detached' });
    await panel.locator('.cs-subnav').scrollIntoViewIfNeeded();
    await shot(page, 'studio-enclosed-sticker-desktop.png');
    // Trang trí: hình dán trong phong thư khi mở, chạm vào thì rung nhẹ hoặc phát sáng.
    await openPanel('items', 'decor');
    // Tìm hình dán không cần gõ dấu.
    await panel.getByRole('searchbox', { name: 'Tìm hình dán…' }).fill('cay thong');
    const found = await panel.locator('.cs-sticker-tile__name').allTextContents();
    assert(found.length > 0 && found.every((name) => /cây thông/iu.test(name)), found.join(', '));
    await panel.locator('.cs-decor-row select').selectOption('glow');
    await page.locator('.editor-save-status[data-tone="saved"]').waitFor();
    const attachments = (await read()).document;
    assert.equal(attachments.cardStudio.items.sticker.stickerId, 'cake');
    assert.equal(attachments.cardStudio.items[pineKey], undefined);
    assert.deepEqual(
      attachments.cardStudio.items.decor.stickers.map((entry) => [entry.stickerId, entry.effect]),
      [['pine', 'glow']],
    );
    assert.equal(attachments.cardStudio.items.record.title, recordTitle);
    assert(
      attachments.assets.some(
        (asset) => asset.kind === 'audio' && asset.assetId === attachments.cardStudio.items.record.assetId,
      ),
    );
    assert(
      attachments.assets.some(
        (asset) => asset.kind === 'image' && asset.assetId === attachments.cardStudio.items.photo.assetId,
      ),
    );
    const phone = await browser.newContext({
      storageState: await context.storageState(),
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    try {
      const touchPage = await phone.newPage();
      await touchPage.goto(page.url());
      const touchStudio = touchPage.locator('.cs-studio');
      await touchStudio.locator('.cs-env').tap({ position: { x: 18, y: 24 } });
      const touchRecord = touchStudio.locator('.cs-env__items.is-risen [data-item="record"]');
      await touchRecord.waitFor();
      await clickExposed(touchRecord, touchPage, { touch: true });
      await touchStudio.locator('.cs-viewer:not([hidden]) audio').waitFor({ state: 'attached' });
      await touchStudio.locator('.cs-viewer__back').tap();
      await touchStudio.locator('.cs-viewer').waitFor({ state: 'hidden' });
    } finally {
      await phone.close();
    }
    // Sắp xếp: danh sách đọc từ trên cùng xuống; đưa hình trang trí xuống dưới cùng, thứ tự được lưu và áp vào phong thư.
    await openPanel('items', 'items');
    const orderRows = () =>
      panel.locator('.cs-item-order__row').evaluateAll((rows) => rows.map((row) => row.dataset.itemKey.split(':')[0]));
    assert.deepEqual(await orderRows(), ['decor', 'photo', 'record', 'sticker', 'card']);
    const decorRow = panel.locator('.cs-item-order__row[data-item-key^="decor:"]');
    assert(await decorRow.getByRole('button', { name: 'Đưa Cây thông lên trước' }).isDisabled());
    for (let step = 0; step < 4; step++) await decorRow.getByRole('button', { name: 'Đưa Cây thông ra sau' }).click();
    assert.deepEqual(await orderRows(), ['photo', 'record', 'sticker', 'card', 'decor']);
    assert.equal(
      await studio.locator('.cs-canvas__envelope [data-item^="decor:"]').evaluate((node) => node.style.zIndex),
      '1',
    );
    let layered;
    for (let attempt = 0; attempt < 40 && !layered; attempt++) {
      const items = (await read()).document.cardStudio.items;
      if (items.decor.stickers[0].layer === 1) layered = items;
      else await page.waitForTimeout(250);
    }
    assert(layered, 'Thứ tự lớp chưa được lưu.');
    assert.deepEqual(
      [layered.card.layer, layered.sticker.layer, layered.record.layer, layered.photo.layer],
      [2, 3, 4, 5],
    );
    // Kéo-thả bằng chuột: kéo dòng trên cùng (Ảnh) xuống cuối danh sách.
    const rowBox = (index) => panel.locator('.cs-item-order__row').nth(index).boundingBox();
    const [top, bottom] = [await rowBox(0), await rowBox(4)];
    await page.mouse.move(top.x + 80, top.y + top.height / 2);
    await page.mouse.down();
    for (let step = 1; step <= 10; step++)
      await page.mouse.move(top.x + 80, top.y + top.height / 2 + ((bottom.y + bottom.height - top.y) * step) / 10);
    await page.mouse.up();
    assert.deepEqual(await orderRows(), ['record', 'sticker', 'card', 'decor', 'photo']);
    // Kéo bắt đầu trên tên vật phẩm: thả ra không mở bảng sửa.
    assert.equal(await studio.getAttribute('data-tab'), 'items');
    let dragged = false;
    for (let attempt = 0; attempt < 40 && !dragged; attempt++) {
      dragged = (await read()).document.cardStudio.items.photo.layer === 1;
      if (!dragged) await page.waitForTimeout(250);
    }
    assert(dragged, 'Thứ tự sau khi kéo-thả chưa được lưu.');
    // Khôi phục thứ tự ban đầu trước ca người nhận chạm vào từng vật phẩm.
    for (let step = 0; step < 5; step++) await action('undo').click();
    assert.deepEqual(await orderRows(), ['decor', 'photo', 'record', 'sticker', 'card']);
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    // Bấm tên vật phẩm trong Đang kèm: mở bảng sửa vật phẩm đó.
    await panel.locator('.cs-item-order__row[data-item-key="photo"] .cs-item-order__open').click();
    assert.equal(await studio.getAttribute('data-tab'), 'photos');
    await openPanel('envelope');

    // Studio mở lại được khi đóng trong lúc animation đang chạy.
    const openExample = studio.getByRole('button', { name: 'Mở thư', exact: true });
    const closeExample = studio.getByRole('button', { name: 'Đóng lại', exact: true });
    if (await studio.locator('.cs-env.is-open').isVisible()) await closeExample.click();
    await studio.locator('.cs-insert--record').waitFor({ state: 'hidden' });
    await openExample.click();
    await closeExample.click();
    await studio.locator('.cs-insert--record').waitFor({ state: 'hidden' });
    await openExample.click();
    for (const selector of ['.cs-env__flap-in .cs-env__close-edge', '.cs-item__close-edge']) {
      const openEdge = studio.locator(`.cs-env-stage[data-close-on-edge] ${selector}`);
      await openEdge.waitFor();
      const edgePoint = await openEdge.evaluate((node) => {
        const box = node.getBoundingClientRect();
        for (const y of [0.02, 0.05, 0.3, 0.55, 0.7, 0.85])
          for (const x of [0.015, 0.985, 0.15, 0.85, 0.22, 0.78, 0.5]) {
            const point = { x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y) };
            if (node.ownerDocument.elementFromPoint(point.x, point.y) === node) return point;
          }
        return null;
      });
      assert(edgePoint, `Mép vẫn nhận thao tác bấm (${selector})`);
      await page.mouse.click(edgePoint.x, edgePoint.y);
      await studio.locator('.cs-env.is-open').waitFor({ state: 'detached' });
      assert.equal(
        await studio
          .locator('.cs-env__flap')
          .evaluate((node) => new globalThis.DOMMatrix(globalThis.getComputedStyle(node).transform).m22),
        1,
      );
      await openExample.click();
    }
    const studioInserts = studio.locator('.cs-env__items.is-risen');
    await studioInserts.locator('[data-item="photo"] img').waitFor();
    assert.equal(await studioInserts.locator('.cs-item').count(), 5);
    await assertInsertScale(studioInserts);
    await studioInserts.evaluate(async (node) => {
      await Promise.allSettled(node.getAnimations({ subtree: true }).map((animation) => animation.finished));
    });
    const movablePhoto = studioInserts.locator('[data-item="photo"]');
    const photoGrip = await exposedPoint(movablePhoto);
    await page.mouse.move(photoGrip.x, photoGrip.y);
    await page.mouse.down();
    await page.mouse.move(photoGrip.x + 18, photoGrip.y - 10, { steps: 5 });
    await page.mouse.up();
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    assert((await read()).document.cardStudio.items.photo.x > 0);
    await shot(page, 'studio-open-envelope.png');

    // Trang của thiệp chúc quản lý ở dải ảnh thu nhỏ dưới canvas, không còn trong bảng Nội dung.
    await openPanel('card');
    const pageStrip = studio.locator('.cs-card-pages');
    await pageStrip.waitFor();
    assert.equal(await panel.getByText('Thêm trang', { exact: true }).count(), 0);
    const pageCount = await pageStrip.locator('[data-page]').count();
    await pageStrip.locator('[data-page-add]').click();
    const addedPage = pageStrip.locator('[data-page]').nth(pageCount);
    await addedPage.locator('.cs-card').waitFor();
    assert.equal(await addedPage.getAttribute('aria-current'), 'page');
    assert.equal(await addedPage.getAttribute('aria-label'), 'Trang ' + (pageCount + 1));
    assert.equal(await tab('card').getAttribute('aria-current'), 'true', 'Thêm trang vẫn ở nhóm đang mở');
    await pageStrip.locator('[data-page-settings]').click();
    const pageMenu = studio.locator('.cs-card-pages__menu');
    await pageMenu.getByLabel('Tên trang', { exact: true }).fill('Trang QA');
    await pageStrip.locator('[data-page][aria-label="Trang ' + (pageCount + 1) + ': Trang QA"]').waitFor();
    await pageMenu.getByRole('button', { name: 'Xóa trang', exact: true }).click();
    await until(
      async () => (await pageStrip.locator('[data-page]').count()) === pageCount,
      'Xoá trang từ Tùy chọn trang',
    );
    await page.keyboard.press('Escape');
    await pageStrip.locator('[data-page]').first().click();
    assert.equal(await pageStrip.locator('[data-page]').first().getAttribute('aria-current'), 'page');
    // Tiện ích trên thiệp nằm ở nhóm Tiện ích; thêm xong bảng thuộc tính hiện ngay tại đó.
    await openPanel('card', 'card-utilities');
    await panel.locator('[data-utility="schedule"]').click();
    assert.equal(await tab('utilities').getAttribute('aria-current'), 'true');
    await panel.getByRole('textbox').fill('18:30 Đón khách');
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    assert(
      (await read()).document.cardStudio.card.elements.some(
        (item) => item.type === 'utility' && item.props.text === '18:30 Đón khách',
      ),
    );
    await panel.locator('.cs-panel__back').click();

    // Xem trước: cùng bộ render với người nhận; nhấn phong thư để mở, nhấn thiệp để xem toàn màn hình.
    await action('preview').click();
    const preview = page.getByRole('dialog').filter({ has: page.locator('.cs-player') });
    await preview.locator('.cs-env-stage').waitFor();
    await openAndCheckPocket(preview);
    await preview.locator('.cs-env.is-open').waitFor();
    await preview.locator('.cs-env__items.is-risen .cs-insert--record').waitFor();
    assert.equal(await preview.locator('.cs-item').count(), 5);
    const cardButton = preview.locator('.cs-env__items.is-risen [data-item="card"]');
    // Đọc cùng một frame vì vật phẩm vẫn đang chuyển động khi lớp is-risen xuất hiện.
    const boxesMatch = await cardButton.evaluate((button) => {
      const buttonBox = button.getBoundingClientRect();
      const thumbnailBox = button.querySelector('.cs-item__card').getBoundingClientRect();
      return Math.abs(buttonBox.width - thumbnailBox.width) < 1 && Math.abs(buttonBox.height - thumbnailBox.height) < 1;
    });
    assert(boxesMatch);
    await preview.locator('.cs-env__items.is-settled').waitFor();
    await cardButton.press('Enter');
    const cover = preview.locator('.cs-viewer:not([hidden])');
    await cover.waitFor();
    await cover.getByText('Minh Anh', { exact: true }).waitFor();
    assert.equal(await cover.getByRole('button', { name: 'Đọc lời chúc' }).count(), 0);
    await cover.locator('[data-motion="pinwheel"]').waitFor();
    assert.equal(
      await cover
        .locator('[data-part="rotor"]')
        .last()
        .evaluate((node) => node.getAnimations()[0].effect.getTiming().iterations),
      5,
    );
    assert.equal(await cover.locator('.cs-print-frame image').count(), 3);
    await cover.locator('image[href$="/gilt-heart-frame.png"]').waitFor();
    await cover.locator(bunting).waitFor();
    await cover.locator(comicWow).waitFor();
    await cover.getByText('18:30 Đón khách').waitFor();
    assert.equal(await cover.locator('.cs-page-nav').count(), 0);
    await preview.locator('.cs-viewer__back').click();
    await cover.waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await preview.waitFor({ state: 'detached' });

    // Gửi bản thiệp (loại thiệp do bộ thiết kế quyết định), người nhận mở đủ vật phẩm bằng link + QR.
    await openPanel('card', 'card-utilities');
    await panel.locator('[data-utility="rsvp"]').click();
    await panel.getByRole('button', { name: 'Cài đặt lời hồi đáp' }).click();
    // Thiệp chúc: không có RSVP, ngày/giờ; lời hồi âm mở từ nút trên phong thư.
    await panel.getByRole('switch', { name: 'Bật lời hồi đáp' }).press('Space');
    assert.equal(await panel.getByLabel('Ngày', { exact: true }).count(), 0);
    await openPanel('card');
    await sendDetails(panel);
    await panel.getByRole('radio', { name: 'Người nhận tự điền', exact: true }).click();
    await action('preview').click();
    const responsePreview = page.locator('.cs-preview');
    await responsePreview.locator('.cs-env').first().click();
    await responsePreview.locator('.cs-env__items.is-risen').waitFor();
    await clickExposed(responsePreview.locator('[data-item="card"]'), page);
    const response = responsePreview.locator('.cs-viewer [data-response-page]');
    // Lỗi lúc có lúc không trên máy chậm: ghi lại Xem trước đang hiện gì để lần sau tìm ra nguyên nhân.
    await response
      .locator('input[required]')
      .waitFor({ timeout: 15_000 })
      .catch(async (error) => {
        const state = await responsePreview
          .evaluate((dialog) => {
            const viewer = dialog.querySelector('.cs-viewer');
            return {
              viewer: viewer && { hidden: viewer.hidden, label: viewer.getAttribute('aria-label') },
              envelope: dialog.querySelector('.cs-env')?.className,
              items: dialog.querySelector('.cs-env__items')?.className,
              responses: [...dialog.querySelectorAll('[data-response-page]')].map((page) => ({
                inViewer: Boolean(viewer?.contains(page)),
                inert: page.inert,
                size: [page.offsetWidth, page.offsetHeight],
                inputs: [...page.querySelectorAll('input, textarea')].map(
                  (field) => `${field.name || field.type}:${field.required}`,
                ),
              })),
              active: dialog.ownerDocument.activeElement?.className,
            };
          })
          .catch((reason) => String(reason));
        throw new Error(`Trang phản hồi trong Xem trước không có ô tên: ${JSON.stringify(state)}`, { cause: error });
      });
    await response.locator('input[required]').fill('Minh Anh');
    await response.getByRole('textbox', { name: 'Lời đáp', exact: true }).fill('Lời đáp xem trước');
    await response.getByRole('button', { name: 'Gửi lời đáp', exact: true }).click();
    await response.getByText('Lời hồi đáp của bạn đã được gửi', { exact: true }).waitFor();
    // Hộp thoại hồi âm lồng trong Xem trước: Escape đóng lớp trong trước, lần nữa đóng Xem trước.
    await page.keyboard.press('Escape');
    await response.waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await responsePreview.waitFor({ state: 'detached' });
    await openPanel('items', 'video');
    const input = panel.locator('[data-packet-upload="video"]');
    const videoEnabled = (await input.count()) === 1;
    if (process.env.LOCAL_VIDEO_QA_ENABLED === 'true')
      assert(videoEnabled, 'Local video must be available in this fixture');
    // Máy chủ chưa nhận video: nút Tải video từ máy vẫn hiện nhưng khoá, kèm thông báo sắp có.
    if (!videoEnabled)
      assert.equal(await panel.getByRole('button', { name: 'Tải video từ máy', exact: true }).isDisabled(), true);
    if (videoEnabled) {
      await input.setInputFiles({ name: 'qa-clip.webm', mimeType: 'video/webm', buffer: await localVideoFixture() });
      await panel.getByText('Đã kèm video.', { exact: true }).waitFor();
    }
    await action('publish').click();
    const rosterDialog = page.locator('dialog.gift-access-dialog');
    await rosterDialog.locator('[name="delivery-mode"][value="roster"]').check();
    await rosterDialog.locator('[data-roster-add]').click();
    await rosterDialog.locator('.gift-roster__row input[aria-required="true"]').fill('Minh Anh');
    await rosterDialog.locator('[data-roster-add]').click();
    await rosterDialog.locator('.gift-roster__row input[aria-required="true"]').last().fill('Lan Anh');
    await confirmGiftAccess(page);
    await page.waitForURL(/\/success\//);
    await page.locator('#site-header [data-locale-select]').waitFor();
    assert.equal(await page.locator('[data-locale-select]').count(), 1);
    const link = await page.locator('#share-link').inputValue();
    await page.locator('[data-action="qr"]').first().click();
    const qr = page.locator('.qr-image').first();
    await qr.waitFor();
    const png = await sharp(await qr.screenshot())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(jsQR(new Uint8ClampedArray(png.data), png.info.width, png.info.height)?.data, link);
    assert.deepEqual(await page.evaluate(() => globalThis.cardQaViolations), []);

    const recipient = await (
      await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    ).newPage();
    const recipientErrors = [];
    recipient.on('pageerror', (error) => recipientErrors.push(error.message));
    await recipient.goto(link);
    const gate = recipient.locator('[data-recipient-gate]');
    await gate.locator('[name=cardName]').fill('Minh Anh');
    await gate.getByRole('button', { name: 'Mở thiệp', exact: true }).click();
    const player = recipient.locator('.cs-player');
    await player.locator('.cs-env-stage').waitFor();
    assert.equal(
      await recipient.evaluate(() => globalThis.document.documentElement.scrollWidth),
      390,
      'Không có thanh cuộn ngang',
    );
    const envelope = await player.locator('.cs-env').boundingBox();
    assert(Math.abs(envelope.x + envelope.width / 2 - 195) < 24, 'Phong thư nằm giữa màn hình');
    await player.locator('.cs-env__seal').click();
    await player.locator('.cs-env.is-open').waitFor();
    const items = player.locator('.cs-env__items.is-risen');
    const photoItem = items.locator('[data-item="photo"]');
    await photoItem.waitFor();
    await assertInsertScale(items);
    // Hình trang trí: chạm vào thì phát sáng, không mở màn hình xem.
    const decorItem = items.locator('[data-item^="decor:"]');
    await clickExposed(decorItem, recipient);
    assert.equal(await player.locator('.cs-viewer:not([hidden])').count(), 0);
    await shot(recipient, 'recipient-open-envelope-390.png');
    const viewer = player.locator('.cs-viewer:not([hidden])');
    if (videoEnabled) {
      await clickExposed(items.locator('[data-item=video]'), recipient);
      const clip = viewer.locator('video');
      await clip.waitFor();
      await recipient.waitForFunction(() => globalThis.document.querySelector('.cs-viewer video')?.videoWidth === 32);
      await viewer.locator('.cs-viewer__back').click();
    }
    await clickExposed(photoItem, recipient);
    // Ảnh không khung: chạm vào chỉ phóng to.
    await viewer.locator('.cs-viewer__photo--plain img').waitFor();
    assert.equal(await viewer.locator('figcaption').count(), 0);
    const backButton = await viewer.locator('.cs-viewer__back').boundingBox();
    assert(backButton && backButton.y + backButton.height <= 844, 'Nút quay lại nằm trong màn hình');
    assert(
      await viewer.locator('.cs-viewer__photo img').evaluate(async (image) => {
        await image.decode();
        return image.naturalWidth > 0;
      }),
    );
    await shot(recipient, 'recipient-polaroid-390.png');
    await viewer.locator('.cs-viewer__back').click();
    await clickExposed(items.locator('[data-item="record"]'), recipient);
    await viewer.getByRole('heading', { name: 'Bài của tụi mình' }).waitFor();
    await viewer.locator('.cs-viewer__disc').waitFor();
    await viewer.getByRole('button', { name: 'Tạm dừng' }).waitFor();
    assert(await viewer.locator('audio').evaluate((audio) => !audio.paused && audio.duration <= 10));
    await viewer.locator('.cs-viewer__back').click();
    await clickExposed(items.locator('[data-item="card"]'), recipient);
    const cardMode = (await read()).document.cardStudio.mode;
    await viewer.getByText('Minh Anh', { exact: true }).waitFor();
    const publicRotor = viewer.locator('[data-motion="pinwheel"] .cs-sticker__moving').last();
    await publicRotor.waitFor({ state: 'attached' });
    assert.equal(await publicRotor.evaluate((node) => node.getAnimations().length), 0);
    await recipient.emulateMedia({ reducedMotion: 'no-preference' });
    // Animation CSS chỉ được tạo ở lần tính lại style sau khi đổi chế độ giảm chuyển động: chờ có rồi mới đọc.
    assert.equal(
      await publicRotor.evaluate(
        (node) =>
          new Promise((resolve) => {
            const check = () =>
              node.getAnimations().length
                ? resolve(node.getAnimations()[0].effect.getTiming().iterations)
                : node.ownerDocument.defaultView.requestAnimationFrame(check);
            check();
          }),
      ),
      5,
    );
    const publicWings = player.locator('.cs-env__stickers [data-motion="wings"] .cs-sticker__moving').last();
    assert.equal(
      await publicWings.evaluate((node) => node.ownerSVGElement.style.getPropertyValue('--cs-loops')),
      'infinite',
    );
    const publicPrints = viewer.locator('.cs-print-frame image');
    await viewer.locator(bunting).waitFor();
    await viewer.locator(comicWow).waitFor();
    const frame = viewer
      .locator('svg.cs-sticker')
      .filter({ has: recipient.locator('image[href$="/gilt-heart-frame.png"]') });
    const frameUrl = new URL(await frame.locator('image[clip-path]').getAttribute('href'), recipient.url());
    assert.equal(frameUrl.pathname.split('/').at(-1), heartPhotoId);
    assert.equal((await recipient.request.get(frameUrl.href)).status(), 200);
    const mediaFrame = viewer
      .locator('svg.cs-sticker')
      .filter({ has: recipient.locator('image[href$="/camera-blue-portrait.webp"]') });
    if (frameVideoEnabled) {
      const video = mediaFrame.locator('foreignObject[clip-path] video[controls]');
      await video.waitFor();
      await recipient.waitForFunction(
        () => globalThis.document.querySelector('.cs-viewer .cs-sticker__video')?.videoWidth === 32,
      );
    } else {
      await mediaFrame.locator('image[clip-path]').waitFor();
    }
    const publicUrls = await publicPrints.evaluateAll((nodes) =>
      nodes.map((node) => new URL(node.getAttribute('href'), node.baseURI).href),
    );
    assert.deepEqual(
      publicUrls.map((url) => new URL(url).pathname.split('/').at(-1)),
      printOrder,
    );
    for (const url of publicUrls) assert.equal((await recipient.request.get(url)).status(), 200);
    const envelopePrint = player.locator('.cs-env__stickers .cs-print-frame image');
    assert.equal(await envelopePrint.count(), 1);
    const envelopePhotoUrl = await envelopePrint.getAttribute('href');
    assert.equal((await recipient.request.get(new URL(envelopePhotoUrl, recipient.url()).href)).status(), 200);
    assert.equal(await player.locator('.cs-paper-surprise').count(), 0);
    await viewer.getByText('18:30 Đón khách').waitFor();
    await shot(recipient, 'card-studio-recipient-390.png');
    if (cardMode === 'invitation') {
      // Nút trên thiệp chính cuộn xuống biểu mẫu ngay dưới thiệp, không đóng thiệp.
      await viewer.locator('.cs-viewer__card').getByRole('button', { name: 'Xác nhận tham dự', exact: true }).click();
      const rsvp = viewer.locator('[data-response-page] .rsvp-panel');
      await rsvp.getByRole('button', { name: 'Xác nhận tham dự', exact: true }).click();
      await rsvp.getByRole('button', { name: 'Gửi xác nhận', exact: true }).click();
      // Người nhận thật được hỏi lại trước khi gửi.
      await recipient.getByRole('dialog', { name: 'Gửi câu trả lời này?' }).locator('[data-confirm-ok]').click();
      await rsvp.getByText('Lời hồi đáp của bạn đã được gửi', { exact: true }).waitFor();
    }
    // Thiệp chúc có trang hồi âm ở cuối thiệp khi bật Phản hồi.
    if (cardMode !== 'invitation') {
      const reply = viewer.locator('[data-response-page]');
      await reply.getByRole('textbox', { name: 'Lời đáp', exact: true }).fill('Hẹn gặp tại buổi tiệc!');
      await reply.getByRole('button', { name: 'Gửi lời đáp', exact: true }).click();
      await recipient.getByRole('dialog', { name: 'Gửi lời đáp này?' }).locator('[data-confirm-ok]').click();
      await reply.locator('form.reply-card').getByText('Lời hồi đáp của bạn đã được gửi', { exact: true }).waitFor();
    }
    // Admin mở thiệp để kiểm tra: xem được thiệp nhưng không có biểu mẫu gửi phản hồi thay người nhận.
    const adminContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await adminContext.route('**/api/auth/me', (route) =>
      route.fulfill({ json: { user: { id: 'qa-admin', sub: 'qa-admin', role: 'admin', name: 'QA Admin', email: 'qa-admin@example.test' } } }),
    );
    const adminView = await adminContext.newPage();
    await adminView.goto(link);
    await adminView.locator('[data-recipient-gate] [name=cardName]').fill('Minh Anh');
    await adminView.locator('[data-recipient-gate]').getByRole('button', { name: 'Mở thiệp', exact: true }).click();
    const adminPlayer = adminView.locator('.cs-player');
    await adminPlayer.locator('.cs-env__seal').click();
    await adminPlayer.locator('.cs-env.is-open').waitFor();
    await clickExposed(adminPlayer.locator('.cs-env__items.is-risen [data-item="card"]'), adminView);
    const adminResponse = adminPlayer.locator('.cs-viewer:not([hidden]) [data-response-page]');
    await adminResponse.locator('.recipient-admin-notice').waitFor({ state: 'attached' });
    assert.equal(await adminResponse.locator('form.reply-card textarea, .rsvp-panel button').count(), 0);
    await adminContext.close();
    // Máy tính: phông nền của thiệp phủ kín trang người nhận (không lộ nền web hai bên);
    // nút quay lại là nút tròn ở góc trên bên trái, không chiếm chỗ dưới thiệp.
    const wideContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const wide = await wideContext.newPage();
    // Backend cũ bỏ qua view, dùng hợp đồng status cũ cho cả hai lần đọc.
    const rosterPath = '/api/gifts/gifts/' + new URL(link).pathname.split('/').pop();
    const legacyStatuses = [];
    await wide.route(
      (url) => url.pathname === rosterPath + '/status' && url.searchParams.get('view') === 'reader-v1',
      async (route) => {
        const url = new URL(route.request().url());
        url.searchParams.delete('view');
        const response = await route.fetch({ url: url.href });
        legacyStatuses.push(response.status());
        await route.fulfill({ response });
      },
    );
    await wide.goto(link);
    await wide.locator('[data-recipient-gate] [name=cardName]').fill('Minh Anh');
    const firstReceipt = wide.waitForResponse(
      (response) => new URL(response.url()).pathname === rosterPath + '/roster/open',
    );
    await wide.locator('[data-recipient-gate]').getByRole('button', { name: 'Mở thiệp', exact: true }).click();
    const { token: firstToken } = await (await firstReceipt).json();
    const widePlayer = wide.locator('.cs-player');
    await widePlayer.locator('.cs-env-stage').waitFor();
    assert.deepEqual(legacyStatuses, [403, 200]);
    const wideBox = await widePlayer.boundingBox();
    const wideViewport = await wide.evaluate(() => ({
      width: globalThis.document.documentElement.clientWidth,
      height: globalThis.innerHeight,
    }));
    assert(
      wideBox.x <= 1 && wideBox.x + wideBox.width >= wideViewport.width - 1,
      `Phông nền phủ kín bề ngang: ${JSON.stringify(wideBox)}`,
    );
    assert(wideBox.y + wideBox.height >= wideViewport.height - 1, 'Phông nền phủ tới đáy màn hình');
    await widePlayer.locator('.cs-env__seal').click();
    await clickExposed(widePlayer.locator('.cs-env__items.is-risen [data-item="card"]'), wide);
    const wideBack = await widePlayer.locator('.cs-viewer__back').boundingBox();
    assert.equal(await widePlayer.locator('.cs-viewer__back').getAttribute('aria-label'), 'Quay lại phong thư');
    assert(
      Math.abs(wideBack.width - 44) < 1 &&
        Math.abs(wideBack.height - 44) < 1 &&
        wideBack.x - wideBox.x < 40 &&
        wideBack.y - wideBox.y < 40,
      `Nút quay lại ở góc trên bên trái: ${JSON.stringify(wideBack)}`,
    );
    assert.equal(
      await widePlayer
        .locator('.cs-viewer__stage')
        .evaluate((stage) => [...stage.childNodes].some((node) => node.nodeType === 3)),
      false,
      'Khung xem thiệp không có chữ thừa',
    );
    await shot(wide, 'card-studio-recipient-1440.png');
    await widePlayer.locator('.cs-viewer__back').click();
    await widePlayer.locator('.cs-viewer').waitFor({ state: 'hidden' });
    await checkRecipientSwitch(wide, link, firstToken, 'Lan Anh');
    await wideContext.close();
    await checkSelfEntry(context, recipient, base + '/design/' + designId);
    await checkGiftPasswordBrowser(browser, page, recipient, base + '/design/' + designId);
    assert.deepEqual(recipientErrors, []);
    assert.deepEqual(errors, []);
    console.log(
      'PASS Card Studio: four tool groups, design-set selection, page management, enclosures, RSVP/reply, undo/redo, shared-render preview, publish link + QR, recipient experience on mobile.',
    );
  } finally {
    await browser.close();
  }
}
