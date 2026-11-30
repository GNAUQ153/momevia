import assert from 'node:assert/strict';
import { selectLocaleFromOtherTab } from './site-locale.mjs';
import path from 'node:path';
import { chromium } from 'playwright';
import { runHeroTemplatesBrowser } from './hero-templates.mjs';
import { runFeaturedCarousel } from './featured-carousel.mjs';
import { runCatalogCardMotion } from './catalog-card-motion.mjs';
import { runCatalogAcceptance } from './catalog-acceptance.mjs';

const screens = [[1614, 1040], [1440, 900], [1024, 768], [820, 1180], [768, 1024], [390, 844], [320, 740]];

export async function runHomeBrowser(base, { pickerCookie } = {}) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    for (const language of ['vi', 'en']) {
      const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true });
      try {
        const page = await context.newPage();
        const requests = [];
        const errors = [];
        page.on('request', request => requests.push(request));
        page.on('pageerror', error => errors.push(error.message));
        if (language === 'en') await context.addInitScript(() => localStorage.setItem('momevia-locale', 'en'));
        for (const [width, height] of screens) {
          await page.setViewportSize({ width, height });
          await page.goto(base);
          const hero = page.locator('main > .mkt-hero');
          await hero.getByRole('heading', { level: 1 }).waitFor();
          const primary = hero.locator('[data-home-create]');
          const preview = hero.locator('.mkt-actions a[href="/explore"]');
          const cover = hero.locator('.mkt-hero__cover').first();
          const image = cover.locator('img[data-active="true"]');
          await image.evaluate(img => img.decode());
          assert.equal(await page.locator('html').getAttribute('lang'), language);
          assert.equal(await page.locator('html').getAttribute('data-type'), 'software');
          assert.equal(await page.locator('main > section').count(), 5);
          assert.equal(await page.locator('main > .mkt-journey').count(), 1);
          assert.equal(await page.locator('.mkt-journey [data-mkt-step]').count(), 5);
          assert.equal(await page.locator('main > #home-faq:last-child .mkt-faq__item').count(), 4);
          assert.equal(await page.locator('footer #mkt-faq-title').count(), 0);
          const brand = await page.locator('#site-header .brand').boundingBox();
          assert(brand.height >= 44, `${width}: brand tap target`);
          const [headingBox, primaryBox, previewBox] = await Promise.all([
            hero.getByRole('heading', { level: 1 }).boundingBox(), primary.boundingBox(), preview.boundingBox(),
          ]);
          assert(headingBox.y + headingBox.height <= primaryBox.y, `${width}: headline precedes actions`);
          assert(primaryBox.height >= 44 && previewBox.height >= 44 && previewBox.y + previewBox.height <= height, `${width}: both actions fit the first screen`);
          if (width < 768) {
            assert(primaryBox.height <= 48 && previewBox.height <= 48, `${width}: compact mobile buttons`);
            assert(primaryBox.width + previewBox.width < width, `${width}: actions size to their labels`);
          }
          const frame = await hero.locator('.open-me-stack').boundingBox();
          assert.equal(await cover.isVisible(), false);
          assert.match(await cover.getAttribute('aria-label'), /.+/);
          const envelopeToggle = hero.locator('[data-envelope-toggle]');
          assert((await envelopeToggle.boundingBox()).height >= 44, `${width}: envelope action has a touch target`);
          // Mô hình chỉ vẽ phong bì; nút thao tác phủ đúng vùng ảnh.
          const envelope = hero.locator('.mkt-stage__envelope');
          assert.equal(await envelope.count(), 1);
          assert.equal(await hero.locator('.mkt-stage__atmosphere').getAttribute('aria-hidden'), 'true');
          assert.equal(await envelope.evaluate(node => node.ownerDocument.defaultView.getComputedStyle(node).pointerEvents), 'none');
          // Nền mesh luôn hiện diện nhưng không chuyển động trong chế độ giảm chuyển động.
          const mesh = await hero.locator('.mkt-stage__atmosphere').evaluate(node => {
            const style = node.ownerDocument.defaultView.getComputedStyle(node, '::before');
            return { background: style.backgroundImage, animation: style.animationName, pointer: style.pointerEvents };
          });
          assert.match(mesh.background, /radial-gradient/);
          assert.equal(mesh.animation, 'none');
          assert.equal(mesh.pointer, 'none');

          const showDecorativeLabels = !(width <= 520 || (width >= 768 && width <= 1100));
          for (const selector of ['.mkt-stage__note', '.mkt-stage__reply']) {
            assert.equal(await hero.locator(selector).isVisible(), showDecorativeLabels);
          }
          assert(await hero.locator('.open-me-posters__stamp').isVisible(), 'Wax seal stays visible on small screens');
          if (width === 390) {
            assert.equal(await envelopeToggle.getAttribute('aria-expanded'), 'false');
            assert.equal(await hero.locator('[data-envelope-three] canvas').count(), 0);
            await envelopeToggle.press('Enter');
            assert.equal(await envelopeToggle.getAttribute('aria-expanded'), 'true');
            const envelopeStage = hero.locator('[data-hero-envelope]');
            assert.equal(await envelopeStage.getAttribute('data-envelope-open'), 'true');
            await cover.waitFor();
            await page.waitForFunction(() => globalThis.getComputedStyle(globalThis.document.querySelector('.mkt-hero__cover')).opacity === '1');
            const letter = await cover.boundingBox();
            const stageBox = await envelopeStage.boundingBox();
            assert(letter.width >= 100 && letter.height >= 44);
            assert(letter.y > stageBox.y && letter.y + letter.height < stageBox.y + stageBox.height);
            await envelopeToggle.press('Enter');
            assert.equal(await envelopeToggle.getAttribute('aria-expanded'), 'false');
          }
          assert.equal(await hero.locator('[data-hero-image][data-active="true"]').count(),1,'Exactly one featured sample');
          assert.equal(await hero.locator('[data-hero-image]').count(),5,'Five distinct sample layers');
          if (width < 768) assert(previewBox.y + previewBox.height <= frame.y, `${width}: mobile actions precede the artwork`);
          else assert(headingBox.x + headingBox.width < frame.x, `${width}: artwork and heading have distinct columns`);
          // Giữ gutter theo breakpoint và xác minh token của Hero sau toàn bộ cascade.
          const gutter = width <= 370 ? 13 : width <= 680 ? 17 : width <= 900 ? 22 : 36;
          const container = await hero.locator(':scope > .container').boundingBox();
          assert(Math.abs(container.width - Math.min(1190, width - 2 * gutter)) <= 1, `${width}: shared container width`);
          assert.equal(await primary.evaluate(element => globalThis.getComputedStyle(element).borderTopLeftRadius), '12px');
          assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
          if (width === 1024) {
            const toggle = page.locator('#site-header [data-action="toggle-menu"]');
            const compactMenu = page.locator('#mobile-nav');
            assert.equal(await page.locator('#site-header .nav-links').isVisible(), false, 'desktop links collapse at 1024px');
            assert.equal(await toggle.isVisible(), true, 'compact menu button is visible');
            await toggle.click();
            await compactMenu.waitFor({ state: 'visible' });
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            assert.equal(await compactMenu.locator('a[href="/about"]').isVisible(), true);
            const compactFontSize = await compactMenu.locator('a[href="/about"]').evaluate(node => parseFloat(node.ownerDocument.defaultView.getComputedStyle(node).fontSize));
            assert(compactFontSize >= 14, 'compact navigation text stays readable');
            await toggle.press('Escape');
            await compactMenu.waitFor({ state: 'hidden' });
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
            await toggle.click();
            await compactMenu.waitFor({ state: 'visible' });
            await page.setViewportSize({ width: 1200, height });
            // CSS co the an menu truoc khi listener matchMedia cap nhat aria-expanded.
            // Cho ca hidden DOM va ARIA; van fail neu ung dung khong dong menu.
            await page.waitForFunction(() => {
              const nav = globalThis.document.getElementById('mobile-nav');
              const button = globalThis.document.querySelector('#site-header [data-action="toggle-menu"]');
              return nav?.hidden === true && button?.getAttribute('aria-expanded') === 'false';
            }, null, { timeout: 5000 });
            await compactMenu.waitFor({ state: 'hidden' });
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'menu closes when desktop nav returns');
            await page.setViewportSize({ width, height });
          }

          assert.equal(await cover.evaluate(node => globalThis.getComputedStyle(node).animationName), 'none');
          const cards = page.locator('#home-featured-gifts .template-card');
          await cards.first().waitFor();
          const arrows = page.locator('#home-featured-gifts .featured-carousel__arrow');
          assert.equal(await arrows.count(), 2);
          assert.equal(await page.locator('#home-featured-gifts .mkt-occasion__link').count(), 0);
          for (const control of await arrows.all()) {
            const box = await control.boundingBox();
            assert(box.width >= 44 && box.height >= 44, `${width}: carousel arrow is a touch target`);
          }
          assert.equal(await arrows.first().getAttribute('aria-label'), language === 'en' ? 'Previous card' : 'Mẫu thiệp trước');
          const [featuredTitle, journeyTitle, howTitle, cardsTail, journeySection] = await Promise.all([
            page.locator('.mkt-featured__heading h2').boundingBox(),
            page.locator('#mkt-journey-title').boundingBox(),
            page.locator('#mkt-experience-title').boundingBox(),
            cards.evaluateAll(items => Math.max(...items.map(item => item.getBoundingClientRect().bottom))),
            page.locator('main > .mkt-journey').boundingBox(),
          ]);
          const heroSection = await hero.boundingBox();
          const frameGap = featuredTitle.y - (heroSection.y + heroSection.height);
          const featuredToJourneyGap = journeyTitle.y - cardsTail;
          const journeyToHowGap = howTitle.y - (journeySection.y + journeySection.height);
          assert(frameGap >= 20 && frameGap <= 120,
            `${width}×${height} ${language} hero → featured: ${frameGap}px`);
          assert(featuredToJourneyGap >= 30 && featuredToJourneyGap <= 220,
            `${width}×${height} ${language} featured → journey: ${featuredToJourneyGap}px`);
          assert(journeyToHowGap >= 20 && journeyToHowGap <= 100,
            `${width}×${height} ${language} journey → how-to: ${journeyToHowGap}px`);
          if (process.env.BROWSER_ARTIFACT_DIR && width === 390 && height === 844 && language === 'vi') {
            await page.locator('.mkt-featured').screenshot({
              path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'home-carousel-mobile.png'),
            });
          }
          const footerStep = await page.locator('footer .footer-column a').evaluateAll(items =>
            items[1].getBoundingClientRect().top - items[0].getBoundingClientRect().top);
          assert(footerStep >= 28 && footerStep <= 44, `${width}×${height} ${language} footer link spacing: ${footerStep}px`);
          if (width === 1440) {
            const selector = page.locator('.nav-actions [data-locale-select]');
            const options = await selector.locator('option').allTextContents();
            assert.deepEqual(options, ['VI', 'EN']);
            if (await selector.evaluate(node => node.ownerDocument.defaultView.CSS.supports('appearance', 'base-select'))) {
              await selector.click();
              await selector.and(page.locator('select:open')).waitFor();
              assert.equal(await selector.evaluate(node => node.ownerDocument.defaultView.getComputedStyle(node, '::picker(select)').appearance), 'base-select');
              await page.keyboard.press('Escape');
              await selector.and(page.locator('select:open')).waitFor({ state: 'hidden' });
              assert.equal(await selector.inputValue(), language);
            }
            const otherLanguage = language === 'vi' ? 'en' : 'vi';
            await selector.selectOption(otherLanguage);
            await page.waitForFunction(value => globalThis.document.documentElement.lang === value, otherLanguage);
            await selector.selectOption(language);
            await page.waitForFunction(value => globalThis.document.documentElement.lang === value, language);
          }
          // Danh sách desktop giữ thứ tự, vùng chạm và điều khiển từng cảnh.
          if (width >= 901) {
            const journey = page.locator('main > .mkt-journey');
            const buttons = journey.locator('[data-mkt-step]');
            const boxes = await buttons.evaluateAll(nodes => nodes.map(node => {
              const rect = node.getBoundingClientRect();
              return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, overflow: node.scrollWidth > node.clientWidth };
            }));
            assert(boxes.every(box => box.height >= 44 && !box.overflow), `${width}: journey controls fit`);
            assert(boxes.slice(1).every((box, index) =>
              box.y > boxes[index].y && Math.abs(box.x - boxes[0].x) <= 1
            ), `${width}: five steps in one column`);
            if (width === 1440) {
              await buttons.first().focus();
              await buttons.first().press('ArrowRight');
              const selected = buttons.nth(1);
              assert.equal(await selected.getAttribute('aria-pressed'), 'true');
              assert.equal(await selected.evaluate(node => node === node.ownerDocument.activeElement), true);
              assert.equal(await journey.locator('[data-mkt-journey-scene]').getAttribute('data-stage'), 'share');
              assert.equal(await journey.locator('#mkt-journey-panel-share').isVisible(), true);
              await selected.press('Home');
              assert.equal(await buttons.first().getAttribute('aria-pressed'), 'true');
              const advance = journey.locator('[data-mkt-journey-next]');
              await advance.evaluate(node => node.scrollIntoView({ block: 'end', behavior: 'instant' }));
              await page.locator('[data-floating-cta]').waitFor({ state: 'hidden' });
              await advance.press('Enter');
              assert.equal(await selected.getAttribute('aria-pressed'), 'true');
              assert.equal(await journey.locator('#mkt-journey-panel-share [data-complete]').count(), 2);
              await selected.press('End');
              assert.equal(await advance.locator('[data-mkt-restart-label]').isVisible(), true);
              await advance.press('Enter');
              assert.equal(await buttons.first().getAttribute('aria-pressed'), 'true');
            }
          }
          // Demo mở quà: kiểm tra nút thật, trạng thái và quay lại bước trước.
          if (width === 390 || width === 1440) {
            const showcase = page.locator('main > .mkt-journey');
            const scene = showcase.locator('[data-mkt-journey-scene]');
            const toggle = showcase.locator('[data-mkt-gift-toggle]');
            const message = showcase.locator('[data-mkt-gift-message]');
            const create = showcase.locator('[data-home-create-after-demo]');
            const choices = hero.locator('.home-create-dialog');
            await showcase.locator('[data-mkt-step="open"]').click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
            assert.equal(await message.isVisible(), false);
            assert.equal(await create.isVisible(), false);
            await toggle.press('Enter');
            assert.equal(await scene.getAttribute('data-gift-open'), 'true');
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            assert.equal(await message.isVisible(), true);
            assert.equal(await create.isVisible(), true);
            assert(await toggle.evaluate(node => node.classList.contains('mkt-secondary')));
            assert((await create.boundingBox()).height >= 44);
            await create.press('Enter');
            await choices.waitFor({ state: 'visible' });
            assert.equal(await choices.locator('.home-create-choice--greeting').getAttribute('href'), '/explore?cardType=greeting');
            await page.keyboard.press('Escape');
            await choices.waitFor({ state: 'hidden' });
            await page.waitForFunction(() => globalThis.document.activeElement?.matches('[data-home-create-after-demo]'));
            assert.equal(await scene.getAttribute('data-gift-open'), 'true');
            await toggle.click();
            assert.equal(await create.isVisible(), false);
            assert.equal(await scene.getAttribute('data-gift-open'), 'false');
            await toggle.click();
            await showcase.locator('[data-mkt-step="reply"]').click();
            await showcase.locator('[data-mkt-step="open"]').click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
            assert.equal(await message.isVisible(), false);
            await showcase.locator('[data-mkt-step="create"]').click();
          }
          if (width !== 390) continue;
          const journey = page.locator('main > .mkt-journey');
          for (const step of ['create', 'share', 'open', 'reply', 'keep']) {
            const button = journey.locator(`[data-mkt-step="${step}"]`);
            await button.click();
            assert.equal(await button.getAttribute('aria-pressed'), 'true');
            assert.equal(await journey.locator('[data-mkt-journey-scene]').getAttribute('data-stage'), step);
            assert.equal(await journey.locator(`[data-mkt-panel="${step}"]`).isVisible(), true);
          }
          // 390px: bước có cỡ chữ dễ đọc và vuốt ngang thực sự đổi cảnh.
          const rail = journey.locator('.mkt-journey__steps');
          assert(await rail.evaluate(node => node.scrollWidth > node.clientWidth), 'mobile journey uses an inner horizontal rail');
          assert(await journey.locator('[data-mkt-step="create"]').evaluate(node =>
            parseFloat(globalThis.getComputedStyle(node).fontSize) >= 13), 'mobile step labels remain readable');
          await journey.locator('[data-mkt-step="create"]').click();
          const afterVertical = await journey.locator('[data-mkt-journey-scene]').evaluate(scene => {
            const makeTouch = (type, x, y) => {
              const touch = new globalThis.Touch({ identifier: 1, target: scene, clientX: x, clientY: y });
              const options = type === 'touchstart'
                ? { bubbles: true, touches: [touch], targetTouches: [touch], changedTouches: [touch] }
                : { bubbles: true, touches: [], targetTouches: [], changedTouches: [touch] };
              scene.dispatchEvent(new globalThis.TouchEvent(type, options));
            };
            makeTouch('touchstart', 215, 120);
            makeTouch('touchend', 212, 240);
            const stage = scene.dataset.stage;
            makeTouch('touchstart', 215, 120);
            makeTouch('touchend', 120, 123);
            return stage;
          });
          assert.equal(afterVertical, 'create', 'Vertical swipe does not change stage');
          assert.equal(await journey.locator('[data-mkt-journey-scene]').getAttribute('data-stage'), 'share');
          assert.equal(await journey.locator('[data-mkt-step="share"]').getAttribute('aria-pressed'), 'true');
          assert.equal(await journey.locator('[data-mkt-panel="share"]').isVisible(), true);
          assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
          const firstTemplateId = await image.getAttribute('data-hero-image');
          assert(new URL(await image.getAttribute('src'),base).pathname.includes(firstTemplateId), 'Cover source and visible template identity agree');
          assert(!requests.some(request => request.url().includes('/gift-runtime/index.js')), 'Guest landing leaves the player unloaded');
          const dialog = page.locator('.template-preview-dialog');
          await hero.locator('[data-envelope-toggle]').tap();
          await cover.waitFor();
          await cover.press('Enter');
          await dialog.waitFor({ state: 'visible' });
          const useTemplate = dialog.locator('[data-template-use]');
          await useTemplate.waitFor({ state: 'visible' });
          assert.equal(new URL(await useTemplate.getAttribute('href'),base).pathname, '/create/'+firstTemplateId);
          const stage = dialog.locator('.gift-runtime-stage');
          await stage.waitFor();
          const coverName = await stage.getAttribute('aria-label');
          const entry = stage.locator('button[data-runtime-element], [data-runtime-element] button').first();
          await entry.tap();
          await page.waitForFunction(name => globalThis.document.querySelector('.template-preview-dialog .gift-runtime-stage')?.getAttribute('aria-label') !== name, coverName);
          assert.equal(await dialog.locator('[data-locale-select]').count(), 0);
          await selectLocaleFromOtherTab(page, language === 'vi' ? 'en' : 'vi');
          await selectLocaleFromOtherTab(page, language);
          if (process.env.BROWSER_ARTIFACT_DIR) await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, `home-preview-${language}-390.png`) });
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'hidden' });
          assert.equal(await cover.evaluate(node => globalThis.document.activeElement === node), true);
          await cover.tap();
          await stage.waitFor();
          await dialog.locator('[data-template-close]').click();
          assert.equal(await cover.evaluate(node => globalThis.document.activeElement === node), true);
          assert(!requests.some(request => request.method() === 'POST' && request.url().includes('/api/')), 'Preview makes no writes');
          const featured = page.locator('.mkt-gift-grid .template-card__title').first();
          const target = await featured.getAttribute('href');
          assert.match(target, /^\/template\/[^/]+$/);
          await featured.click();
          await page.waitForURL(new URL(target, base).href);
          await page.locator('main h1').waitFor();
          await page.goBack();
          await hero.waitFor();
          const question = page.locator('#home-faq details summary').first();
          await question.press('Enter');
          assert.equal(await question.evaluate(node => node.parentElement.open), true);
          await question.press('Enter');
          assert.equal(await question.evaluate(node => node.parentElement.open), false);
          await page.locator('.mkt-featured__heading a[href="/explore"]').click();
          await page.waitForURL(new URL('/explore', base).href);
          await page.locator('#template-search').waitFor();
          await page.goBack();
          await page.locator('[data-featured-next]').waitFor();
        }
        await page.goto(base + '/#how-it-works');
        await waitForHowHeading(page);
        await page.locator('.mkt-hero a[href="/explore"]').click();
        await page.locator('#template-search').waitFor();
        assert.equal(await page.locator('html').getAttribute('data-type'), null);
        await page.goBack();
        await waitForHowHeading(page);
        await verifyLetterDemo(page, language);
        await verifyCatalog(context, page, base);
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(base);
          await page.locator('.mkt-hero h1').waitFor();
          const homeHeader = await headerSnapshot(page);
          // Bỏ qua điều hướng bằng bàn phím, không tạo history/hash phụ.
          const skip = page.locator('#site-header .skip-link');
          await skip.focus();
          assert.equal(await skip.evaluate(node => node === node.ownerDocument.activeElement), true);
          await page.keyboard.press('Enter');
          assert.equal(await page.locator('#main').evaluate(node => node === node.ownerDocument.activeElement), true);
          assert.equal(page.url(), new URL('/', base).href);
          assert.equal(await page.locator('html').evaluate(node => node.ownerDocument.defaultView.getComputedStyle(node).scrollBehavior), 'auto');
          await page.goto(base + '/explore');
          await page.locator('#template-search').waitFor();
          assert.deepEqual(await headerSnapshot(page), homeHeader, `${language} ${width}: shared header styling and links`);
        }
        assert.deepEqual(errors, []);
      } finally { await context.close(); }
    }
    const motionPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await motionPage.goto(base);
    assert.equal(await motionPage.locator('.mkt-hero__cover').count(), 1, 'Motion mode has one featured cover');
    assert.equal(await motionPage.locator('[data-hero-image]').count(),5);
    // Nội dung luôn hiển thị, kể cả trước khi observer đánh dấu section.
    const sections = motionPage.locator('main > [data-mkt-reveal]');
    assert.equal(await sections.count(), 3);
    for (const section of await sections.all()) {
      assert.deepEqual(await section.evaluate(node => {
        const style = node.ownerDocument.defaultView.getComputedStyle(node);
        return { opacity: style.opacity, transform: style.transform };
      }), { opacity: '1', transform: 'none' });
    }
    const how = motionPage.locator('#how-it-works');
    await how.scrollIntoViewIfNeeded();
    await motionPage.waitForFunction(() => globalThis.document.getElementById('how-it-works').classList.contains('mkt-is-visible'));
    const steps = how.locator('.mkt-step-icon');
    assert.deepEqual(await steps.evaluateAll(nodes => nodes.map(node => node.ownerDocument.defaultView.getComputedStyle(node).animationDelay)), ['0s', '0.08s', '0.16s']);
    const title = motionPage.locator('[data-moment="liquid-type"] h2');
    const filter = motionPage.locator('filter[id^="mo-lt-"]');
    await filter.waitFor({ state: 'attached' });
    await title.scrollIntoViewIfNeeded();
    const box = await title.boundingBox();
    await motionPage.mouse.move(box.x + 10, box.y + 20);
    await motionPage.mouse.move(box.x + 110, box.y + 24, { steps: 4 });
    await motionPage.waitForFunction(() => globalThis.document.querySelector('[data-moment="liquid-type"] h2').style.filter.includes('mo-lt-'));
    await motionPage.emulateMedia({ reducedMotion: 'reduce' });
    await filter.waitFor({ state: 'detached' });
    assert.equal(await title.evaluate(node => node.style.filter), '');
    assert.equal(await motionPage.locator('#main').getAttribute('data-mkt-motion-ready'), null);
    assert.deepEqual(await steps.evaluateAll(nodes => nodes.map(node => node.ownerDocument.defaultView.getComputedStyle(node).animationName)), ['none', 'none', 'none']);
    await motionPage.emulateMedia({ reducedMotion: 'no-preference' });
    await filter.waitFor({ state: 'attached' });
    await motionPage.locator('.mkt-hero a[href="/explore"]').click();
    await filter.waitFor({ state: 'detached' });
    await motionPage.close();
    await runHeroTemplatesBrowser(browser, base);
    await runFeaturedCarousel(browser,base);
    await runCatalogCardMotion(browser, base);
    await runCatalogAcceptance(browser, base);
    await verifyCreatorShowcase(browser, base);
    await verifyExploreMenuAndPicker(browser, base, pickerCookie);
    console.log('PASS Browser home VI/EN: seven viewports, compact section gaps, first-screen actions, preview, Escape and focus, Back and how-it-works, reduced motion.');
  } finally { await browser.close(); }
}

