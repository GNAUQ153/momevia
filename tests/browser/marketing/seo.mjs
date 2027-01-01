import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { chromium } from 'playwright';
import { selectHeaderLocale } from '../shared/site-locale.mjs';

const site = 'https://momevia.io.vn';
const occasions = [
  { path: '/thiep-sinh-nhat', style: 'birthday', mode: 'greeting' },
  { path: '/thiep-moi-sinh-nhat', style: 'birthday', mode: 'invitation' },
  { path: '/thiep-cuoi', style: 'wedding', mode: 'invitation' },
];
const editorialPaths = ['/huong-dan-tao-thiep-online', '/loi-chuc-sinh-nhat', '/en/birthday-cards'];
const cta = ({ style, mode }) => `/explore?style=${style}&cardType=${mode}`;
const canonical = 'head link[rel="canonical"]';
const robots = 'head meta[name="robots"]';
const catalogSets = /\/api\/designs\/studio-catalog\?kind=set(?:&|$)/;
const syntheticTitle = 'Thiệp kiểm thử từ trang theo dịp';

async function shot(page, name) {
  if (process.env.BROWSER_ARTIFACT_DIR) {
    await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, `seo-${name}.png`), animations: 'disabled' });
  }
}

async function expectCurrentPage(page, route) {
  await page.locator('main h1').waitFor();
  await page.waitForFunction(expected => globalThis.document.querySelector('head link[rel="canonical"]')?.href === expected,
    site + route);
  assert.equal(await page.locator('h1').count(), 1, route);
  assert.equal(await page.locator(canonical).count(), 1, route);
  assert.equal(await page.locator('head meta[name="description"]').count(), 1, route);
  assert.equal(await page.locator(robots).evaluateAll(nodes => nodes.some(node => node.content.includes('noindex'))), false, route);
}

async function expectFiltered(page) {
  await page.waitForFunction(() => globalThis.document.querySelector('head meta[name="robots"]')?.content.includes('noindex'));
  const url = await page.locator(canonical).evaluateAll(links => links.map(link => link.href));
  assert(!url.includes(site + '/'), 'Filtered Explore never claims the home canonical');
}

async function openFilteredCatalog(page, base, occasion, { fromHome = false } = {}) {
  await page.goto(base + (fromHome ? '/' : occasion.path), { waitUntil: 'domcontentloaded' });
  if (fromHome) {
    await page.locator(`#site-footer a[href="${occasion.path}"]`).first().click();
    await page.waitForURL(base + occasion.path);
  }
  await expectCurrentPage(page, occasion.path);
  await page.locator(`main a[href="${cta(occasion)}"]`).first().click();
  await page.waitForURL(base + cta(occasion));
  await expectFiltered(page);
  const visibleSets = page.locator('.design-sets-results .design-set:not([hidden])');
  const card = visibleSets.filter({ has: page.locator('[data-set-preview]:enabled') }).first();
  await card.waitFor();
  const dimensions = await visibleSets.evaluateAll(cards => cards.map(card => ({
    mode: card.dataset.mode, themes: card.dataset.themes.split(' '),
  })));
  assert(dimensions.every(card => card.mode === occasion.mode && card.themes.includes(occasion.style)),
    `Explore cards match ${occasion.style}/${occasion.mode}`);
  const use = card.locator('.design-set__use');
  const selected = new URL(await use.getAttribute('href'), base).searchParams.get('selectedSet');
  assert(selected, 'Explore link preserves selected set');
  await card.locator('[data-set-preview]').click();
  const preview = page.locator('dialog.cs-preview[open]');
  await preview.waitFor();
  await preview.locator('[data-editor-action="preview-close"]').click();
  await use.click();
  const chooser = page.locator('dialog.create-dialog[open]');
  if (await chooser.isVisible()) await chooser.locator(`.create-choice--${occasion.mode}`).click();
  await page.locator('.cs-studio .editor-title').waitFor();
  return selected;
}

