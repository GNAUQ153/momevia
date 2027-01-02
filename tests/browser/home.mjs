import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import vi from '../../web/assets/locales/vi.json' with { type: 'json' };
import en from '../../web/assets/locales/en.json' with { type: 'json' };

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
          const heading = hero.getByRole('heading', {
            level: 1,
            name: messages['home.tet.title'].replace(/\s+/g, ' '),
          });
          // The Vietnamese HTML can paint before the client mounts the header and applies the selected locale.
          await headerAuth.waitFor();
          await heading.waitFor();
          const primary = hero.locator('[data-home-create]');
          const explore = hero.locator('[data-home-explore]');
          assert.equal(await explore.getAttribute('href'), '/explore');
          assert.equal(await page.locator('html').getAttribute('lang'), language);
          assert.equal(await page.locator('#announcement').textContent(), messages['home.tet.announcement']);
          assert.equal(await page.locator('.landing-collection, .mkt-journey, .landing-personalize').count(), 0);
          const guide = page.locator('.landing-guide__steps');
          const steps = guide.locator(':scope > li');
          assert.equal(await steps.count(), 3);
          for (const [index, key] of ['choose', 'personalize', 'send'].entries()) {
            assert((await steps.nth(index).locator('h3').textContent()).includes(messages[`home.steps.${key}.title`]));
            assert.equal(await steps.nth(index).locator('p').textContent(), messages[`home.steps.${key}.body`]);
          }
          // Đầu trang chỉ có nút hỗ trợ; nút Lên đầu trang ẩn cho đến khi cuộn xuống.
          assert.equal(await page.locator('.site-tools button:not([hidden])').count(), 1);
          const art = hero.locator('.tet-hero__art');
          await art.waitFor();
          // Ảnh dê ẩn đã bỏ khỏi đầu trang để không tải ảnh không hiện.
          assert.equal(await art.locator('.tet-hero__goat').count(), 0);
          await art.locator('.tet-hero__drum').evaluate((image) => image.decode());
          const [headingBox, primaryBox, exploreBox, artBox] = await Promise.all([
            heading.boundingBox(),
            primary.boundingBox(),
            explore.boundingBox(),
            art.boundingBox(),
          ]);
          assert(headingBox.y + headingBox.height <= primaryBox.y, 'Headline precedes the actions');
          assert(
            primaryBox.height >= 44 && exploreBox.height >= 44,
            'Both actions retain their minimum tap size',
          );
          assert(artBox.width > 100 && artBox.height > 100, 'The envelope artwork has layout space');
          assert(headingBox.y + headingBox.height <= artBox.y, 'Artwork follows the heading');
          assert(artBox.y + artBox.height <= primaryBox.y, 'Actions follow the artwork');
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
            await verifyPublishedCatalogSize(page, sets.length);
            await page.locator('.design-sets-filters [type="reset"]').click();
            await page.waitForURL(new URL('/explore', base).href);
            assert.equal(await page.locator('[name="cardType"]:checked').count(), 0);
            await verifyPublishedCatalogSize(page, sets.length);
            await page.goBack();
            await hero.waitFor();
          }
          if (width !== 390 && width !== 1440) continue;
          const collection = page.locator('[data-tet-collection]');
          await collection.waitFor({ state: 'visible' });
          // Chỉ hiện mẫu thật (admin chọn, hoặc hai bộ Tết dự phòng), không còn ô trống giữ chỗ.
          assert.equal(await collection.locator('.tet-collection__placeholder').count(), 0);
          assert.ok(await collection.locator('.tet-collection__card').count() >= 1);
          assert.equal(
            await collection.locator('.tet-collection__card:not([data-clone]) a[href="/design/new?selectedSet=tet-homecoming"]').count(),
            1,
          );
          await guide.scrollIntoViewIfNeeded();
          const guideImages = guide.locator('img');
          assert.equal(await guideImages.count(), 4);
          for (const image of await guideImages.all()) {
            await image.scrollIntoViewIfNeeded();
            await image.evaluate(node => node.decode());
          }
          const [chooseBox, personalizeBox, sendBox] = await Promise.all(
            [0, 1, 2].map(index => steps.nth(index).boundingBox()),
          );
          if (width === 1440) {
            assert.equal(chooseBox.y, personalizeBox.y);
            assert.equal(personalizeBox.y, sendBox.y);
          } else {
            assert(chooseBox.y < personalizeBox.y && personalizeBox.y < sendBox.y);
          }
          // Nút Hero mở popup chọn loại dùng chung với mọi nút tạo thiệp; mỗi loại dẫn tới trang trống.
          const choices = page.locator('dialog.create-dialog');
          await primary.click();
          await choices.waitFor({ state: 'visible' });
          for (const mode of ['greeting', 'invitation']) {
            assert.equal(
              await choices
                .locator(`a.create-choice--${mode}[href="/design/new?selectedSet=tet-homecoming&type=${mode}"]`)
                .count(),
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
        const guideAction = page.locator('.landing-guide__footer [data-home-create]');
        await guideAction.press('Enter');
        const guideChoices = page.locator('dialog.create-dialog[open]');
        await guideChoices.waitFor();
        for (const mode of ['greeting', 'invitation']) {
          assert.equal(await guideChoices.locator(`[data-mode="${mode}"]`).getAttribute('href'), '/design/new?type=' + mode);
        }
        await page.keyboard.press('Escape');
        await guideChoices.waitFor({ state: 'hidden' });
        assert(await guideAction.evaluate(node => node === node.ownerDocument.activeElement));
        await page.locator('.tet-hero [data-home-explore]').click();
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
    await verifyTetCollectionLoop(browser, base, sets);
    console.log(
      'PASS Browser home VI/EN: seven viewports, clickable occasion previews, Tet hero, December artwork, create choices, guide, legacy redirects.',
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

// Bộ sưu tập Tết xoay vòng: bản sao nối phía sau, tới mẫu cuối thì trượt tiếp về mẫu đầu thay vì nhảy ngược.
async function verifyTetCollectionLoop(browser, base, sets) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const chosen = sets.slice(0, 3).map((set) => ({ ...set, collections: ['tet'] }));
    await page.route('**/api/designs/studio-catalog?kind=set', (route) =>
      route.fulfill({ json: { sets: [...chosen, ...sets.slice(3)] } }),
    );
    await page.goto(base);
    const collection = page.locator('[data-tet-collection]');
    await collection.waitFor({ state: 'visible' });
    const cards = collection.locator('.tet-collection__card');
    const clones = collection.locator('.tet-collection__card[data-clone]');
    assert.equal(await cards.count(), 7);
    assert.equal(await clones.count(), 4);
    assert.deepEqual(
      await clones.evaluateAll((nodes) => [
        ...new Set(nodes.flatMap((node) => [node.getAttribute('aria-hidden'), ...[...node.querySelectorAll('a, button')].map((control) => control.tabIndex)])),
      ]),
      ['true', -1],
    );
    const track = collection.locator('.tet-collection__track');
    // Ô đầu tiên nằm trong khung cho biết mẫu đang đứng đầu.
    const leading = () =>
      track.evaluate((node) => {
        const left = node.getBoundingClientRect().left;
        const card = [...node.children].find((child) => child.getBoundingClientRect().left >= left - 2);
        return card.hasAttribute('data-clone') ? 'clone' : card.querySelector('h3').textContent;
      });
    const name = (set) => set.name?.vi || set.id;
    const previous = collection.locator('[data-tet-previous]');
    const next = collection.locator('[data-tet-next]');
    assert.equal(await previous.isEnabled(), true);
    assert.equal(await leading(), name(chosen[0]));
    await previous.click();
    await page.waitForFunction(() => globalThis.document.querySelector('.tet-collection__track').scrollLeft > 0);
    assert.equal(await leading(), name(chosen[2]));
    await next.click();
    await page.waitForFunction(() => globalThis.document.querySelector('.tet-collection__track').scrollLeft < 2);
    assert.equal(await leading(), name(chosen[0]));
  } finally {
    await page.close();
  }
}

async function verifyOccasionPointer(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    await page.goto(base);
    await page.locator('#site-header .nav-auth').waitFor();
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