function headerSnapshot(page) {
  return page.locator('#site-header').evaluate(header => {
    const view = header.ownerDocument.defaultView;
    const style = view.getComputedStyle(header);
    const nav = header.querySelector('.nav-inner');
    const current = header.querySelector('.nav-links .is-active');
    const underline = view.getComputedStyle(current, '::after');
    return {
      height: header.offsetHeight,
      position: style.position,
      backdrop: style.backdropFilter,
      background: style.backgroundColor,
      font: style.fontFamily,
      width: nav.offsetWidth,
      underline: underline.backgroundImage,
      transition: view.getComputedStyle(current).transition,
      links: [...header.querySelectorAll('.nav-links a')].map(link => link.getAttribute('href')),
    };
  });
}

async function verifyCreatorShowcase(browser, base) {
  for (const [language, width] of [['vi', 1440], ['en', 390]]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    try {
      await context.addInitScript(locale => localStorage.setItem('momevia-locale', locale), language);
      const page = await context.newPage();
      await page.goto(base + '/creator');
      const demo = page.locator('[data-creator-showcase]');
      await demo.waitFor();
      const design = demo.locator('input[value="design"]');
      const receive = demo.locator('input[value="receive"]');
      const layers = demo.locator('.creator-showcase__inspector');
      const image = demo.locator('img');
      await image.evaluate(node => node.decode());
      assert.equal(await design.isChecked(), true);
      assert.equal(await layers.isVisible(), true);
      assert.match(await image.getAttribute('src'), language === 'en' ? /\/en\/birthday-radiance/ : /basic-templates\/birthday-radiance/);
      assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
      await design.press('ArrowRight');
      assert.equal(await receive.isChecked(), true);
      assert.equal(await layers.isVisible(), false);
      await receive.press('ArrowLeft');
      assert.equal(await design.isChecked(), true);
      assert.equal(await layers.isVisible(), true);
      await demo.locator('.creator-showcase__link').click();
      await page.waitForURL('**/template/birthday-radiance?preview=1');
      const player = page.locator('.template-preview-dialog .gift-runtime');
      await player.waitFor({ timeout: 15000 });
    } finally {
      await context.close();
    }
  }
}