async function editAndReadDraft(page, base, occasion, selected) {
  await page.waitForURL(/\/design\/[a-f0-9-]{36}$/);
  const id = new URL(page.url()).pathname.split('/').at(-1);
  const studio = page.locator('.cs-studio');
  const start = page.locator('dialog.cs-start[open]');
  if (await start.isVisible()) await start.locator('.cs-mode-choice[data-mode="sections"]').click();
  const content = studio.locator('.cs-rail__item[data-tab="card"]');
  if ((await content.getAttribute('aria-expanded')) !== 'true') await content.click();
  await studio.locator('[data-send-details]').waitFor();
  const binding = name => studio.locator(`[data-card-binding="${name}"]:visible`);
  if (await binding('recipientName').isVisible()) await binding('recipientName').fill('Người nhận kiểm thử');
  await binding('senderName').fill('Người gửi kiểm thử');
  await binding('message').fill('Lời nhắn tổng hợp dùng trong fixture SEO.');
  const title = studio.locator('.editor-title');
  const expectedTitle = syntheticTitle + ' · ' + occasion.mode;
  const saved = page.waitForResponse(response => response.url() === `${base}/api/designs/designs/${id}/save` &&
    response.request().postDataJSON()?.title === expectedTitle);
  await title.fill(expectedTitle);
  await title.blur();
  assert.equal((await saved).status(), 200);
  await page.locator('.editor-save-status[data-tone="saved"]').waitFor();
  const result = await page.request.get(base + '/api/designs/designs/' + id);
  assert.equal(result.status(), 200);
  const { design } = await result.json();
  assert.equal(design.title, expectedTitle);
  assert.equal(design.selectedCardTemplate, selected);
  assert.equal(design.document.cardStudio.mode, occasion.mode);
  assert.equal(design.document.bindings.senderName.value, 'Người gửi kiểm thử');
  assert.equal(design.document.bindings.message.value, 'Lời nhắn tổng hợp dùng trong fixture SEO.');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await title.waitFor();
  assert.equal(await title.inputValue(), design.title);
  return id;
}

