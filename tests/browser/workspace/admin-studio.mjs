import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { chromium } from 'playwright';

const templateUrl = /\/admin\/studio-catalog\/set\/[0-9a-f-]{36}\/new\?/;

/** Admin chỉ soạn và xuất bản mẫu: mọi lối tạo thiệp mở Studio mẫu, bản nháp cá nhân không có nút gửi. */
export async function runAdminStudioBrowser(base, cookie) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await context.addCookies([cookie]);
    const page = await context.newPage();
    const errors = [],
      planRequests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      // Chỉ đếm lời gọi API gói thiệp; tệp mã tĩnh card-plan.js/css tải từ bộ nhớ đệm hay không tùy lượt chạy.
      if (page.url().includes('/design/') && request.url().includes('/api/designs/card-plan'))
        planRequests.push(request.url());
    });
    const action = (name) => page.locator(`.cs-topbar [data-editor-action="${name}"]`);
    const popup = page.locator('dialog.create-dialog.create-dialog--template[open]');

    // The seasonal hero starts a blank template once Admin identity resolves.
    const identity = Promise.withResolvers();
    await page.route('**/api/auth/me', async route => {
      await identity.promise;
      await route.continue();
    });
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      assert.equal(await page.locator('.landing-actions [data-home-create]').isDisabled(), true);
    } finally {
      identity.resolve();
    }
    for (const mode of ['invitation', 'greeting']) {
      await page.locator('.landing-actions [data-home-create]').click();
      const href = await popup.locator(`.create-choice--${mode}`).getAttribute('href');
      assert.match(href, templateUrl);
      const params = new URL(href, base).searchParams;
      assert.equal(params.get('kind'), 'set');
      assert.equal(params.get('type'), mode);
      assert.equal(params.has('from'), false);
      await popup.locator('[data-create-dialog-close]').click();
    }

    const birthday = page.locator('[data-occasions] [data-occasion="birthday"]');
    await birthday.locator('.landing-occasion').hover();
    await birthday.getByRole('link', { name: 'Kỷ niệm sinh nhật', exact: true }).click();
    await page.waitForURL(base + '/admin/studio-catalog/set/birthday-photo-keepsake/edit');
    await page.locator('.cs-studio .cs-env').first().waitFor();
    assert.equal(await page.locator('.cs-topbar .editor-title').inputValue(), 'Kỷ niệm sinh nhật');
    assert.equal((await action('publish').innerText()).trim(), 'Xuất bản mẫu');
    assert.equal(await popup.count(), 0);

    // Link dùng bộ chưa chọn loại cũng phải vào trình soạn mẫu của Admin.
    await page.goto(base + '/design/new?selectedSet=editorial-noir');
    await page.locator('[data-card-mode="invitation"]').click();
    await page.waitForURL(templateUrl);
    assert.equal(new URL(page.url()).searchParams.get('from'), 'editorial-noir');
    await action('set-cover').waitFor();
    await action('save-draft').waitFor();
    assert.equal((await action('publish').innerText()).trim(), 'Xuất bản mẫu');

    // "Dùng bộ này" dựng mẫu mới từ bộ đã chọn, lưu rồi xuất bản.
    await page.goto(base + '/explore');
    const use = page.locator('.design-sets-results [data-design-set-name][href*="selectedSet=cherry-post"]');
    await use.waitFor({ state: 'attached' });
    for (let next = 2; !(await use.isVisible()); next++)
      await page.locator(`.pagination__number[data-page="${next}"]`).click();
    await use.click();
    await popup.getByText('Cherry Post', { exact: false }).waitFor();
    await popup.locator('.create-choice--greeting').click();
    await page.waitForURL(templateUrl);
    assert.equal(new URL(page.url()).searchParams.get('from'), 'cherry-post');
    await page.locator('.cs-studio .cs-env').first().waitFor();
    const setId = new URL(page.url()).pathname.split('/')[4];
    assert.equal(await page.locator('.cs-topbar .editor-title').inputValue(), 'Cherry Post (bản sao)');
    assert.equal((await action('publish').innerText()).trim(), 'Xuất bản mẫu');
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'admin-template-from-set.png') });
    await action('publish').click();
    await page.waitForURL((url) => url.pathname === '/admin/studio-catalog');
    assert.equal(new URL(page.url()).searchParams.has('from'), false);
    const itemUrl = `${base}/api/designs/admin/studio-catalog/set/${setId}`;
    const { item } = await (await page.request.get(itemUrl)).json();
    assert.equal(item.publishedRevision, item.revision);
    // Mẫu vừa xuất bản lên trang Khám phá (nhóm Thiệp chúc), khách chưa đăng nhập cũng thấy.
    const guestContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const guest = await guestContext.newPage();
    await guest.goto(base + '/explore?cardType=greeting');
    await guest.locator(`.design-sets-results [href*="selectedSet=${setId}"]`).waitFor({ state: 'attached' });
    await guestContext.close();
    // Trả danh mục về như cũ cho các bài kiểm thử sau.
    const hidden = await page.request.post(itemUrl + '/hide', {
      data: { expectedRevision: item.revision, reason: 'operational_correction' },
    });
    assert.equal(hidden.status(), 200, await hidden.text());

    // Khung quản trị riêng: header admin, không footer khách; thanh bên thu gọn được và nhớ lựa chọn.
    await page.goto(base + '/admin/studio-catalog');
    const rows = page.locator('.catalog-entry-row');
    await rows.first().waitFor();
    assert.equal(await page.locator('#site-header.site-header--admin .admin-header__site[href="/"]').count(), 1);
    assert.equal(await page.locator('#site-footer').isVisible(), false);
    const collapse = page.locator('[data-admin-collapse]');
    const navWidth = () => page.locator('.admin-workspace__nav').evaluate((node) => node.getBoundingClientRect().width);
    const wide = await navWidth();
    await collapse.click();
    assert.equal(await collapse.getAttribute('aria-expanded'), 'false');
    // Chờ bố cục cập nhật (CI Linux có thể chậm một khung hình) rồi mới so độ rộng.
    await page
      .waitForFunction(
        (limit) => globalThis.document.querySelector('.admin-workspace__nav').getBoundingClientRect().width < limit,
        wide / 2,
        { timeout: 5000 },
      )
      .catch(() => {});
    const narrow = await navWidth();
    assert(narrow < wide / 2, `Collapsed admin sidebar keeps only the icon column (${wide}px -> ${narrow}px)`);
    await page.reload();
    await rows.first().waitFor();
    assert.equal(await page.locator('.admin-workspace[data-nav-collapsed]').count(), 1);
    await page.locator('[data-admin-collapse]').click();
    assert.equal(await page.locator('[data-admin-collapse]').getAttribute('aria-expanded'), 'true');
    // Ẩn nằm trong menu ba chấm; Esc đóng menu và trả focus về nút mở.
    const menu = rows.locator('.catalog-row-menu').filter({ has: page.locator('[data-catalog-row-action="hide"]') }).first();
    await menu.locator('summary').click();
    await menu.locator('[data-catalog-row-action="hide"]').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('open'), null);
    assert.equal(await menu.locator('summary').evaluate((node) => node === node.ownerDocument.activeElement), true);
    // Mỗi hàng chỉ một nút Chi tiết; Thiết kế thiệp, Xuất bản/Ẩn/Khôi phục và bộ sưu tập nằm trong menu ba chấm.
    assert.deepEqual([...new Set(await rows.evaluateAll((nodes) => nodes.map((node) =>
      node.querySelectorAll('.catalog-entry-actions > .btn').length)))], [1]);
    // Cột Cập nhật sắp xếp được: mẫu vừa ẩn là mẫu sửa gần nhất nên lên đầu.
    const rowOf = (id) => page.locator(`.catalog-entry-row[data-catalog-row="${id}"]`);
    // Danh sách tải lại sau mỗi lần đổi bộ lọc: chờ xong rồi mới đọc hoặc bấm trên hàng.
    const listReady = () => page.locator('[data-catalog-list]:not([aria-busy])').waitFor();
    await page.locator('[data-catalog-sort]').click();
    await page.waitForURL((url) => url.searchParams.get('sort') === 'updated-desc');
    await rows.first().and(rowOf(setId)).waitFor();
    assert.equal(await page.locator('.catalog-entry-head [aria-sort]').getAttribute('aria-sort'), 'descending');
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'admin-catalog-sorted.png') });
    // Đưa vào/bỏ khỏi bộ sưu tập Tết từ menu ba chấm: lưu bản nháp, hiện nhãn trên hàng.
    const setRow = rowOf(setId);
    // Mã UUID chỉ hiện 8 ký tự đầu, rê chuột thấy đủ.
    assert.equal(await setRow.locator('.catalog-entry-id code').innerText(), setId.slice(0, 8) + '…');
    assert.equal(await setRow.locator('.catalog-entry-id code').getAttribute('title'), setId);
    await setRow.locator('.catalog-row-menu summary').click();
    assert.equal(await setRow.locator('.catalog-row-menu__list a').innerText(), 'Thiết kế thiệp');
    await setRow.locator('[data-catalog-collection="add"]').click();
    await page.locator('[data-catalog-notice]').getByText('vào bộ sưu tập Tết', { exact: false }).waitFor();
    await rowOf(setId).locator('.catalog-collection-badge').waitFor();
    const collected = (await (await page.request.get(itemUrl)).json()).item;
    assert.deepEqual(collected.draft.collections, ['tet']);
    // Bộ lọc nâng cao: chỉ mẫu trong bộ sưu tập Tết; nút bộ lọc hiện số bộ lọc đang bật.
    await page.locator('[data-catalog-advanced] > summary').click();
    await page.locator('select[name="collection"]').selectOption('tet');
    await page.waitForURL((url) => url.searchParams.get('collection') === 'tet');
    await listReady();
    await rowOf(setId).waitFor();
    assert.equal(await page.locator('[data-catalog-advanced-count]').innerText(), '1');
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'admin-catalog-filter.png') });
    assert.equal(await rows.evaluateAll((nodes) => nodes.every((node) => node.querySelector('.catalog-collection-badge'))), true);
    await page.locator('[data-catalog-filter-clear]').click();
    await page.waitForURL((url) => !url.searchParams.has('collection'));
    await listReady();
    await rowOf(setId).locator('.catalog-row-menu summary').click();
    await rowOf(setId).locator('[data-catalog-collection="remove"]').click();
    await page.locator('[data-catalog-notice]').getByText('khỏi bộ sưu tập Tết', { exact: false }).waitFor();
    await rowOf(setId).locator('.catalog-collection-badge').waitFor({ state: 'detached' });
    // Thao tác hàng loạt: chọn hai mẫu, đưa vào bộ sưu tập Tết sau khi xác nhận, rồi bỏ ra lại.
    const bulk = page.locator('[data-catalog-bulk]');
    const pickedIds = await rows.evaluateAll((nodes) => nodes.slice(0, 2).map((node) => node.dataset.catalogRow));
    for (const id of pickedIds) await rowOf(id).locator('[data-catalog-pick]').check();
    await bulk.getByText('Đã chọn 2 mục').waitFor();
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'admin-catalog-bulk.png') });
    const bulkDialog = page.locator('dialog[data-catalog-bulk-dialog]');
    for (const [action, badges] of [['collection-add', 2], ['collection-remove', 0]]) {
      if (action === 'collection-remove') for (const id of pickedIds) await rowOf(id).locator('[data-catalog-pick]').check();
      await bulk.locator(`[data-catalog-bulk-action="${action}"]`).click();
      await bulkDialog.getByText('Áp dụng cho 2 mục', { exact: false }).waitFor();
      assert.equal(await bulkDialog.locator('[data-catalog-bulk-reason]').isVisible(), false);
      await bulkDialog.locator('[type=submit]').click();
      await page.locator('[data-catalog-notice]').getByText('Đã xong 2 mục.').waitFor();
      await page.waitForFunction(({ ids, expected }) => ids.filter((id) => globalThis.document
        .querySelector(`[data-catalog-row="${id}"] .catalog-collection-badge`)).length === expected, { ids: pickedIds, expected: badges });
      assert.equal(await bulk.isHidden(), true);
    }
    // Chọn cả trang rồi Bỏ chọn; Xuất bản hàng loạt cần lý do.
    await page.locator('[data-catalog-pick-page]').check();
    await bulk.getByText(`Đã chọn ${await rows.count()} mục`).waitFor();
    await bulk.locator('[data-catalog-bulk-action="hide"]').click();
    assert.equal(await bulkDialog.locator('select[name="reason"]').isVisible(), true);
    await bulkDialog.locator('[data-catalog-bulk-cancel]').click();
    await bulk.locator('[data-catalog-bulk-clear]').click();
    assert.equal(await bulk.isHidden(), true);
    // Phân trang nâng cao: chọn số dòng mỗi trang, nhảy tới trang.
    await page.locator('[data-catalog-size]').selectOption('25');
    await page.waitForURL((url) => url.searchParams.get('size') === '25');
    await listReady();
    await page.waitForFunction(() => globalThis.document.querySelectorAll('.catalog-entry-row').length > 10);
    await page.locator('[data-catalog-size]').selectOption('10');
    await page.waitForURL((url) => !url.searchParams.has('size'));
    await listReady();
    const jump = page.locator('[data-catalog-jump]');
    await jump.locator('input').fill('2');
    await jump.locator('button').click();
    await page.locator('.admin-pager__page[aria-current="page"]').getByText('2', { exact: true }).waitFor();

    // Trang chi tiết: tab, xem trước bên phải, chủ đề chọn từ gợi ý, thanh lưu ở đáy, hỏi lại khi rời trang chưa lưu.
    await page.locator('[data-catalog-filter] [name="q"]').fill(setId);
    await page.locator('[data-catalog-filter] [type=submit]').click();
    await listReady();
    await rowOf(setId).locator('[data-catalog-item]').click();
    const detail = page.locator('[data-catalog-detail]');
    const detailTab = (name) => detail.locator(`[data-catalog-detail-tab="${name}"]`);
    const detailBar = detail.locator('[data-catalog-detail-bar]');
    await detailTab('content').waitFor();
    assert.deepEqual(await detail.locator('[data-catalog-detail-tab]').evaluateAll((nodes) =>
      nodes.map((node) => node.dataset.catalogDetailTab)), ['content', 'classify', 'media', 'history']);
    const formBox = await detail.locator('.catalog-detail-main').boundingBox();
    const previewBox = await detail.locator('.catalog-detail-preview').boundingBox();
    assert(previewBox.x >= formBox.x + formBox.width, 'Desktop detail shows the preview beside the form');
    assert.equal(await detailBar.locator('[data-catalog-save]').isDisabled(), true);
    await detailTab('classify').click();
    const topicInput = detail.locator('[data-topic-input]');
    // Chờ danh sách gợi ý (đọc từ tab Chủ đề) để ô chủ đề chỉ nhận chủ đề có thật.
    await detail.locator('#catalog-topic-options option').first().waitFor({ state: 'attached' });
    await topicInput.fill('chu-de-khong-co');
    await topicInput.press('Enter');
    await detail.locator('[data-topic-hint][data-warn="true"]').waitFor();
    await topicInput.fill('Giáng sinh');
    await topicInput.press('Enter');
    await detail.locator('.catalog-topic-chip').getByText('Giáng sinh', { exact: true }).waitFor();
    await detailBar.getByText('Có thay đổi chưa lưu').waitFor();
    assert.equal(await detailTab('classify').locator('[data-tab-dirty]').isVisible(), true);
    // Về danh sách khi còn thay đổi: hỏi lại; chọn ở lại thì vẫn ở trang chi tiết.
    const leaveQuestions = [];
    page.once('dialog', (dialog) => {
      leaveQuestions.push(dialog.message());
      void dialog.dismiss();
    });
    await page.locator('[data-catalog-back]').click();
    assert.deepEqual(leaveQuestions, ['Mục này có thay đổi chưa lưu. Bỏ các thay đổi đó?']);
    assert.equal(await detailTab('classify').isVisible(), true);
    await detailBar.locator('[data-catalog-discard]').click();
    await detailBar.getByText('Chưa có thay đổi').waitFor();
    assert.equal(await detail.locator('.catalog-topic-chip').getByText('Giáng sinh', { exact: true }).count(), 0);
    // Tên trống ở tab khác: Lưu mở lại tab Nội dung, không gửi gì lên máy chủ.
    await detailTab('content').click();
    await detail.locator('[name="nameVi"]').fill('');
    await detailTab('classify').click();
    await detailBar.locator('[data-catalog-save]').click();
    assert.equal(await detailTab('content').getAttribute('aria-selected'), 'true');
    await detailBar.locator('[data-catalog-discard]').click();
    await detailTab('classify').click();
    await topicInput.fill('christmas');
    await topicInput.press('Enter');
    await detailBar.locator('[data-catalog-save]').click();
    await detailBar.getByText('Đã lưu thay đổi vào thư viện.').waitFor();
    assert.equal(await detailBar.locator('[data-catalog-save]').isDisabled(), true);
    assert.equal(await detailTab('classify').getAttribute('aria-selected'), 'true');
    assert.equal((await (await page.request.get(itemUrl)).json()).item.draft.topics.at(-1), 'christmas');
    await detail.locator('[data-catalog-preview-mode="mobile"]').check();
    assert.equal(await detail.locator('[data-catalog-preview]').getAttribute('data-preview-mode'), 'mobile');
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'admin-catalog-detail.png') });
    // Lịch sử phiên bản: bảng có người thực hiện, lọc theo hành động, xem thay đổi, khôi phục bản cũ thành bản nháp mới.
    const saved = (await (await page.request.get(itemUrl)).json()).item;
    await detailTab('history').click();
    const history = detail.locator('[data-catalog-history]');
    const historyRows = history.locator('tr[data-history-row]');
    await historyRows.first().waitFor();
    assert.equal(await historyRows.first().locator('.catalog-history-badge').first().textContent(), 'Hiện tại');
    assert.equal(await historyRows.first().getAttribute('data-history-row'), String(saved.revision));
    const showChanges = historyRows.first().locator('[data-history-diff]');
    await showChanges.click();
    assert.equal(await showChanges.getAttribute('aria-expanded'), 'true');
    await history.locator(`#catalog-history-diff-${saved.revision}`).getByText('Chủ đề', { exact: true }).waitFor();
    const historyFilter = detail.locator('[data-catalog-history-filter]');
    await historyFilter.locator('[name="action"]').selectOption('hidden');
    await page.waitForFunction(() => [...globalThis.document.querySelectorAll('[data-catalog-history] .catalog-history-action')]
      .every((node) => node.dataset.action === 'hidden'));
    await history.locator('.catalog-history-action[data-action="hidden"]').first().waitFor();
    await historyFilter.locator('[name="action"]').selectOption('');
    await historyRows.nth(1).waitFor();
    const older = historyRows.nth(1);
    const olderRevision = Number(await older.getAttribute('data-history-row'));
    await older.locator('[data-history-revert]').click();
    const revertDialog = page.locator('dialog[data-catalog-revert-dialog][open]');
    await revertDialog.getByText(`Khôi phục phiên bản ${olderRevision}?`).waitFor();
    await revertDialog.locator('[type=submit]').click();
    await detailBar.getByText(`Đã khôi phục phiên bản ${olderRevision}`, { exact: false }).waitFor();
    assert.equal(await detailTab('history').getAttribute('aria-selected'), 'true');
    const reverted = (await (await page.request.get(itemUrl)).json()).item;
    assert.equal(reverted.revision, saved.revision + 1);
    assert.equal(reverted.publishedRevision, saved.publishedRevision, 'Khôi phục không tự xuất bản');
    assert.equal(reverted.draft.topics.includes('christmas'), false);
    await history.locator('.catalog-history-action[data-action="reverted"]').first().waitFor();
    await page.locator('[data-catalog-back]').click();
    await listReady();
    await rowOf(setId).waitFor();
    await page.goto(base + '/admin/studio-catalog');
    await rows.first().waitFor();

    // Thêm mẫu từ file JSON: file lỗi hoặc thiếu thiết kế thiệp báo rõ; file nhiều mẫu hỏi mẫu nào; mẫu vào dạng bản nháp.
    const notice = page.locator('[data-catalog-notice]');
    const importJson = (name, value) => page.locator('[data-catalog-import-file]').setInputFiles({
      name, mimeType: 'application/json', buffer: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)),
    });
    assert.equal(await page.locator('[data-catalog-import]').isVisible(), true);
    await importJson('hong.json', '{');
    await notice.getByRole('alert').filter({ hasText: 'Không đọc được file JSON' }).waitFor();
    await importJson('chi-co-loi-chuc.json', { schemaVersion: 1, title: 'Chúc mừng năm mới', scenes: [], elements: [] });
    await notice.getByRole('alert').filter({ hasText: 'không có thiết kế thiệp Studio' }).waitFor();
    const importedId = randomUUID();
    await importJson('danh-muc.json', { sets: [
      { id: setId, name: item.draft.name, definition: item.draft.definition },
      { id: importedId, name: { vi: 'Mẫu nhập QA', en: 'Imported QA' }, definition: item.draft.definition },
    ] });
    const chooser = page.locator('dialog[data-catalog-import-dialog][open]');
    await chooser.getByText('File có 2 mẫu', { exact: false }).waitFor();
    await chooser.getByRole('combobox').selectOption({ index: 1 });
    await chooser.getByRole('button', { name: 'Thêm mẫu', exact: true }).click();
    await notice.getByText('Mẫu giữ mã gốc ' + importedId, { exact: false }).waitFor();
    assert.equal(await notice.getByRole('link', { name: 'Thiết kế thiệp' }).getAttribute('href'),
      `/admin/studio-catalog/set/${importedId}/edit`);
    const imported = (await (await page.request.get(`${base}/api/designs/admin/studio-catalog/set/${importedId}`)).json()).item;
    assert.equal(imported.visible, false);
    assert.equal(imported.draft.name.vi, 'Mẫu nhập QA');
    await importJson('mau-da-co.json', { id: setId, draft: item.draft });
    await notice.getByText('Máy chủ đã có mẫu mã ' + setId, { exact: false }).waitFor();

    // Link tạo thiệp có sẵn loại cũng vào Studio mẫu.
    await page.goto(base + '/design/new?selectedSet=y2k-starlight&type=greeting');
    await page.waitForURL(templateUrl);
    assert.equal(new URL(page.url()).searchParams.get('from'), 'y2k-starlight');
    await page.locator('.cs-studio .cs-env').first().waitFor();

    // Nút tải sticker riêng của Admin đủ lớn để chạm trên điện thoại.
    const panel = page.locator('.cs-studio .cs-panel');
    // Sticker trên thiệp: chọn Thiệp chính ở thanh trên canvas rồi mở Thành phần.
    await page.locator('.cs-studio .cs-stage-tab[data-stage="card"]').click();
    await page.locator('.cs-rail__item[data-tab="components"]').click();
    for (const width of [390, 375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      await panel.getByRole('combobox', { name: 'Thành phần', exact: true }).selectOption('card-stickers');
      const upload = panel.getByRole('button', { name: /Tải sticker vào thiệp/ });
      assert((await upload.boundingBox()).height >= 44, 'Mobile sticker upload retains a touch-sized button');
      assert(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // Bản nháp cá nhân cũ: mở và sửa được, không gửi được, không tải thông tin gói.
    const created = await page.request.post(base + '/api/designs/designs', {
      data: {
        source: { kind: 'blank' },
        presetId: 'envelope-basic',
        mutationId: randomUUID(),
        title: 'Nháp của Admin',
        editor: 'card',
        cardMode: 'greeting',
      },
    });
    assert.equal(created.status(), 201, await created.text());
    const { design } = await created.json();
    await page.goto(base + '/design/' + design.id);
    await page.locator('.cs-studio .cs-env').first().waitFor();
    await page.getByText('Tài khoản quản trị không gửi thiệp.', { exact: false }).waitFor();
    assert.equal(await action('publish').count(), 0);
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'admin-personal-draft.png') });
    await action('preview').click();
    const preview = page.locator('dialog.cs-preview');
    await preview.locator('.cs-env').first().waitFor();
    assert.equal(await preview.locator('[data-editor-action="preview-send"]').count(), 0);
    await preview.locator('[data-editor-action="preview-close"]').click();
    assert.deepEqual(planRequests, []);

    const sent = await page.request.post(base + '/api/gifts/gifts/from-design', {
      data: {
        designId: design.id,
        expectedRevision: design.revision,
        expectedDocumentHash: design.documentHash,
        idempotencyKey: randomUUID(),
      },
    });
    assert.equal(sent.status(), 403);
    const bought = await page.request.post(`${base}/api/designs/designs/${design.id}/card-plan/orders`, {
      data: { blocks: 0, idempotencyKey: randomUUID() },
    });
    assert.equal(bought.status(), 403);

    // Mã giảm giá: tạo, báo lỗi mã trùng, tắt rồi xoá; trang vừa màn hình điện thoại.
    await page.goto(base + '/admin/vouchers');
    const form = page.locator('[data-voucher-form]');
    await form.waitFor();
    assert.equal(
      await page.locator('.admin-workspace__link[aria-current="page"]').getAttribute('href'),
      '/admin/vouchers',
    );
    const feedback = page.locator('[data-voucher-feedback]');
    const submit = async () => {
      await form.locator('[name=code]').fill('qa-2027');
      await form.locator('[name=percent]').fill('50');
      await form.locator('[type=submit]').click();
      await page.locator('[data-confirm-ok]').click();
    };
    await submit();
    await feedback.getByText('Đã tạo mã QA-2027.').waitFor();
    const voucher = page.locator('[data-voucher]').filter({ hasText: 'QA-2027' });
    assert.match(await voucher.innerText(), /Đang dùng được[\s\S]*Giảm 50%[\s\S]*Đã dùng 0\/100 lượt/);
    await submit();
    await feedback.getByText('Mã này đã tồn tại.', { exact: false }).waitFor();
    page.once('dialog', (dialog) => dialog.accept());
    await page.reload();
    await voucher.locator('[data-voucher-toggle]').click();
    await page.locator('[data-confirm-ok]').click();
    await voucher.getByText('Đã tắt', { exact: true }).waitFor();
    await page.setViewportSize({ width: 360, height: 740 });
    // Chrome áp media query của cỡ mới ở khung hình kế tiếp: chờ hai khung rồi mới đo.
    await page.evaluate(
      () => new Promise((resolve) => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))),
    );
    // Báo tên phần tử tràn ngang (nếu có) để dễ tìm nguyên nhân.
    const overflow = await page.evaluate(() =>
      [...globalThis.document.querySelectorAll('body *')]
        .filter((node) => node.getBoundingClientRect().right > globalThis.innerWidth + 1)
        .slice(0, 6)
        .map((node) => node.tagName + '.' + node.className + ' ' + Math.round(node.getBoundingClientRect().right)),
    );
    assert.deepEqual(overflow, [], 'Voucher admin page fits a 360px screen');
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({
        path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'admin-vouchers-mobile.png'),
        fullPage: true,
      });
    await page.setViewportSize({ width: 1440, height: 900 });
    await voucher.locator('[data-voucher-delete]').click();
    await page.locator('[data-confirm-ok]').click();
    await feedback.getByText('Đã xoá mã QA-2027.').waitFor();
    assert.equal(await voucher.count(), 0);

    // Gói thiệp & Flash Sale: chia tab, thanh Lưu chỉ hiện khi có thay đổi, form tạo sale chỉ mở bằng nút.
    await page.goto(base + '/admin/card-plan');
    const planTab = (name) => page.locator(`[data-plan-tab="${name}"]`);
    await planTab('charge').waitFor();
    assert.equal(await planTab('charge').getAttribute('aria-selected'), 'true');
    const saveBar = page.locator('[data-savebar]');
    assert(await saveBar.isHidden(), 'Thanh Lưu ẩn khi chưa có thay đổi');
    await planTab('pricing').click();
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'pricing');
    assert(await page.locator('[data-plan-panel="charge"]').isHidden());
    await page.locator('input[name="basePriceVnd"]').fill('21000');
    await saveBar.getByText('Có thay đổi chưa lưu ở: Giá gói', { exact: true }).waitFor();
    assert(await planTab('pricing').locator('[data-tab-dirty]').isVisible());
    await page.locator('[data-plan-reset]').click();
    await saveBar.waitFor({ state: 'hidden' });
    await planTab('pricing').press('ArrowRight');
    assert.equal(await planTab('locks').getAttribute('aria-selected'), 'true');
    assert(await planTab('locks').evaluate((node) => node === node.ownerDocument.activeElement));
    // Tính năng khóa: hiệu ứng ghi rõ trạng thái; sticker lọc theo nhóm/trạng thái, chia trang 48 ô, khóa hàng loạt theo bộ lọc.
    const effectChip = page.locator('[data-lock-effect]').first();
    await effectChip.locator('.admin-lock-chip__state').getByText('Miễn phí', { exact: true }).waitFor();
    await effectChip.click();
    await effectChip.locator('.admin-lock-chip__state').getByText('Đang khóa', { exact: true }).waitFor();
    assert.equal(await effectChip.getAttribute('aria-pressed'), 'true');
    await page.locator('[data-plan-reset]').click();
    await saveBar.waitFor({ state: 'hidden' });
    const stickerRange = page.locator('[data-sticker-range]');
    await stickerRange.getByText(/^Hiển thị 1–\d+ trong \d+ sticker$/).waitFor();
    assert((await page.locator('[data-lock-sticker]').count()) <= 48, 'Mỗi trang tối đa 48 sticker');
    assert.equal(
      await page.evaluate(
        () =>
          [...globalThis.document.querySelectorAll('[data-plan-panel="locks"] *')].filter(
            (node) =>
              /auto|scroll/.test(globalThis.getComputedStyle(node).overflowY) &&
              node.scrollHeight > node.clientHeight + 1,
          ).length,
      ),
      0,
      'Không còn vùng cuộn lồng',
    );
    const nextStickers = page.locator('[data-sticker-dir="next"]:not(:disabled)');
    if (await nextStickers.count()) {
      await nextStickers.click();
      await stickerRange.getByText(/^Hiển thị 49–/).waitFor();
    }
    const topic = page.locator('[data-sticker-topic]');
    const topicOption = topic.locator('option').nth(1);
    const topicCount = Number((await topicOption.textContent()).match(/\((\d+)\)$/)[1]);
    await topic.selectOption({ index: 1 });
    await stickerRange.getByText(new RegExp(`^Hiển thị 1–\\d+ trong ${topicCount} sticker$`)).waitFor();
    await page.locator('[data-sticker-bulk="lock"]').click();
    await page
      .locator('[data-sticker-bulk="unlock"]')
      .getByText(`Mở ${topicCount} sticker đang lọc`, { exact: true })
      .waitFor();
    assert(await page.locator('[data-sticker-bulk="lock"]').isDisabled());
    await saveBar.getByText('Có thay đổi chưa lưu ở: Tính năng khóa', { exact: true }).waitFor();
    await topic.selectOption('');
    await page.locator('[data-sticker-status="locked"]').click();
    assert.equal(await page.locator('[data-sticker-status="locked"]').getAttribute('aria-pressed'), 'true');
    assert.equal(
      await page.locator('[data-lock-sticker][aria-pressed="false"]').count(),
      0,
      'Lọc Đang khóa chỉ còn sticker đã khóa',
    );
    await page.locator('[data-sticker-status="all"]').click();
    await page.locator('[data-plan-reset]').click();
    await saveBar.waitFor({ state: 'hidden' });
    await planTab('sale').click();
    await page.locator('[data-sale-create]').waitFor();
    assert.equal(await page.locator('[data-sale-form]').count(), 0, 'Form tạo sale không mở sẵn');
    await page.locator('[data-sale-create]').click();
    const saleName = page.locator('[data-sale-form] [name="name"]');
    assert(await saleName.evaluate((node) => node === node.ownerDocument.activeElement));
    await page.locator('[data-sale-cancel]').click();
    assert.equal(await page.locator('[data-sale-form]').count(), 0);
    await page.reload();
    await page.locator('[data-sale-create]').waitFor();
    assert.equal(await planTab('sale').getAttribute('aria-selected'), 'true', 'Tải lại vẫn mở đúng tab');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.evaluate(
      () => new Promise((resolve) => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))),
    );
    for (const name of ['charge', 'pricing', 'locks', 'sale', 'grant']) {
      await planTab(name).click();
      const wide = await page.evaluate(() =>
        [...globalThis.document.querySelectorAll('.admin-card-plan *')]
          .filter((node) => node.getBoundingClientRect().right > globalThis.innerWidth + 1)
          .slice(0, 6)
          .map((node) => node.tagName + '.' + node.className + ' ' + Math.round(node.getBoundingClientRect().right)),
      );
      assert.deepEqual(wide, [], `Tab ${name} vừa màn hình 360px`);
    }
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({
        path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'admin-card-plan-mobile.png'),
        fullPage: true,
      });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Admin không có Studio: /studio và trang con chuyển về Quản trị, menu tài khoản không còn link Studio.
    for (const studioPath of ['/studio', '/studio/inbox']) {
      await page.goto(base + studioPath);
      await page.waitForURL((url) => url.pathname === '/admin');
    }
    assert.equal(await page.locator('#site-header a[href="/studio"], #account-menu a[href="/studio"]').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS Admin Studio: template from a chosen set, publish template only, personal drafts cannot be sent or paid for; discount codes can be created, turned off and deleted; card plan settings open by tab; locked stickers filter by topic and status across pages; admins have no /studio.',
    );
  } finally {
    await browser.close();
  }
}