async function verifyExploreMenuAndPicker(browser, base, pickerCookie) {
  for (const [language, width] of [['vi', 1440], ['en', 390]]) {
    const mobile = width < 1151;
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: mobile, reducedMotion: 'reduce' });
    try {
      await context.addInitScript(locale => localStorage.setItem('momevia-locale', locale), language);
      const page = await context.newPage();
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      if (mobile) await page.locator('[data-action="toggle-menu"]').tap();
      const toggle = page.locator(mobile ? '.mobile-nav [data-explore-toggle]' : '.nav-links [data-explore-toggle]');
      const panel = page.locator(mobile ? '#explore-nav-mobile' : '#explore-nav-desktop');
      await toggle.press('Enter');
      await panel.waitFor();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      assert.equal(await panel.locator('a').first().evaluate(link => globalThis.document.activeElement === link), true);
      await page.keyboard.press('Escape');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      assert.equal(await toggle.evaluate(button => globalThis.document.activeElement === button), true);
      const label = toggle.locator('span');
      const occasion = panel.locator('a[href*="occasion="]').first();
      if (mobile) {
        await label.tap();
      } else {
        await label.hover();
        await panel.waitFor();
        assert.equal((await panel.boundingBox()).width, width);
        // Di từ chữ xuống menu qua khoảng trống của header.
        const box = await toggle.boundingBox();
        const menu = await panel.boundingBox();
        assert(box && menu);
        await page.mouse.move(box.x + box.width / 2, menu.y + 12, { steps: 12 });
        await occasion.hover();
        assert.equal(await panel.isVisible(), true);
        await page.mouse.move(5, 875);
        await panel.waitFor({ state: 'hidden' });
        await label.hover();
        await panel.waitFor();
      }
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      assert.equal(new URL(page.url()).pathname, '/');
      await occasion.click();
      await page.waitForURL('**/explore?occasion=*');
      await page.waitForFunction(() => globalThis.document.querySelector('#occasion-filter')?.value === 'Sinh nhật');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');

      if (!pickerCookie) continue;
      await context.addCookies([pickerCookie]);
      await page.goto(base + '/design/new', { waitUntil: 'domcontentloaded' });
      const studio = page.locator('.editor-envelope-dialog iframe');
      await studio.contentFrame().locator('[data-envelope-action=save]').waitFor();
      await page.waitForURL(url => /^\/design\/[0-9a-f-]{36}$/.test(url.pathname));

      await page.goto(base + '/design/new?mode=layout', { waitUntil: 'domcontentloaded' });
      const picker = page.locator('.editor-start');
      await picker.waitFor();
      const cards = picker.locator('.editor-start-card');
      assert.deepEqual(await cards.evaluateAll(nodes => nodes.slice(0, 3).map(node => node.dataset.preset)), ['blank', 'envelope-basic', 'celebration']);
      assert.match(await picker.locator('h1').textContent(), language === 'vi' ? /Tự thiết kế/ : /Design your own/);
      assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
      await picker.locator('.editor-start__browse').click();
      await page.waitForURL('**/explore');
    } finally {
      await context.close();
    }
  }
}

