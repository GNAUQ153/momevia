import assert from 'node:assert/strict';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { assertTextContrast } from '../shared/text-contrast.mjs';

const time = '2026-11-24T14:30:00.000Z';
const expiresAt = '2027-01-15T00:00:00.000Z';
const drafts = [
  { id: 'draft-birthday', title: 'Thiệp sinh nhật cho Minh Anh', revision: 3, updatedAt: time },
  { id: 'draft-noel', title: 'Lời chúc Giáng sinh', revision: 1, updatedAt: time },
];
const more = { id: 'draft-wedding', title: 'Lời mời đám cưới cuối năm', revision: 2, updatedAt: time };
const planOrder = {
  id: '581ed727-c000-4f0a-900d-773fe2db0c89',
  code: '123456',
  status: 'paid',
  amountVnd: 49000,
  refundVnd: 0,
  createdAt: time,
  product: { kind: 'base', recipients: 20 },
  designTitle: 'Thiệp Tết nhà mình',
};

function gifts(base) {
  const active = {
    slug: 'sent-card',
    templateId: 'birthday',
    templateTitle: 'Tiệc sinh nhật',
    recipientName: 'Minh Anh',
    status: 'active',
    recipientMode: 'manual',
    expiresAt,
    url: base + '/g/sent-card',
    inviteUrl: base + '/g/sent-card?invite=test',
    access: { open: 'invite' },
    canRegift: true,
    replyCount: 2,
    unreadCount: 1,
    expiringSoon: true,
    renewalDays: 7,
  };
  const archived = {
    ...active,
    slug: 'archived-card',
    templateTitle: 'Lễ tốt nghiệp',
    recipientName: 'Bảo Trâm',
    status: 'expired',
    senderArchivedAt: time,
    replyCount: 0,
    unreadCount: 0,
  };
  return [active, archived];
}

async function routeWorkspace(page, base, { failFirst, empty }) {
  const allDrafts = [
    ...drafts,
    ...Array.from({ length: 10 }, (_, index) => ({
      ...drafts[0],
      id: 'draft-' + (index + 3),
      title: index === 9 ? more.title : 'Bản nháp ' + (index + 3),
    })),
  ];
  const [active, archived] = gifts(base);
  const allGifts = [
    active,
    ...Array.from({ length: 10 }, (_, index) => ({
      ...active,
      slug: 'sent-' + (index + 2),
      recipientName: 'Minh Anh',
    })),
    archived,
  ];
  const datasets = {
    drafts: allDrafts,
    gifts: allGifts,
    'card-plan-orders': [planOrder],
    trash: [{ ...more, archivedAt: time }],
  };
  let shouldFail = failFirst;
  const planRequests = [];
  await page.route('**/api/studio/**', (route) => {
    const url = new URL(route.request().url());
    const type = url.pathname.split('/').at(-1);
    assert(Object.hasOwn(datasets, type), `Missing Workspace fixture for ${url.pathname}`);
    if (type === 'drafts' && shouldFail) {
      shouldFail = false;
      return route.fulfill({ status: 503, json: { error: 'Test fixture request failed' } });
    }
    const query = url.searchParams.get('q');
    if (type === 'card-plan-orders') planRequests.push(url.searchParams);
    // Đơn mẫu đã thanh toán: lọc trạng thái khác thì không có đơn nào.
    const status = url.searchParams.get('status');
    const items = empty || (status && status !== 'paid') ? [] : !query ? datasets[type] : type === 'gifts' && query === 'bao tram' ? [archived] : [];
    const totalPages = Math.max(1, Math.ceil(items.length / 10));
    const current = Math.min(totalPages, Number(url.searchParams.get('page')));
    const offset = (current - 1) * 10;
    return route.fulfill({
      json: {
        items: items.slice(offset, offset + 10),
        pagination: { page: current, pageSize: 10, total: items.length, totalPages },
        ...(type === 'drafts' ? { latestDraft: empty ? null : drafts[0] } : {}),
        ...(type === 'gifts' && !query
          ? { stats: { gifts: empty ? 0 : allGifts.length, replies: 2, templates: 1 } }
          : {}),
      },
    });
  });
  return planRequests;
}