async function publishFixture(page, base, id) {
  const preflight = page.waitForResponse(response => response.url() === `${base}/api/designs/designs/${id}/preflight`);
  const review = page.locator('dialog.cs-event-review[open]');
  const next = Promise.race([preflight.then(() => 'preflight'), review.waitFor().then(() => 'review')]);
  await page.locator('.cs-studio [data-editor-action="publish"]').first().click();
  if (await next === 'review') await review.getByRole('button', { name: 'Tiếp tục với bản hiện tại' }).click();
  const reply = await preflight;
  assert.equal(reply.status(), 200);
  const result = await reply.json();
  assert.equal(result.canPublish, true, JSON.stringify(result.blockers?.map(blocker => [blocker.path, blocker.code])));
  const dialog = page.getByRole('dialog', { name: 'Xuất bản thiệp', exact: true });
  await dialog.waitFor();
  const send = dialog.getByRole('combobox', { name: /^(Gửi hồi đáp|Xác nhận tham dự)/ });
  if (await send.inputValue() !== 'disabled') await send.selectOption('disabled');
  assert.equal(await send.inputValue(), 'disabled');
  await dialog.getByRole('button', { name: 'Xuất bản và lấy link' }).click();
  await page.waitForURL(/\/success\//);
}

async function checkGiftShell(context, origin, pathname, { success = false } = {}) {
  for (const query of success ? [''] : ['', '?invite=synthetic-seo-qa', '?r=synthetic-seo-qa']) {
    const reply = await context.request.get(origin + pathname + query);
    assert.equal(reply.status(), 200);
    assert.equal(reply.headers()['cache-control'], 'private, no-store');
    assert.equal(reply.headers()['x-robots-tag'], 'noindex, nofollow, noarchive');
    const raw = await reply.text();
    assert.doesNotMatch(raw, /rel="canonical"|application\/ld\+json|class="landing-hero|synthetic-seo-qa/);
    if (query || success) assert.doesNotMatch(raw, /property="og:url"/);
    else {
      assert.match(raw, /property="og:url"/);
      assert.match(raw, /\/share-preview\.jpg/);
      assert.match(raw, /(?:reader-[A-Z0-9]+\.css|app-fonts\.css)/);
    }
  }
}

async function checkNavigation(page, base) {
  await page.goto(base + '/explore?utm_source=seo-qa', { waitUntil: 'domcontentloaded' });
  await expectCurrentPage(page, '/explore');
  const heading = await page.locator('main h1').innerText();
  await selectHeaderLocale(page, 'en');
  await page.waitForFunction(prior => globalThis.document.querySelector('main h1')?.textContent.trim() !== prior, heading);
  await expectCurrentPage(page, '/explore');
  await selectHeaderLocale(page, 'vi');
  await page.locator('.design-filter:has(input[name="cardType"][value="greeting"])').click();
  await page.waitForURL(url => url.searchParams.get('cardType') === 'greeting');
  await expectFiltered(page);
  await page.locator('[data-design-filters-reset]').click();
  await page.waitForURL(base + '/explore?utm_source=seo-qa');
  await expectCurrentPage(page, '/explore');
  const page2 = page.locator('.pagination__number[data-page="2"]');
  await page2.click();
  await page.waitForURL(url => url.searchParams.get('page') === '2');
  await expectFiltered(page);
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  await page.locator(`#site-footer a[href="${occasions[0].path}"]`).first().click();
  await page.waitForURL(base + occasions[0].path);
  await expectCurrentPage(page, occasions[0].path);
  assert.equal(await page.evaluate(() => performance.timeOrigin), documentStart, 'Editorial links remain SPA links');
  await page.goBack();
  await page.waitForURL(url => url.pathname === '/explore' && url.searchParams.get('page') === '2');
  await expectFiltered(page);
  await page.goForward();
  await expectCurrentPage(page, occasions[0].path);
  await page.locator('header a[href="/login"]').first().click();
  await page.waitForURL(base + '/login');
  await page.locator('#email-login-form').waitFor();
  await page.waitForFunction(() => globalThis.document.querySelector('head meta[name="robots"]')?.content.includes('noindex'));
  assert.equal(await page.locator(canonical).count(), 0);
  assert.equal(await page.locator('head meta[property="og:image"]').count(), 0);
  await page.goBack();
  await expectCurrentPage(page, occasions[0].path);
  const alias = await page.goto(base + '/community?mode=greeting&offset=9');
  assert(alias?.ok());
  await page.waitForURL(url => url.pathname === '/explore' &&
    url.searchParams.get('cardType') === 'greeting' && url.searchParams.get('page') === '2');
  const bad = await page.goto(base + '/explore/sai', { waitUntil: 'domcontentloaded' });
  assert.equal(bad?.status(), 404);
  assert.equal(await page.locator(canonical).count(), 0);
  console.log('PASS SEO QA03/04 Chromium: locale, head, filters, pagination, UTM, history, legacy alias and 404');
}

async function checkWithoutJavaScript(browser, base) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    javaScriptEnabled: false, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === base && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  try {
    const page = await context.newPage();
    const routes = ['/', '/explore', '/about', ...occasions.map(occasion => occasion.path), ...editorialPaths];
    const titles = new Set();
    const descriptions = new Set();
    for (const route of routes) {
      const result = await page.goto(base + route, { waitUntil: 'domcontentloaded' });
      assert.equal(result?.status(), 200, route);
      await expectCurrentPage(page, route);
      titles.add(await page.title());
      descriptions.add(await page.locator('head meta[name="description"]').getAttribute('content'));
      const image = await page.locator('head meta[property="og:image"]').getAttribute('content');
      assert(image.startsWith(site + '/assets/'), route);
      assert.equal(await page.locator('head meta[name="twitter:card"]').count(), 1, route);
      const types = await page.locator('script[type="application/ld+json"]').evaluateAll(scripts => scripts.map(script => JSON.parse(script.textContent)['@type']));
      if (route === '/') assert(types.includes('WebSite'));
      if (editorialPaths.includes(route)) {
        assert(types.includes('BreadcrumbList'), route);
        assert.equal(await page.locator('html').getAttribute('lang'), route.startsWith('/en/') ? 'en' : 'vi');
        await page.locator('main [data-seo-cta]').waitFor();
        await shot(page, `${route.slice(1).replaceAll('/', '-')}-mobile-no-js`);
      }
      if (route === '/') await shot(page, 'g4-home-mobile-no-js');
      const occasion = occasions.find(occasion => occasion.path === route);
      if (occasion) {
        assert(types.includes('BreadcrumbList'), route);
        const link = page.locator(`main a[href="${cta(occasion)}"]`).first();
        await link.waitFor();
        const bounding = await link.boundingBox();
        assert(bounding && bounding.x >= 0 && bounding.x + bounding.width <= 391, route);
        await shot(page, `${route.slice(1)}-mobile-no-js`);
      }
    }
    assert.equal(titles.size, routes.length);
    assert.equal(descriptions.size, routes.length);
    console.log(`PASS SEO QA02 Chromium 390 touch emulation: ${routes.length} documents, no JS/API, unique metadata, visible content and real CTAs`);
  } finally {
    await context.close();
  }
}

async function checkEditorialNavigation(browser, base) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [];
  const publicApi = new Set(['/api/auth/me', '/api/auth/providers', '/api/designs/studio-catalog', '/api/designs/studio-featured']);
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base || !['GET', 'HEAD'].includes(request.method())) return route.abort();
    if (url.pathname.startsWith('/api/') && !publicApi.has(url.pathname)) return route.fulfill({ status: 503, json: {} });
    return route.continue();
  });
  try {
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/');
    await page.locator('header [data-locale-select]').waitFor({ state: 'attached' });
    const css = page.locator('#app-fonts');
    const homeCss = await css.getAttribute('data-home-css');
    if (homeCss) {
      assert.equal(await css.getAttribute('href'), homeCss);
      assert.equal(await page.locator('[data-full-styles-ready]').count(), 0);
    }
    await page.locator('.tet-hero__drum').evaluate((image) => image.decode());
    await shot(page, 'g4-home-desktop');
    await page.locator('[data-home-explore]').click();
    await expectCurrentPage(page, '/explore');
    if (homeCss) await page.locator('[data-full-styles-ready]').waitFor({ state: 'attached' });
    await page.locator('#site-footer a[href="/huong-dan-tao-thiep-online"]').click();
    await expectCurrentPage(page, '/huong-dan-tao-thiep-online');
    await page.locator('[data-seo-cta]').click();
    await expectCurrentPage(page, '/explore');

    await page.locator('#site-footer a[href="/loi-chuc-sinh-nhat"]').click();
    await expectCurrentPage(page, '/loi-chuc-sinh-nhat');
    assert.equal(await page.locator('main blockquote').count(), 8);
    await page.locator('[data-seo-cta]').click();
    await page.waitForURL(base + '/explore?style=birthday&cardType=greeting');
    await expectFiltered(page);

    const vi = '/thiep-sinh-nhat', en = '/en/birthday-cards';
    await page.goto(base + vi);
    await expectCurrentPage(page, vi);
    // Hàng "Mẫu gợi ý" chỉ lấy tối đa 3 bộ đúng loại thiệp và dịp của trang; lời chúc mẫu có nút Sao chép.
    const suggested = page.locator('[data-seo-suggested]:not([hidden]) .design-set');
    await suggested.first().waitFor();
    const picks = await suggested.evaluateAll(cards => cards.map(card => ({ mode: card.dataset.mode, themes: card.dataset.themes.split(' ') })));
    assert(picks.length >= 1 && picks.length <= 3, 'Suggested sets stay within three cards');
    assert(picks.every(card => card.mode === 'greeting' && card.themes.includes('birthday')), 'Suggested sets match the page occasion');
    await page.locator('[data-seo-suggested] [data-set-preview]:enabled').first().waitFor();
    assert.equal(await page.locator('main [data-seo-copy]:not([hidden])').count(), 2);
    // Không còn link ngôn ngữ trong bài: đổi bằng nút VI/EN trên đầu trang, vẫn mở đúng bản kia của trang.
    assert.equal(await page.locator('main a[hreflang]').count(), 0);
    await selectHeaderLocale(page, 'en');
    await page.waitForURL(base + en);
    await expectCurrentPage(page, en);
    await page.getByRole('heading', { name: 'Create a birthday greeting card online', exact: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(await page.locator('main h1').innerText(), 'Create a birthday greeting card online');
    assert.equal(await page.locator('head link[hreflang="vi"]').getAttribute('href'), site + vi);
    await page.locator('[data-seo-cta]').click();
    await page.waitForURL(base + '/explore?style=birthday&cardType=greeting');
    await expectFiltered(page);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.goBack();
    await expectCurrentPage(page, en);
    await selectHeaderLocale(page, 'vi');
    await page.waitForURL(base + vi);
    await expectCurrentPage(page, vi);
    assert.equal(await page.locator('html').getAttribute('lang'), 'vi');

    // Trang SEO cố định ngôn ngữ không ghi đè lựa chọn đã lưu (vi): rời trang tiếng Anh thì giao diện về tiếng Việt.
    await page.goto(base + en);
    await expectCurrentPage(page, en);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.locator('header a.brand[href="/"]').click();
    await expectCurrentPage(page, '/');
    await page.locator('html[lang="vi"]').waitFor();
    assert.equal(await page.locator('header [data-locale-select]').inputValue(), 'vi');
    // Đang xem tiếng Anh thì liên kết trang sinh nhật mở bản tiếng Anh, không kéo giao diện sang tiếng Việt.
    await page.goto(base + '/explore');
    await expectCurrentPage(page, '/explore');
    await selectHeaderLocale(page, 'en');
    await page.locator('html[lang="en"]').waitFor();
    await page.locator('#site-footer a[href="/thiep-sinh-nhat"]').first().click();
    await expectCurrentPage(page, en);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.deepEqual(errors, []);
    console.log('PASS G4–G6 Chromium: Home styles, two editorial journeys, reciprocal locale pages, SPA, history and Explore handoff');
  } finally {
    await context.close();
  }
}

export async function runSeoEditorialBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined, headless: true });
  try {
    await checkWithoutJavaScript(browser, base);
    await checkEditorialNavigation(browser, base);
  } finally {
    await browser.close();
  }
}

