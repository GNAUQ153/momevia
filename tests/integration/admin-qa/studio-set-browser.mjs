import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export async function runStudioSetBrowserQa({ browser, base, admin, sender, guest, apiJson }) {
  const id = 'qa-managed-card-set';
  const title = 'Bộ thiệp QA mới';
  const endpoint = `/api/designs/admin/studio-catalog/set/${id}`;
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
    const post = (suffix, trigger) => Promise.all([editor.waitForResponse(response =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === endpoint + suffix), trigger.click()])
      .then(([response]) => apiJson(response, 200));
    await editor.locator('[data-catalog-new]').click();
    const metadata = editor.locator('[data-catalog-edit]');
    await metadata.locator('[name=id]').fill(id);
    await metadata.locator('[name=nameVi]').fill(title);
    await metadata.locator('[name=nameEn]').fill('New QA Card Set');
    await metadata.locator('[name=descriptionVi]').fill('Mẫu QA dùng để kiểm tra bố cục và luồng xuất bản.');
    await metadata.locator('[name=descriptionEn]').fill('QA set for the publishing flow.');
    await post('', metadata.locator('[type=submit]'));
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