async function assertResponsive(page) {
  assert(
    await page.evaluate(() => {
      const { document } = globalThis;
      return document.documentElement.scrollWidth <= document.documentElement.clientWidth;
    }),
  );
}

async function assertWorkspaceLayout(page, desktop) {
  const content = page.locator('.studio-space__content');
  const filters = content.locator('[data-studio-filter]');
  const [sidebar, results, search, first, second] = await Promise.all([
    content.locator('.studio-space__sidebar').boundingBox(),
    content.locator('.studio-space__results').boundingBox(),
    content.locator('.studio-space__search').boundingBox(),
    filters.nth(0).boundingBox(),
    filters.nth(1).boundingBox(),
  ]);
  assert(sidebar && results && search && first && second);
  if (desktop) {
    assert(sidebar.x + sidebar.width < results.x);
    assert.equal(first.x, second.x);
    assert(first.y + first.height <= second.y);
    assert(Math.abs(search.x + search.width - results.x - results.width) <= 1);
  } else {
    assert(sidebar.y + sidebar.height <= results.y);
    assert.equal(first.y, second.y);
    assert(Math.abs(search.width - results.width) <= 1);
  }
}

async function assertStickyFilters(page) {
  await page.evaluate(() => {
    const layout = globalThis.document.querySelector('.studio-space__content');
    globalThis.scrollTo({ top: layout.getBoundingClientRect().top + globalThis.scrollY + 280, behavior: 'instant' });
  });
  const headerGap = await page.locator('.studio-space__sidebar').evaluate((sidebar) => {
    const nav = globalThis.document.getElementById('site-header').getBoundingClientRect();
    const position = sidebar.getBoundingClientRect();
    return position.top - nav.bottom;
  });
  assert(headerGap >= 0 && headerGap <= 20, 'The sidebar should stick just below the site header');
  await page.evaluate(() => globalThis.scrollTo({ top: 0, behavior: 'instant' }));
}

async function checkDraftTrash(browser, base, cookie) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await context.addCookies([cookie]);
    const page = await context.newPage();
    const title = 'Trash QA ' + randomUUID();
    const ids = [];
    for (const suffix of ['A', 'B']) {
      const response = await context.request.post(base + '/api/designs/designs', {
        data: {
          source: { kind: 'blank' },
          presetId: 'envelope-basic',
          editor: 'card',
          title: title + suffix,
          mutationId: randomUUID(),
        },
      });
      assert.equal(response.status(), 201);
      ids.push((await response.json()).design.id);
    }
    await page.goto(base + '/studio');
    const search = page.locator('[data-studio-search]');
    const drafts = page.locator('#studio-drafts-section');
    const trash = page.locator('#studio-trash-section');
    const openTrash = () => page.locator('[data-studio-filter="trash"]').click();
    const action = (section, name, id) => section.locator(`[data-action="${name}"][data-id="${id}"]`);
    // Thanh chọn nhiều chỉ hiện sau khi chọn một dòng; ô "Chọn tất cả" nằm trong thanh đó.
    const selectAll = async (section) => {
      await section.locator('[data-draft-select]').first().check();
      await section.locator('[data-draft-select-all]').check();
    };
    await search.fill(title);
    await page.getByRole('status').filter({ hasText: title }).waitFor();
    await drafts.getByRole('heading', { name: title + 'A' }).waitFor();
    await selectAll(drafts);
    page.once('dialog', (dialog) => dialog.accept());
    await drafts.locator('[data-action="delete-selected-drafts"]').click();
    await page.locator('[data-studio-empty]').waitFor();
    await openTrash();
    await trash.getByRole('heading', { name: title + 'B' }).waitFor();
    await action(trash, 'restore-design', ids[0]).click();
    await trash.getByRole('heading', { name: title + 'A' }).waitFor({ state: 'detached' });
    await page.locator('[data-studio-filter="drafts"]').click();
    // Xóa từng bản nằm trong menu ba chấm của dòng.
    await action(drafts, 'archive-design', ids[0]).waitFor({ state: 'attached' });
    await drafts
      .locator('.studio-row--draft')
      .filter({ has: page.locator(`[data-action="archive-design"][data-id="${ids[0]}"]`) })
      .locator('.studio-row__more summary')
      .click();
    page.once('dialog', (dialog) => dialog.accept());
    await action(drafts, 'archive-design', ids[0]).click();
    await page.locator('[data-studio-empty]').waitFor();
    await page.reload();
    await openTrash();
    await search.fill(title);
    await trash.getByRole('heading', { name: title + 'A' }).waitFor();
    const purge = action(trash, 'purge-design', ids[0]);
    page.once('dialog', (dialog) => dialog.dismiss());
    await purge.click();
    assert(await purge.isVisible());
    await assertResponsive(page);
    await selectAll(trash);
    page.once('dialog', (dialog) => dialog.accept());
    await trash.locator('[data-action="purge-selected-drafts"]').click();
    await page.locator('[data-studio-empty]').waitFor();
    for (const id of ids) {
      assert.equal((await context.request.get(base + '/api/designs/designs/' + id)).status(), 404);
      assert.equal((await context.request.post(base + '/api/designs/designs/' + id + '/restore')).status(), 404);
    }
  } finally {
    await context.close();
  }
}