function waitForHowHeading(page) {
  return page.waitForFunction(() => {
    if (globalThis.location.hash !== '#how-it-works' || globalThis.scrollY === 0) return false;
    const heading = globalThis.document.getElementById('mkt-experience-title')?.getBoundingClientRect();
    const header = globalThis.document.getElementById('site-header')?.getBoundingClientRect();
    return heading && header && heading.top >= header.bottom - 1 && heading.bottom <= globalThis.innerHeight;
  });
}

async function verifyLetterDemo(page, language) {
  const demo = page.locator('[data-home-letter]');
  const input = demo.locator('textarea');
  const preview = demo.locator('[data-letter-preview]');
  const flip = demo.locator('[data-letter-flip]');
  const reset = demo.locator('[data-letter-reset]');
  const count = demo.locator('[data-letter-count]');
  const sample = await input.inputValue();
  const draft = 'Gửi bạn <một điều thật riêng> & một lời cảm ơn.';
  const writes = [];
  const trackRequests = request => {
    if (request.url().includes('/api/') && request.method() !== 'GET') writes.push(request.method());
  };
  page.on('request', trackRequests);
  try {
    await input.fill(draft);
    assert.equal(await preview.textContent(), draft);
    assert.equal(await preview.locator('*').count(), 0, 'Demo renders the draft as plain text');
    assert.equal((await count.textContent()).trim(), `${draft.length}/160`);
    await demo.locator('[data-swatch="peach"] input').press('ArrowRight');
    assert.equal(await demo.getAttribute('data-letter-theme'), 'mint');
    assert(await demo.locator('[data-swatch="mint"] input').isChecked());

    await flip.press('Enter');
    assert.equal(await demo.getAttribute('data-letter-side'), 'cover');
    assert.equal(await demo.locator('[data-letter-message]').getAttribute('aria-hidden'), 'true');
    assert.equal(await demo.locator('[data-letter-cover]').getAttribute('aria-hidden'), 'false');
    const motionDuration = await demo.locator('.mkt-example__postcard').evaluate(node =>
      Number.parseFloat(node.ownerDocument.defaultView.getComputedStyle(node).transitionDuration));
    assert(motionDuration < 0.001, 'Reduced motion removes the visible flip animation');
    await flip.press('Enter');
    assert.equal(await demo.getAttribute('data-letter-side'), 'message');

    const other = language === 'vi' ? 'en' : 'vi';
    await selectLocaleFromOtherTab(page, other);
    assert.equal(await input.inputValue(), draft);
    assert.equal(await preview.textContent(), draft);
    assert.equal(await demo.getAttribute('data-letter-theme'), 'mint');
    await input.clear();
    assert.equal((await preview.textContent()).trim(), other === 'en' ? 'Your message will appear here.' : 'Lời nhắn của bạn sẽ hiện ở đây.');
    await reset.press('Enter');
    assert.notEqual(await input.inputValue(), sample, 'Reset uses the selected language');
    await selectLocaleFromOtherTab(page, language);
    assert.equal(await input.inputValue(), sample);
    assert.equal(await preview.textContent(), sample);
    assert.equal(await demo.locator('.mkt-example__footer a').getAttribute('href'), '/explore');
    assert.deepEqual(writes, [], 'Using the demo sends no write requests');
  } finally {
    page.off('request', trackRequests);
  }
}

