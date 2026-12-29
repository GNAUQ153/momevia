import assert from 'node:assert/strict';
import { clickExposed } from './card-studio.mjs';
import path from 'node:path';
import { chromium } from 'playwright';
import vi from '../../web/assets/locales/vi.json' with { type: 'json' };
import en from '../../web/assets/locales/en.json' with { type: 'json' };

// Trang chủ sau khi gỡ kho mẫu: Hero là phong thư Card Studio, mục nổi bật là các bộ thiết kế.
const screens = [
  [1614, 1040],
  [1440, 900],
  [1024, 768],
  [820, 1180],
  [768, 1024],
  [390, 844],
  [320, 740],
];

export async function runHomeBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const { sets } = await fetch(new URL('/api/designs/studio-catalog?kind=set', base)).then((response) =>
      response.json(),
    );
    for (const language of ['vi', 'en']) {
      const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true });
      try {
        const page = await context.newPage();
        const messages = language === 'vi' ? vi : en;
        const headerAuth = page.locator('#site-header .nav-auth');
        // Header chỉ còn nút Đăng nhập; Đăng ký nằm trên trang đăng nhập.
        const headerLinks = [[messages['shell.pages.login'], '/login']];
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        if (language === 'en') await context.addInitScript(() => localStorage.setItem('momevia-locale', 'en'));
        for (const [width, height] of screens) {
          await page.setViewportSize({ width, height });
          await page.goto(base);
          const hero = page.locator('main > .landing-hero');
          await hero.getByRole('heading', { level: 1 }).waitFor();
          const primary = hero.locator('[data-home-create]');
          const explore = hero.locator('[data-home-explore]');
          assert.equal(await explore.getAttribute('href'), '/explore');
          assert.equal(await page.locator('html').getAttribute('lang'), language);
          assert.equal(await page.locator('.landing-collection, .mkt-journey, .landing-personalize').count(), 0);
          const guide = page.locator('.landing-guide__journey');
          assert.equal(await guide.locator('li').count(), 3);
          assert.equal(await guide.getAttribute('data-guide-state'), 'choose');
          // Đầu trang chỉ có nút hỗ trợ; nút Lên đầu trang ẩn cho đến khi cuộn xuống.
          assert.equal(await page.locator('.site-tools button:not([hidden])').count(), 1);
          // Hero dùng đúng bộ render phong thư của Studio.
          await hero
            .locator('[data-hero-card] .cs-env')
            .waitFor({ state: 'attached' })
            .catch((error) => {
              throw new Error(`Missing hero renderer in ${language} at ${width}px. ${errors.join(' | ')}`, {
                cause: error,
              });
            });
          const [headingBox, primaryBox, demoBox] = await Promise.all([
            hero.getByRole('heading', { level: 1 }).boundingBox(),
            primary.boundingBox(),
            explore.boundingBox(),
          ]);
          assert(headingBox.y + headingBox.height <= primaryBox.y, `${width}: headline precedes actions`);
          assert(
            primaryBox.height >= 44 && demoBox.height >= 44 && demoBox.y + demoBox.height <= height,
            `${width}: both actions fit the first screen`,
          );
          const card = await hero.locator('[data-hero-card]').boundingBox();
          assert(card.width > 100 && card.height > 100, `${width}: hero envelope has room`);
          assert(primaryBox.y + primaryBox.height <= card.y, `${width}: envelope sits below the actions`);
          assert(
            Math.abs(headingBox.x + headingBox.width / 2 - (card.x + card.width / 2)) <= 2,
            `${width}: envelope and headline share a center line`,
          );
          const background = await hero.locator('.cs-experience').evaluate((node) => {
            const style = globalThis.getComputedStyle(node);
            return [style.backgroundImage, style.backgroundColor];
          });
          assert.deepEqual(background, ['none', 'rgba(0, 0, 0, 0)']);
          assert.equal(
            await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
            width,
            `${width}: no horizontal overflow`,
          );
          assert.equal(
            await headerAuth.locator('a[href="/register"]').count(),
            0,
            `${language}, ${width}px: header has no register button`,
          );
          for (const [name, href] of headerLinks) {
            const link = headerAuth.getByRole('link', { name, exact: true });
            assert.equal(await link.getAttribute('href'), href);
            const bounds = await link.boundingBox();
            assert(
              bounds && bounds.height >= 44 && bounds.x >= 0 && bounds.x + bounds.width <= width,
              `${language}, ${width}px: ${name} is visible in the header before opening the menu`,
            );
            if (width < 1000) {
              // Tablet/mobile: header một hàng, nút Đăng nhập đứng trước nút menu ở cuối hàng.
              const toggle = await page.locator('#site-header [data-action="toggle-menu"]').boundingBox();
              assert(
                Math.abs(toggle.y + toggle.height / 2 - (bounds.y + bounds.height / 2)) <= 2 &&
                  toggle.x >= bounds.x + bounds.width,
                `${language}, ${width}px: login sits on the header row before the menu button`,
              );
              assert(toggle.x + toggle.width <= width, `${language}, ${width}px: menu button stays on screen`);
            } else {
              // Từ 1000px: menu đầy đủ như desktop, không có nút menu.
              assert.equal(
                await page.locator('#site-header .nav-links').isVisible(),
                true,
                `${language}, ${width}px: desktop links visible`,
              );
              assert.equal(
                await page.locator('#site-header [data-action="toggle-menu"]').isVisible(),
                false,
                `${language}, ${width}px: no menu button`,
              );
            }
          }
          if (width === 820) {
            const toggle = page.locator('#site-header [data-action="toggle-menu"]');
            const compactMenu = page.locator('#mobile-nav');
            assert.equal(
              await page.locator('#site-header .nav-links').isVisible(),
              false,
              'desktop links collapse on tablet',
            );
            await toggle.click();
            await compactMenu.waitFor({ state: 'visible' });
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            // Đăng nhập nằm trên header; menu không lặp lại Đăng nhập/Đăng ký.
            assert.equal(await compactMenu.locator('a[href="/login"], a[href="/register"]').count(), 0);
            const exploreToggle = compactMenu.locator('[data-nav-type="invitation"]');
            await exploreToggle.click();
            await compactMenu.locator('[data-nav-panel="invitation"]').waitFor({ state: 'visible' });
            assert.equal(
              await compactMenu.locator('[data-nav-panel="invitation"] .nav-explore__occasions a').count(),
              7,
            );
            await compactMenu.locator('[data-nav-type="greeting"]').click();
            await compactMenu.locator('[data-nav-panel="greeting"]').waitFor({ state: 'visible' });
            assert.equal(await compactMenu.locator('[data-nav-panel="greeting"] .nav-explore__occasions a').count(), 7);
            const greetingToggle = compactMenu.locator('[data-nav-type="greeting"]');
            await greetingToggle.press('Escape');
            assert.equal(await greetingToggle.getAttribute('aria-expanded'), 'false');
            assert.equal(
              await compactMenu.locator('a[href="/creator"], a[href="/pricing"], a[href="/favorites"]').count(),
              0,
            );
            await toggle.press('Escape');
            await compactMenu.waitFor({ state: 'hidden' });
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
            await toggle.click();
            await compactMenu
              .getByRole('link', { name: messages['shell.nav.exploreMenu.greeting'], exact: true })
              .click();
            await verifyCardTypeFilter(page, base, 'greeting');
            await page.goBack();
            await hero.waitFor();
          }
          if (width === 1440) {
            const selector = page.locator('.nav-actions [data-locale-select]');
            assert.deepEqual(await selector.locator('option').allTextContents(), ['VI', 'EN']);
            const otherLanguage = language === 'vi' ? 'en' : 'vi';
            await selector.selectOption(otherLanguage);
            await page.waitForFunction((value) => globalThis.document.documentElement.lang === value, otherLanguage);
            await selector.selectOption(language);
            await page.waitForFunction((value) => globalThis.document.documentElement.lang === value, language);
            assert.deepEqual(
              await page
                .locator('#site-header .nav-links > a')
                .evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
              ['/', '/about', '/design/new'],
            );
            const trigger = page.locator('.nav-links [data-nav-type="invitation"]');
            const greeting = page.locator('.nav-links [data-nav-type="greeting"]');
            const exploreMenu = page.locator('#nav-explore-menu');
            const [invitationBox, greetingBox] = await Promise.all([trigger.boundingBox(), greeting.boundingBox()]);
            assert(
              invitationBox && greetingBox && greetingBox.x - invitationBox.x - invitationBox.width >= 12,
              'Desktop card-type links have visible spacing between their hit areas',
            );
            // Rê chuột vẫn mở menu theo dịp; tên loại thiệp là liên kết đến thư viện.
            assert.equal(await trigger.locator('svg').count(), 0);
            await trigger.hover();
            await exploreMenu.waitFor();
            assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
            await exploreMenu.locator('[data-nav-panel="invitation"]').waitFor({ state: 'visible' });
            assert.equal(
              await exploreMenu.locator('[data-nav-panel="invitation"] .nav-explore__occasions a').count(),
              7,
            );
            assert.equal(await exploreMenu.locator('[data-nav-panel] a').count(), 14);
            await greeting.hover();
            assert.equal(await greeting.getAttribute('aria-expanded'), 'true');
            assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
            await exploreMenu.locator('[data-nav-panel="greeting"]').waitFor({ state: 'visible' });
            assert.equal(await exploreMenu.locator('[data-nav-panel="greeting"] .nav-explore__occasions a').count(), 7);
            assert.equal(await exploreMenu.locator('[data-nav-art="greeting"]').isVisible(), true);
            const [categories, sample] = await Promise.all([
              exploreMenu.locator('.nav-explore__categories').boundingBox(),
              exploreMenu.locator('figure').boundingBox(),
            ]);
            assert(categories.x + categories.width < sample.x, 'The sample sits beside the occasion list');
            await exploreMenu.locator('[data-nav-panel="greeting"] a').nth(1).hover();
            assert.equal(await greeting.getAttribute('aria-expanded'), 'true');
            // Rời chuột khỏi thanh và menu: menu tự đóng sau một nhịp ngắn.
            await page.mouse.move(10, 600);
            await exploreMenu.waitFor({ state: 'hidden' });
            assert.equal(await greeting.getAttribute('aria-expanded'), 'false');
            // Bàn phím: mũi tên xuống vào menu theo dịp, Escape đóng và trả focus về liên kết.
            await greeting.press('ArrowDown');
            await exploreMenu.locator('[data-nav-panel="greeting"] a').first().and(page.locator(':focus')).waitFor();
            await page.keyboard.press('Escape');
            await exploreMenu.waitFor({ state: 'hidden' });
            assert.equal(await greeting.getAttribute('aria-expanded'), 'false');
            assert.equal(await greeting.evaluate((node) => node === node.ownerDocument.activeElement), true);
            await trigger.click();
            await verifyCardTypeFilter(page, base, 'invitation');
            // Chuột còn nằm trên liên kết vừa bấm nên menu theo dịp có thể mở lại; rời chuột để menu đóng.
            await page.mouse.move(10, 600);
            await exploreMenu.waitFor({ state: 'hidden' });
            await page.locator('.design-sets-filters [type="reset"]').click();
            await page.waitForURL(new URL('/explore', base).href);
            assert.equal(await page.locator('[name="cardType"]:checked').count(), 0);
            await verifyPublishedCatalogSize(page, sets.length);
            await page.goBack();
            await hero.waitFor();
          }
          if (width !== 390 && width !== 1440) continue;
          const personalize = guide.locator('[data-guide-step="personalize"]');
          await personalize.click();
          assert.equal(await guide.getAttribute('data-guide-state'), 'personalize');
          assert.equal(await personalize.getAttribute('aria-pressed'), 'true');
          const guidePreview = guide.locator('[data-guide-art="personalize"][data-preview-ready]');
          const guidePhoto = guidePreview.locator('[data-item="card"] .cs-photo__window img');
          assert.equal(await guidePhoto.getAttribute('src'), await guidePreview.getAttribute('data-card-photo'));
          await guidePhoto.evaluate((image) => image.decode());
          await guide.locator('[data-guide-step="send"]').press('Enter');
          assert.equal(await guide.getAttribute('data-guide-state'), 'send');
          // Nút Hero mở popup chọn loại dùng chung với mọi nút tạo thiệp; mỗi loại dẫn tới trang trống.
          const choices = page.locator('dialog.create-dialog');
          await primary.click();
          await choices.waitFor({ state: 'visible' });
          for (const mode of ['greeting', 'invitation']) {
            assert.equal(
              await choices.locator(`a.create-choice--${mode}[href="/design/new?type=${mode}"]`).count(),
              1,
              mode,
            );
          }
          assert.equal(await choices.locator('.design-set__art, .cs-env').count(), 0, 'Popup không hiện ảnh mẫu thiệp');
          assert.equal(
            await choices
              .locator('.create-choice--greeting')
              .evaluate((node) => node === node.ownerDocument.activeElement),
            true,
          );
          await page.keyboard.press('Escape');
          await choices.waitFor({ state: 'hidden' });
          assert.equal(await primary.evaluate((node) => node === node.ownerDocument.activeElement), true);
          assert.equal(await hero.locator('.cs-experience__hint').isVisible(), false);
          const envelope = hero.locator('.cs-env');
          const scene = hero.locator('[data-hero-card]');
          const closedHeight = (await scene.boundingBox()).height;
          const headlineRows = await hero
            .locator('h1 > span')
            .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().toJSON()));
          assert(
            headlineRows[1].top >= headlineRows[0].bottom + 4,
            'Vietnamese accents have room between headline rows',
          );
          await envelope.locator('.cs-env__seal').click();
          await hero.locator('.cs-env.is-open .cs-env__items.is-risen').waitFor();
          assert(
            (await scene.boundingBox()).height > closedHeight + 65,
            'The stage expands only for the open envelope',
          );
          const flapPaper = await envelope.locator('.cs-env__flap-in > svg > path').first().boundingBox();
          const intro = await hero.locator('.landing-hero__intro').boundingBox();
          assert(flapPaper.y >= intro.y + intro.height, 'The flap clears the intro in the open state');
          assert.equal(await hero.locator('.cs-flower-bloom, .cs-ambient__particle, .cs-experience canvas').count(), 0);
          const cardItem = envelope.locator('[data-item="card"]');
          const cardPhoto = cardItem.locator('.cs-photo__window img');
          assert.equal(await cardPhoto.getAttribute('src'), await scene.getAttribute('data-card-photo'));
          await cardPhoto.evaluate((image) => image.decode());
          const previewWidth = width === 390 ? 320 : width;
          if (previewWidth !== width) await page.setViewportSize({ width: previewWidth, height });
          await cardItem.click();
          const viewer = hero.locator('dialog.cs-viewer[open]');
          const previewCard = viewer.locator('.cs-viewer__card');
          await previewCard.waitFor();
          const [viewerBox, previewBox] = await previewCard.evaluate(
            (card) =>
              new Promise((resolve) => {
                // The viewer's ResizeObserver fits the card before the next frame.
                globalThis.requestAnimationFrame(() =>
                  globalThis.requestAnimationFrame(() => {
                    resolve([card.closest('dialog'), card].map((node) => node.getBoundingClientRect().toJSON()));
                  }),
                );
              }),
          );
          const topSpace = previewBox.y - viewerBox.y;
          const bottomSpace = viewerBox.y + viewerBox.height - previewBox.y - previewBox.height;
          assert(
            previewBox.x >= viewerBox.x && previewBox.x + previewBox.width <= viewerBox.x + viewerBox.width,
            `${language}, ${previewWidth}px: the preview card fits the dialog width`,
          );
          assert(
            topSpace > 0 && bottomSpace > 0 && Math.abs(topSpace - bottomSpace) <= 2,
            `${language}, ${previewWidth}px: the preview card fits and is vertically centered in the dialog`,
          );
          await viewer.locator('.cs-viewer__back').click();
          await viewer.waitFor({ state: 'hidden' });
          assert.equal(await cardItem.evaluate((node) => node === node.ownerDocument.activeElement), true);
          if (previewWidth !== width) {
            await page.setViewportSize({ width, height });
            // Đợi ResizeObserver căn lại phong thư trước khi đo tọa độ ảnh trên màn hình.
            await envelope.evaluate(
              () =>
                new Promise((resolve) => {
                  globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(() => resolve()));
                }),
            );
          }
          await clickExposed(envelope.locator('[data-item="photo"]'), page);
          await viewer.locator('img').evaluate((image) => image.decode());
          await page.keyboard.press('Escape');
          await viewer.waitFor({ state: 'hidden' });
          await clickExposed(envelope.locator('[data-item="sticker"]'), page);
          await viewer.locator('.cs-viewer__back').click();
          await viewer.waitFor({ state: 'hidden' });
          const flap = envelope.locator('.cs-env__close-flap');
          await flap.click();
          await flap.waitFor({ state: 'hidden' });
          assert.equal(await envelope.locator('.cs-env__items.is-risen').count(), 0);
          assert(Math.abs((await scene.boundingBox()).height - closedHeight) < 2, 'Closing restores the compact stage');
          await envelope.locator('.cs-env__seal').click();
          await flap.waitFor();
          const question = page.locator('#home-faq details summary').first();
          await question.press('Enter');
          assert.equal(await question.evaluate((node) => node.parentElement.open), true);
          await question.press('Enter');
          if (process.env.BROWSER_ARTIFACT_DIR && width === 390) {
            await page.screenshot({
              path: path.join(process.env.BROWSER_ARTIFACT_DIR, `home-${language}-390.png`),
              fullPage: true,
            });
          }
        }
        for (const [name, href] of headerLinks) {
          await page.goto(base);
          await headerAuth.getByRole('link', { name, exact: true }).tap();
          await page.waitForURL(new URL(href, base).href);
          await page.locator('#auth-page-title').waitFor();
          // Đăng nhập và đăng ký dùng chung thanh điều hướng với trang chủ.
          assert.equal(await headerAuth.isVisible(), true);
          assert.equal(await headerAuth.getByRole('link', { name, exact: true }).count(), 1);
          assert.equal(await page.locator('#email-login-form').count(), 1);
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(base + '/#how-it-works');
        await waitForHowHeading(page);
        // Khám phá mở trang bộ thiết kế; quay lại giữ trang chủ.
        await page.locator('.landing-guide__footer a[href="/explore"]').click();
        await page.waitForURL(new URL('/explore', base).href);
        await verifyPublishedCatalogSize(page, sets.length);
        await page.locator('.design-sets-page .cs-env.is-open').first().waitFor({ state: 'attached' });
        assert.equal(await page.locator('#template-search, .catalog-grid, [data-action="toggle-favorite"]').count(), 0);
        await page.goBack();
        await page.locator('.landing-hero h1').waitFor();
        // Bỏ qua điều hướng bằng bàn phím, không tạo history/hash phụ.
        await page.goto(base);
        await page.locator('.landing-hero h1').waitFor();
        const skip = page.locator('#site-header .skip-link');
        await skip.focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#main').evaluate((node) => node === node.ownerDocument.activeElement), true);
        assert.equal(page.url(), new URL('/', base).href);
        // Link cũ của kho mẫu, Yêu thích, Creator và Bảng giá chuyển về trang bộ thiết kế.
        for (const legacy of ['/template/sunny-wishes', '/favorites', '/creator', '/pricing']) {
          await page.goto(base + legacy);
          await page.waitForURL(new URL('/explore', base).href);
          await page.locator('.design-sets-page').waitFor();
        }
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    }
    await verifyOccasionPointer(browser, base);
    console.log(
      'PASS Browser home VI/EN: seven viewports, clickable occasion previews, Card Studio hero, December artwork, create choices, guide, legacy redirects.',
    );
  } finally {
    await browser.close();
  }
}