async function checkCatalogFaults(page, base) {
  const pending = page.waitForRequest(request => catalogSets.test(request.url()));
  const catalog = Promise.withResolvers();
  await page.route(catalogSets, async route => {
    await catalog.promise;
    await route.fulfill({ json: { sets: [] } });
  });
  try {
    await page.goto(base + '/explore', { waitUntil: 'domcontentloaded' });
    await pending;
    await expectCurrentPage(page, '/explore');
    await page.locator(`#site-footer a[href="${occasions[0].path}"]`).first().waitFor();
  } finally {
    catalog.resolve();
  }
  await page.locator('[data-design-sets-empty]').waitFor();
  assert.equal(await page.locator('.design-sets-results .design-set').count(), 0);
  await page.unroute(catalogSets);
  await page.route(catalogSets, route => route.fulfill({ status: 503, json: { code: 'SEO_QA_SIMULATED_UNAVAILABLE' } }));
  let blockedImages = 0;
  await page.route('**/*', route => {
    if (route.request().resourceType() !== 'image') return route.fallback();
    blockedImages++;
    return route.abort();
  });
  const suggestedUnavailable = page.waitForResponse(response => catalogSets.test(response.url()) && response.status() === 503);
  await page.goto(base + occasions[0].path, { waitUntil: 'domcontentloaded' });
  await expectCurrentPage(page, occasions[0].path);
  await suggestedUnavailable;
  assert.equal(await page.locator('[data-seo-suggested]').isHidden(), true, 'Suggested row stays hidden when the catalog is down');
  const unavailable = page.waitForResponse(response => catalogSets.test(response.url()) && response.status() === 503);
  await page.locator(`main a[href="${cta(occasions[0])}"]`).first().click();
  await page.waitForURL(base + cta(occasions[0]));
  await expectFiltered(page);
  await unavailable;
  await page.locator('main h1').waitFor();
  assert.equal(await page.locator('main h1').count(), 1);
  assert(blockedImages > 0);
  console.log('PASS SEO QA06 Chromium: headline and navigation during slow/empty/503 catalog and missing images');
}