export async function runWorkspaceBrowser(base, cookie) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    await checkDraftTrash(browser, base, cookie);
    for (const [language, width] of [
      ['vi', 1440],
      ['en', 390],
      ['vi', 320],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: 'reduce',
        colorScheme: width === 390 ? 'light' : 'dark',
      });
      try {
        await context.addCookies([cookie]);
        await context.addInitScript((locale) => globalThis.localStorage.setItem('momevia-locale', locale), language);
        const page = await context.newPage();
        const empty = width === 320;
        const planRequests = await routeWorkspace(page, base, { failFirst: width === 390, empty });
        await page.goto(base + '/studio', { waitUntil: 'domcontentloaded' });
        const hero = page.locator('.studio-space__hero');
        const heading = hero.locator('h1');
        await heading.waitFor();
        assert.equal((await heading.innerText()).trim(), language === 'en' ? 'My studio' : 'Không gian của tôi');
        const latest = hero.locator('[data-studio-resume]');
        const draftSection = page.locator('#studio-drafts-section');
        const summary = page.locator('[data-studio-results]');
        if (width === 390) {
          await draftSection.locator('[role="alert"]').waitFor();
          assert.equal(await latest.isVisible(), false);
          await draftSection.getByRole('button').click();
        }
        if (empty) {
          await Promise.all(
            ['drafts', 'gifts', 'plans'].map((section) => page.locator(`#sender-${section} .studio-empty`).waitFor()),
          );
          const hints = page.locator('.studio-empty p:visible');
          assert.equal(await hints.count(), 2);
          for (const colorScheme of ['dark', 'light']) {
            await page.emulateMedia({ colorScheme });
            await page.locator(`html[data-color-mode="${colorScheme}"]`).waitFor();
            await assertTextContrast(hints);
            await assertTextContrast(page.locator('.studio-empty strong:visible'));
          }
          assert.equal(await latest.isVisible(), false);
          await assertResponsive(page);
          continue;
        }

        await latest.waitFor();
        assert.equal(await latest.getAttribute('href'), '/design/' + drafts[0].id);
        assert.equal((await hero.locator('[data-studio-next-title]').innerText()).trim(), drafts[0].title);
        const search = page.locator('[data-studio-search]');
        const filter = (type) => page.locator('[data-studio-filter="' + type + '"]');
        const giftSection = page.locator('#sender-gifts');
        const planSection = page.locator('#sender-plans');
        const planLink = planSection.locator(`a[href="/studio/card-plan/${planOrder.id}"]`);
        const archive = giftSection.locator('.studio-archive');
        await planLink.waitFor();
        assert.equal(await page.locator('#sender-orders').count(), 0);
        const visibleCounts = filter('gifts').locator('[data-studio-count]');
        await visibleCounts.waitFor();
        assert.equal(await visibleCounts.innerText(), '12');
        await summary.filter({ hasText: /\b25\b/ }).waitFor();
        for (const section of [draftSection, giftSection]) {
          assert.equal(await section.locator('.my-gift').count(), 10);
          // Chế độ Tất cả chỉ xem trước 3 mục mỗi nhóm, không phân trang.
          assert.equal(await section.locator('.my-gift:visible').count(), 3);
          assert.equal(await section.locator('.studio-pagination').isVisible(), false);
        }
        const draftHeading = page.locator('#sender-drafts .studio-space__heading');
        assert.equal((await draftHeading.locator('[data-studio-section-count]').innerText()).trim(), '12');
        assert.equal(await page.locator('[data-studio-show="plans"]').isVisible(), false);
        assert.equal(await draftSection.locator('[data-draft-bulk]').isVisible(), false);
        await assertResponsive(page);
        await assertWorkspaceLayout(page, width >= 861);
        if (width >= 861) {
          // Phần thông tin của thẻ thiệp trải dưới tiêu đề (.my-gift-detail là display: contents nên đo dòng thông tin).
          const giftDetails = await giftSection.locator('.studio-row__meta').first().boundingBox();
          assert(giftDetails.width >= 250, 'The sidebar leaves enough room for the card details');
          await assertStickyFilters(page);
          await page.setViewportSize({ width: 900, height: 900 });
          await assertResponsive(page);
          await assertWorkspaceLayout(page, true);
          await page.setViewportSize({ width, height: 900 });
        }
        if (process.env.BROWSER_ARTIFACT_DIR) {
          await page.screenshot({
            path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'studio-' + language + '-' + width + '.png'),
            fullPage: true,
          });
        }

        await draftHeading.locator('[data-studio-show="drafts"]').click();
        assert.equal(await filter('drafts').getAttribute('aria-pressed'), 'true');
        assert.equal(await draftSection.locator('.my-gift:visible').count(), 10);
        assert.equal(await draftHeading.locator('[data-studio-show]').isVisible(), false);
        assert.equal(await giftSection.isVisible(), false);
        assert.equal(await filter('drafts').locator('[data-studio-count]').innerText(), '12');
        await draftSection.locator('[data-studio-page="2"]').click();
        await draftSection.getByRole('heading', { name: more.title }).waitFor();
        assert.equal(await draftSection.locator('.my-gift').count(), 2);
        assert.equal(await draftSection.locator('[data-studio-page="3"]').isDisabled(), true);
        assert.equal(await latest.getAttribute('href'), '/design/' + drafts[0].id);
        const options = draftSection.locator('.studio-row__more').first();
        await options.locator('summary').press('Enter');
        assert.equal(await options.locator('[data-action="duplicate-design"]').isVisible(), true);
        // Nút Xóa từng bản nằm trong menu ba chấm; thanh chọn nhiều chỉ hiện khi có bản nháp được chọn.
        const removeOne = options.locator('[data-action="archive-design"]');
        assert.equal(await removeOne.isVisible(), true);
        await assertTextContrast(removeOne);
        const bulk = draftSection.locator('[data-draft-bulk]');
        const bulkDelete = bulk.locator('[data-action="delete-selected-drafts"]');
        assert.equal(await bulk.isVisible(), false);
        await draftSection.locator('[data-draft-select]').first().check();
        await bulk.waitFor();
        assert.equal(await bulkDelete.isDisabled(), false);
        await draftSection.locator('[data-draft-select-all]').check();
        await assertTextContrast(bulkDelete);
        assert.equal(await draftSection.locator('[data-draft-select]:checked').count(), 2);
        await draftSection.locator('[data-draft-select]').first().uncheck();
        assert.equal(
          await draftSection.locator('[data-draft-select-all]').evaluate((node) => node.indeterminate),
          true,
        );
        await assertResponsive(page);

        const planTools = planSection.locator('[data-plan-tools]');
        assert.equal(await planTools.isVisible(), false);
        await filter('plans').click();
        assert.equal(await filter('plans').locator('[data-studio-count]').innerText(), '1');
        assert.equal(await planLink.isVisible(), true);
        assert.equal(await giftSection.isVisible(), false);
        assert.equal(await page.locator('[data-studio-filter="orders"]').count(), 0);
        // Dòng đơn mang tên gói và tên thiệp; thanh lọc chỉ hiện khi xem riêng nhóm đơn.
        const planRow = planSection.locator('.studio-row--order');
        assert.equal(
          (await planRow.locator('h3').innerText()).trim(),
          language === 'en' ? 'Plan for 20 recipients' : 'Gói 20 người nhận',
        );
        assert.match(await planRow.locator('.studio-row__card-title').innerText(), /Thiệp Tết nhà mình/);
        await planTools.waitFor();
        await assertTextContrast(planTools.locator('[data-plan-status="pending"]'));
        await assertTextContrast(planTools.locator('[aria-pressed="true"]'));
        await planTools.locator('[data-plan-status="pending"]').click();
        const clearPlans = planSection.locator('.studio-empty [data-plan-status=""]');
        await clearPlans.waitFor();
        assert.equal(planRequests.at(-1).get('status'), 'pending');
        // Cột trái vẫn giữ tổng số đơn chưa lọc.
        assert.equal(await filter('plans').locator('[data-studio-count]').innerText(), '1');
        assert.equal(await planTools.locator('[data-plan-status="pending"]').getAttribute('aria-pressed'), 'true');
        await clearPlans.click();
        await planLink.waitFor();
        assert.equal(planRequests.at(-1).has('status'), false);
        assert.equal(
          await planTools.locator('[data-plan-status=""]').evaluate((node) => node === globalThis.document.activeElement),
          true,
        );
        await planTools.locator('[data-plan-sort]').selectOption('oldest');
        await planLink.waitFor();
        assert.equal(planRequests.at(-1).get('sort'), 'oldest');
        await assertResponsive(page);

        await filter('gifts').click();
        assert.equal(await giftSection.locator('.my-gift').count(), 10);
        await giftSection.locator('[data-studio-page="2"]').click();
        await archive.waitFor();
        await assertTextContrast(archive.locator('summary').first());
        assert.equal(await giftSection.locator('.my-gift').count(), 2);
        await giftSection.locator('[data-studio-page="1"]').click();
        const sent = giftSection
          .locator('.studio-row--gift')
          .filter({ has: page.locator('[data-action=gift-inbox][data-id=sent-card]') });
        await sent.waitFor();
        assert.equal(await sent.locator('[data-action="gift-inbox"]').isVisible(), true);
        assert.equal(await sent.locator('a[href="/success/sent-card"]').isVisible(), true);
        assert.equal(await sent.locator('.studio-row__warning [data-action="renew-gift"]').isVisible(), true);
        await sent.locator('summary').click();
        const copyLink = sent.locator('[data-action="copy-link"]');
        assert.equal(await copyLink.isVisible(), true);
        await assertTextContrast(sent.locator('.studio-row__danger'));
        await copyLink.hover();
        await copyLink.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
        await assertTextContrast(copyLink);
        assert.equal(await copyLink.getAttribute('data-value'), base + '/g/sent-card?invite=test');
        await assertResponsive(page);

        await page.route('**/api/gifts/gifts/mine/sent-card/replies', (route) =>
          route.fulfill({
            json: { replies: [{ id: 'sample', name: 'Mai', message: 'Chúc mừng!', createdAt: time }] },
          }),
        );
        await sent.locator('[data-action="gift-inbox"]').click();
        const reply = page.locator('.dialog .reply-item');
        await reply.waitFor();
        await assertTextContrast(reply.locator('strong, span, p, .reply-avatar'));
        await page.locator('.dialog-close').click();

        await search.fill('bao tram');
        const found = giftSection.getByRole('heading', { name: 'Lễ tốt nghiệp' });
        await found.waitFor();
        assert(await archive.evaluate((element) => element.open));
        assert.equal(await sent.isVisible(), false);
        await search.fill('no-such-item');
        const emptyResults = page.locator('[data-studio-empty]');
        await emptyResults.waitFor();
        await assertTextContrast(emptyResults.locator('p'));
        await emptyResults.locator('[data-studio-reset]').click();
        assert.equal(await search.inputValue(), '');
        assert.equal(await filter('all').getAttribute('aria-pressed'), 'true');
        await giftSection.locator('[data-studio-page="2"]').waitFor({ state: 'attached' });
        assert.equal(await giftSection.locator('.studio-pagination').isVisible(), false);
        assert.equal(await archive.count(), 0);
        await assertResponsive(page);
      } finally {
        await context.close();
      }
    }
    console.log('PASS Studio browser: sticky sidebar, right-aligned search, mobile layout, pagination and search.');
  } finally {
    await browser.close();
  }
}