async function verifyCardTypeFilter(page, base, type) {
  await page.waitForURL(new URL(`/explore?cardType=${type}`, base).href);
  await page.locator(`.design-sets-filters [name="cardType"][value="${type}"]:checked`).waitFor();
  const results = page.locator('.design-sets-results .design-set:visible');
  await results.first().waitFor();
  assert.deepEqual(await results.evaluateAll((cards) => [...new Set(cards.map((card) => card.dataset.mode))]), [type]);
}

async function verifyPublishedCatalogSize(page, expected) {
  const cards = page.locator('.design-sets-results .design-set');
  await cards.nth(expected - 1).waitFor({ state: 'attached' });
  assert.equal(await cards.count(), expected);
}

async function verifyOccasionPointer(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    await page.goto(base);
    const row = page.locator('[data-occasions] [data-occasion="meetup"]');
    const label = row.locator('.landing-occasion');
    const art = row.locator('[data-card-preview="ready"]');
    assert.equal(
      await label.locator('span').evaluate((node) => Number(globalThis.getComputedStyle(node).scale)),
      0.6525,
    );
    await label.hover();
    await art.waitFor({ state: 'visible' });
    const cards = art.getByRole('link');
    assert.equal(await cards.count(), 8);
    assert.equal(
      await label.locator('span').evaluate((node) => node.style.getPropertyValue('--occasion-pointer-scale')),
      '',
    );
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await label.hover();
    await label.locator('span').evaluate((node) => {
      if (!node.parentElement.matches(':hover')) throw new Error('Occasion label lost hover');
    });
    await page.waitForFunction(() => {
      const labels = [...globalThis.document.querySelectorAll('[data-occasions] .landing-occasion > span')];
      const scale = (node) => Number(node.style.getPropertyValue('--occasion-pointer-scale'));
      return scale(labels[3]) >= 1.119 && scale(labels[3]) > scale(labels[2]) && scale(labels[2]) > scale(labels[0]);
    });
    for (const card of [cards.first(), cards.last()]) {
      await label.hover();
      const box = await card.boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y, { steps: 24 });
      assert.equal(
        await card.evaluate((node, point) => node.contains(node.ownerDocument.elementFromPoint(point.x, point.y)), {
          x,
          y,
        }),
        true,
      );
      assert.equal(await art.isVisible(), true);
      await page.waitForFunction(
        ({ x, y }) => {
          const hit = globalThis.document.elementFromPoint(x, y)?.closest('.occasion-card');
          const cards = [...(hit?.closest('.landing-occasion__art').querySelectorAll('.occasion-card') ?? [])];
          const scale = (node) => Number(node.style.getPropertyValue('--occasion-pointer-scale'));
          return Boolean(hit && scale(hit) >= 1.099 && cards.every((node) => scale(node) <= scale(hit)));
        },
        { x, y },
      );
    }
    await page.mouse.down();
    await page.mouse.up();
    const choice = page.locator('dialog.create-dialog[open] .create-choice--greeting');
    const templatePath = '/design/new?selectedSet=meetup-garden-keepsake&type=greeting';
    assert.equal(await choice.getAttribute('href'), templatePath);
    await choice.click();
    await page.waitForURL(new URL(templatePath, base).href);
    await page.locator('[data-editor-action="save-draft"]').click();
    await page.locator('[data-guest-choice="login"]').click();
    await page.waitForURL(new URL('/login', base).href);
    const destination = await page.evaluate(() => JSON.parse(sessionStorage.getItem('momevia:auth-return')).path);
    assert.equal(new URL(destination, base).searchParams.get('selectedSet'), 'meetup-garden-keepsake');
    assert.equal(new URL(destination, base).searchParams.get('type'), 'greeting');
  } finally {
    await page.close();
  }
}

function waitForHowHeading(page) {
  return page.waitForFunction(() => {
    if (globalThis.location.hash !== '#how-it-works' || globalThis.scrollY === 0) return false;
    const heading = globalThis.document.getElementById('home-guide')?.getBoundingClientRect();
    const header = globalThis.document.getElementById('site-header')?.getBoundingClientRect();
    return heading && header && heading.top >= header.bottom - 1 && heading.bottom <= globalThis.innerHeight;
  });
}