async function checkHiddenCatalog(base, guest, admin) {
  const id = randomUUID();
  const itemUrl = `${base}/api/designs/admin/studio-catalog/set/${id}`;
  const duplicate = await admin.request.post(itemUrl + '/duplicate', { data: { sourceId: 'y2k-starlight' } });
  assert.equal(duplicate.status(), 200);
  const draft = (await duplicate.json()).item;
  const catalog = async () => {
    const reply = await guest.request.get(base + '/api/designs/studio-catalog?kind=set');
    assert.equal(reply.status(), 200);
    return (await reply.json()).sets;
  };
  assert(!(await catalog()).some(set => set.id === id));
  const command = (action, expectedRevision) => admin.request.post(itemUrl + '/' + action, {
    data: { expectedRevision, reason: 'operational_correction' },
  });
  const published = await command('publish', draft.revision);
  assert.equal(published.status(), 200);
  const live = (await published.json()).item;
  assert((await catalog()).some(set => set.id === id && set.revision === live.publishedRevision));
  assert.equal((await command('hide', draft.revision)).status(), 409);
  assert.equal((await command('hide', live.revision)).status(), 200);
  assert(!(await catalog()).some(set => set.id === id));
  const html = await (await guest.request.get(base + occasions[0].path)).text();
  assert(!html.includes(id));
  console.log('PASS SEO QA06 fixture: draft excluded, published revision visible, stale action denied, hidden set excluded from catalog and static HTML');
}

