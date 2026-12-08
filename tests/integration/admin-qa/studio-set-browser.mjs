import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export async function runStudioSetBrowserQa({ browser, base, admin, sender, guest, apiJson }) {
  const title = 'Bộ thiệp QA mới';
  const { design: source } = await apiJson(await admin.post('/api/designs/designs', { data: {
    source: { kind: 'blank' }, title: 'Bản nháp riêng QA', presetId: 'envelope-basic', editor: 'card', cardTemplate: 'cherry-post', mutationId: randomUUID(),
  } }), 201);
  source.document.bindings.message.value = 'Dữ liệu riêng cần bỏ khỏi mẫu QA';
  await apiJson(await admin.post(`/api/designs/designs/${source.id}/save`, { data: {
    title: source.title, document: source.document, expectedRevision: source.revision, mutationId: randomUUID(),
  } }), 200);
  const editor = await browser.newPage({ viewport: { width: 1440, height: 900 }, storageState: await admin.storageState(), locale: 'vi-VN' });
  const senderPage = await browser.newPage({ viewport: { width: 390, height: 844 }, storageState: await sender.storageState(),
    locale: 'vi-VN', reducedMotion: 'reduce' });
  try {
    await editor.goto(base + '/admin');
    await editor.locator('.admin-workspace__nav [href="/admin/studio-catalog"]').click();
    const rows = editor.locator('[data-catalog-row]');
    await rows.first().waitFor();
    const rowIds = () => rows.evaluateAll(nodes => nodes.map(node => node.dataset.catalogRow));
    const originalIds = await rowIds();
    assert(originalIds.length > 1);
    await rows.first().getByRole('link', { name: 'Thiết kế thiệp' }).click();
    await editor.locator('[data-editor-action="studio"]').click();
    await rows.first().waitFor();
    assert.deepEqual(await rowIds(), originalIds);
    assert.equal(await editor.locator('[data-catalog-filter] [name=q]').inputValue(), '');
    await editor.goto(base + '/admin/studio-catalog?kind=set&q=cherry');
    await rows.first().getByRole('link', { name: 'Thiết kế thiệp' }).click();
    await editor.locator('[data-editor-action="studio"]').click();
    await rows.first().waitFor();
    assert.deepEqual(await rowIds(), ['cherry-post']);
    // Mẫu mới: popup hỏi thiệp chúc hay thiệp mời trước, rồi mở Studio mẫu đúng loại.
    const newTemplate = async () => {
      await editor.locator('[data-catalog-new]').click();
      await editor.locator('dialog.create-dialog--template[open] .create-choice--greeting').click();
      await editor.locator('.cs-studio').waitFor();
    };
    await editor.goto(base + '/admin/studio-catalog');
    await newTemplate();
    await editor.locator('[data-editor-action="studio"]').click();
    await rows.first().waitFor();
    assert.deepEqual(await rowIds(), originalIds);
    await newTemplate();
    const id = new URL(editor.url()).pathname.split('/').at(-2);
    const endpoint = '/api/designs/admin/studio-catalog/set/' + id;
    const post = (suffix, trigger) => Promise.all([editor.waitForResponse(response =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === endpoint + suffix), trigger.click()])
      .then(([response]) => apiJson(response, 200));
    await editor.locator('[data-editor-field="title"]').fill(title);
    await editor.locator('[data-set-mode]').selectOption('invitation');
    await editor.locator('.cs-rail__item[data-tab="details"]').waitFor();
    await editor.locator('.cs-rail__item[data-tab="card"]').click();
    const sample = 'Lời chúc được soạn trong Card Studio';
    const message = editor.locator('[data-card-binding="message"]').first();
    await editor.locator('details').filter({ has: message }).locator('summary').first().click();
    await message.fill(sample);
    const [photoChooser] = await Promise.all([editor.waitForEvent('filechooser'),
      editor.getByRole('button', { name: 'Tải ảnh lên', exact: true }).click()]);
    const samplePhoto = await sharp({ create: { width: 16, height: 14, channels: 3, background: '#ce6655' } }).png().toBuffer();
    await Promise.all([editor.waitForResponse(response => new URL(response.url()).pathname === endpoint + '/editor/assets' && response.status() === 201),
      photoChooser.setFiles({ name: 'sample.png', mimeType: 'image/png', buffer: samplePhoto })]);
    await editor.locator('.cs-editor .cs-el--image img').first().waitFor();
    await editor.locator('[data-editor-action="save-draft"]').click();
    await editor.locator('.editor-save-status[data-tone="saved"]').waitFor();
    const readEditor = async () => (await apiJson(await admin.get(endpoint + '/editor'), 200)).design;
    assert.equal((await readEditor()).document.bindings.message.value, sample);
    await editor.locator('[data-editor-action="set-cover"]').click();
    const coverDialog = editor.locator('.catalog-upload-dialog[open]');
    await coverDialog.locator('[name=file]').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: samplePhoto });
    await coverDialog.locator('[name=author]').fill('QA');
    await coverDialog.locator('[name=license]').fill('Synthetic QA');
    await post('/cover', coverDialog.locator('[data-upload-save]'));
    await coverDialog.locator('[data-upload-result] img').waitFor();
    await coverDialog.locator('[data-upload-dismiss]').click();
    await editor.locator('[data-editor-field="title"]').fill(title + '!');
    await post('/editor/save', editor.locator('[data-editor-action="save-draft"]'));
    await editor.locator('[data-editor-field="title"]').fill(title);
    await post('/editor/save', editor.locator('[data-editor-action="save-draft"]'));
    assert(!(await apiJson(await guest.get('/api/designs/studio-catalog?kind=set'), 200)).sets.some(set => set.id === id));
    await editor.reload();
    await editor.locator('[data-editor-action="preview"]').click();
    // Xuất bản mẫu không hỏi lý do: bấm là xuất bản, nhật ký ghi "Theo lịch".
    const { item: firstRelease } = await post('/publish', editor.locator('[data-editor-action="preview-send"]'));
    assert.equal(firstRelease.published.definition.bindings.message.value, sample);
    await senderPage.goto(base + '/explore');
    const authored = senderPage.locator('.design-set').filter({ hasText: title });
    await authored.waitFor({ state: 'attached' });
    if (!await authored.isVisible()) await senderPage.locator('[data-design-pagination] .pagination__number').last().click();
    await authored.locator('.design-set__use').click();
    await senderPage.locator('dialog.create-dialog[open] .create-choice--greeting').click();
    await senderPage.locator('.cs-studio').waitFor();
    const personal = await apiJson(await sender.get('/api/designs/designs/' + new URL(senderPage.url()).pathname.split('/').at(-1)), 200);
    assert.equal(personal.design.document.bindings.message.value, sample);
    const sourceAsset = firstRelease.published.definition.assets[0].assetId;
    const copiedAsset = personal.design.document.assets[0].assetId;
    assert.notEqual(sourceAsset, copiedAsset);
    assert.equal((await sender.get('/api/designs/designs/' + personal.design.id + '/assets/' + copiedAsset)).status(), 200);
    // Danh mục có phân trang: tìm theo tên để thấy mẫu vừa xuất bản.
    await editor.goto(base + '/admin/studio-catalog?kind=set&q=' + encodeURIComponent(title));
    await editor.locator('[data-catalog-item="' + id + '"]').click();
    const importForm = editor.locator('[data-catalog-import]');
    const panel = form => editor.locator('details').filter({ has: form }).locator('summary');
    await panel(importForm).click();
    await importForm.locator('[name=draftId]').fill(source.id);
    const { item } = await post('/import', importForm.locator('[type=submit]'));
    assert(!JSON.stringify(item.draft.definition).includes(source.document.bindings.message.value));
    await editor.locator('[data-catalog-preview-mode=mobile]').click();
    assert.equal(await editor.locator('[data-catalog-preview]').getAttribute('data-preview-mode'), 'mobile');
    await editor.locator('[data-catalog-preview-mode=desktop]').click();
    const cover = editor.locator('[data-catalog-cover]');
    await panel(cover).click();
    const buffer = await sharp({ create: { width: 48, height: 48, channels: 3, background: '#894979' } }).png().toBuffer();
    await cover.locator('[name=file]').setInputFiles({ name: 'qa-cover.png', mimeType: 'image/png', buffer });
    await cover.locator('[name=rightsAuthor]').fill('QA');
    await cover.locator('[name=rightsLicense]').fill('Synthetic QA artwork');
    await post('/cover', cover.locator('[type=submit]'));
    const actions = editor.locator('[data-catalog-action]');
    await actions.locator('[name=reason]').selectOption('scheduled');
    const { item: live } = await post('/publish', actions.locator('button[value=publish]'));
    assert.equal(live.status, 'published');

    for (const location of ['home', 'explore']) await apiJson(await admin.post('/api/designs/admin/studio-featured', { data: {
      setId: id, location, occasion: 'birthday', position: 1, timeZone: 'Asia/Ho_Chi_Minh', enabled: true,
      startsAt: new Date(Date.now() - 300_000).toISOString(), endsAt: new Date(Date.now() + 300_000).toISOString(),
      expectedRevision: 0, reason: 'scheduled',
    } }), 201);
    await senderPage.goto(base);
    await senderPage.locator('#home-featured-gifts .design-set').filter({ hasText: title }).waitFor();
    await senderPage.goto(base + '/explore');
    const set = senderPage.locator('.design-set').filter({ hasText: title });
    await set.waitFor();
    await set.locator('.design-set__mode').getByText('Sinh nhật', { exact: true }).waitFor();
    await set.locator('.design-set__use').click();
    await senderPage.locator('dialog.create-dialog[open] .create-choice--greeting').click();
    await senderPage.locator('.cs-studio .cs-env').first().waitFor();
    const draftRoot = '/api/designs/designs/' + new URL(senderPage.url()).pathname.split('/').at(-1);
    const { design } = await apiJson(await sender.get(draftRoot), 200);
    assert.equal(design.document.cardStudio.templateId, `catalog-set:${id}:${live.publishedRevision}`);
    for (const [key, value] of Object.entries({ recipientName: 'QA Recipient', senderName: 'QA Sender', message: 'Lời chúc từ bộ thiệp quản trị.' })) {
      design.document.bindings[key].value = value;
    }
    await apiJson(await sender.post(draftRoot + '/save', { data: {
      expectedRevision: design.revision, mutationId: randomUUID(), title: design.title, document: design.document,
    } }), 200);
    await senderPage.reload();
    await senderPage.locator('.cs-studio .cs-env').first().waitFor();
    const { design: saved } = await apiJson(await sender.get(draftRoot), 200);
    assert.equal(saved.document.bindings.message.value, design.document.bindings.message.value);
    const { documentHash, canPublish } = await apiJson(await sender.post(draftRoot + '/preflight', { data: { expectedRevision: saved.revision } }), 200);
    assert.equal(canPublish, true);
    const { gift } = await apiJson(await sender.post('/api/gifts/gifts/from-design', { data: {
      designId: saved.id, expectedRevision: saved.revision, expectedDocumentHash: documentHash, idempotencyKey: randomUUID(),
      access: { open: 'link', send: 'link', read: 'link' },
    } }), 201);
    const read = () => guest.get(`/api/gifts/gifts/${gift.slug}`).then(response => apiJson(response, 200));
    const before = await read();
    await actions.locator('[name=reason]').selectOption('operational_correction');
    await post('/hide', actions.locator('button[value=hide]'));
    assert.deepEqual((await read()).gift.documentSnapshot, before.gift.documentSnapshot);
    await senderPage.goto(base + `/g/${gift.slug}`);
    await senderPage.locator('.cs-env').first().waitFor();
    console.log('PASS Admin creates, sanitizes, previews, covers, publishes and hides a design set; Home, Explore, Studio save/reload and recipient still work');
  } finally {
    await Promise.all([editor.close(), senderPage.close()]);
  }
}