async function verifyCatalog(context, page, base) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/pricing');
  const freeLink = page.locator('a[href="/explore?free=1"]');
  await freeLink.waitFor();
  const freeBox = await freeLink.boundingBox();
  assert(freeBox.y >= 0 && freeBox.y + freeBox.height <= 844);
  const directUrl = new URL(await freeLink.getAttribute('href'), base).href;
  const tab = await context.newPage();
  try {
    await tab.goto(directUrl);
    assert.equal(await tab.locator('#free-filter').isChecked(), true);
  } finally { await tab.close(); }
  await freeLink.click();
  const free = page.locator('#free-filter');
  const search = page.getByRole('searchbox');
  await free.waitFor({ state: 'attached' });
  assert.equal(await free.isChecked(), true);
  await page.reload();
  assert.equal(await free.isChecked(), true);
  assert.equal(await page.locator('.seasonal-shelf').isVisible(), false);
  await search.fill('qua cau tuyet');
  await page.locator('#catalog-grid .template-card__title').click();
  const returnLink = page.locator('.breadcrumb a');
  assert.match(await returnLink.getAttribute('href'), /free=1&q=qua\+cau\+tuyet/);
  await page.goBack();
  assert.equal(await search.inputValue(), 'qua cau tuyet');
  assert.equal(await free.isChecked(), true);
  const clearSearch = page.locator('#template-search-clear');
  assert.equal(await clearSearch.isEnabled(), true);
  await clearSearch.click();
  assert.equal(await search.inputValue(), '');
  assert.equal(await free.isChecked(), true, 'Clear search preserves other filters');
  assert.equal(await clearSearch.isDisabled(), true);
  assert.equal(await search.evaluate(input => input === input.ownerDocument.activeElement), true);
  assert.equal(new URL(page.url()).searchParams.has('q'), false);
  assert.equal(new URL(page.url()).searchParams.get('free'), '1');
  await page.locator('.catalog-reset').click();
  await page.waitForURL('**/explore');
  assert.equal(await free.isChecked(), false);
  // Thư viện chỉ còn 16 mẫu Originals nên không hiển thị kệ mẫu theo mùa cũ.
  assert.equal(await page.locator('.seasonal-shelf').count(), 0);
  await page.goBack();
  await page.waitForURL('**/pricing');
  await page.goto(base + '/explore');
  assert.equal(await free.isChecked(), false);
  await search.fill('hen nhau ben tach ca phe');
  assert.equal(await page.locator('#catalog-grid .template-card[data-template-id="coffee-catchup"]').count(), 1, 'Vietnamese search works without accents');
  await search.fill('khong-co-mau-nao-qa-20261126');
  await page.locator('#catalog-grid .empty-state').waitFor();
  await page.locator('[data-clear-search]').click();
  assert.equal(await search.inputValue(), '', 'Empty result has a working clear action');
  const filterToggle = page.locator('.catalog-filters__toggle');
  await filterToggle.click();
  await page.locator('.catalog-filter-group').filter({ has: page.locator('#card-type-filter') }).locator('summary').click();
  await page.locator('#card-type-filter').selectOption('invitation');
  const catalog = (await (await context.request.get(base + '/api/catalog/templates')).json()).templates;
  const invitations = new Set(catalog.filter(template => template.cardType === 'invitation').map(template => template.id));
  const ids = await page.locator('#catalog-grid .template-card').evaluateAll(cards => cards.map(card => card.dataset.templateId));
  assert(ids.length > 0 && ids.every(id => invitations.has(id)), 'Card-type selection filters by Catalog type');
  await page.locator('.catalog-reset').click();
  await filterToggle.click();
  const first = page.locator('#catalog-grid .template-card').first();
  const firstBox = await first.boundingBox();
  assert(firstBox.y < 844);
  await search.fill('buu thiep mua dong');
  const cover=first.locator('img');
  await cover.waitFor({state:'visible'});
  await cover.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>Boolean(globalThis.document.querySelector('#catalog-grid .template-card img[src]:not([data-cover-lazy])')));
  const retainedCover=await cover.elementHandle(),coverSource=await cover.getAttribute('src');
  const retained = await first.elementHandle();
  await search.fill('BUU THIEP MUA DONG');
  assert.equal(await first.evaluate((node, original) => node === original, retained), true);
  assert.equal(await cover.evaluate((node, original) => node === original, retainedCover),true);
  assert.equal(await cover.getAttribute('src'),coverSource);
  assert.equal(await first.evaluate(node => globalThis.getComputedStyle(node).animationName), 'none');
  await search.fill('');
  await page.locator('#catalog-pagination [data-page="2"]').first().press('Enter');
  await page.waitForFunction(() => globalThis.document.activeElement?.id === 'catalog-range');
  let failedCatalogRequests=0;
  await page.route('**/api/catalog/templates', route => {failedCatalogRequests++;return route.fulfill({ status: 503 });}, { times: 1 });
  // A normal catalog navigation now embeds its public data in HTML. Remove
  // only that bootstrap in this fixture to exercise a real API failure/retry.
  await page.route(url=>url.origin===base&&url.pathname==='/explore',async route=>{
    const response=await route.fetch(),html=await response.text();
    const body=html.replace(/<script type="application\/json" id="public-catalog-bootstrap">[\s\S]*?<\/script>/,'');
    assert.notEqual(body,html,'Catalog fixture must contain its public bootstrap');
    await route.fulfill({response,body});
  },{times:1});
  await page.reload();
  await page.getByRole('alert').locator('[data-action="retry-catalog"]').click();
  await page.locator('#catalog-grid .template-card').first().waitFor();
  assert.equal(failedCatalogRequests,1);
}