/** The existing architecture runner supplies synthetic JSON storage, sessions, and a loopback-only origin. */
export async function runSeoBrowser(base, senderCookie, adminCookie) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined, headless: true });
  const errors = [];
  async function context(viewport, cookie) {
    const mobile = viewport.width === 390;
    const result = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile,
      reducedMotion: 'reduce', serviceWorkers: 'block' });
    result.setDefaultTimeout(18000);
    await result.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    result.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    if (cookie) await result.addCookies([cookie]);
    return result;
  }
  try {
    await checkWithoutJavaScript(browser, base);
    await checkEditorialNavigation(browser, base);
    const navigation = await context({ width: 1440, height: 900 });
    await checkNavigation(await navigation.newPage(), base);
    await navigation.close();
    for (const occasion of occasions) {
      const mobile = await context({ width: 390, height: 844 });
      const guest = await mobile.newPage();
      const guestSet = await openFilteredCatalog(guest, base, occasion, { fromHome: true });
      const guestUrl = new URL(guest.url());
      assert.equal(guestUrl.pathname, '/design/new');
      assert.equal(guestUrl.searchParams.get('selectedSet'), guestSet);
      assert.equal(guestUrl.searchParams.get('type'), occasion.mode);
      const title = guest.locator('.cs-studio .editor-title');
      await title.fill('Bản nháp khách SEO QA');
      await guest.locator('.editor-save-status[data-tone="guest"]').waitFor({ state: 'attached' });
      guest.once('dialog', dialog => dialog.accept());
      await guest.reload({ waitUntil: 'domcontentloaded' });
      await title.waitFor();
      assert.equal(await title.inputValue(), 'Bản nháp khách SEO QA');
      await mobile.close();
      console.log(`PASS SEO QA05 Chromium 390: ${occasion.path} Guest preview, selection, local edit and reopen`);
    }

    const desktop = await context({ width: 1440, height: 900 }, senderCookie);
    const sender = await desktop.newPage();
    const recipientContext = await context({ width: 390, height: 844 });
    const recipient = await recipientContext.newPage();
    const admin = await context({ width: 1024, height: 768 }, adminCookie);
    for (const occasion of occasions) {
      const selected = await openFilteredCatalog(sender, base, occasion);
      const draft = await editAndReadDraft(sender, base, occasion, selected);
      await publishFixture(sender, base, draft);
      const share = new URL(await sender.locator('#share-link').inputValue());
      assert.equal(share.origin, base, 'Synthetic share stays inside the fixture');
      const actual = await recipient.goto(share.href, { waitUntil: 'domcontentloaded' });
      assert.equal(actual?.status(), 200);
      const player = recipient.locator('.cs-player');
      const gate = recipient.locator('[data-recipient-gate]');
      const readerReady = await Promise.race([player.waitFor().then(() => 'player'), gate.waitFor().then(() => 'gate')]);
      if (readerReady === 'gate') {
        await gate.getByLabel('Tên bạn muốn ghi trên thiệp').fill('Người nhận kiểm thử');
        await gate.getByRole('button', { name: 'Mở thiệp', exact: true }).click();
      }
      await player.waitFor();
      if (occasion === occasions[0]) {
        await checkGiftShell(recipientContext, base, share.pathname);
        await checkGiftShell(desktop, base, share.pathname);
        await checkGiftShell(admin, base, share.pathname);
        await checkGiftShell(desktop, base, new URL(sender.url()).pathname, { success: true });
        await player.locator('.cs-env__seal').tap();
        await player.locator('.cs-player__read').tap();
        await player.locator('.cs-viewer__card').waitFor();
        await shot(recipient, 'synthetic-gift-reader-mobile');
      }
      console.log(`PASS SEO QA05 Chromium 1440: ${occasion.path} preview, selection, save, reopen and loopback share`);
    }
    assert.deepEqual(errors, []);
    console.log('PASS SEO QA07 Chromium: synthetic gift across guest/Sender/Admin, SEO and token isolation');

    await checkHiddenCatalog(base, recipientContext, admin);
    const faultContext = await context({ width: 390, height: 844 });
    await checkCatalogFaults(await faultContext.newPage(), base);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
