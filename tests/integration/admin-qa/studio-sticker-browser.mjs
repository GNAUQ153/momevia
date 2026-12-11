import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { catalogPricingVisible } from '../../../web/js/pages/admin-pricing.js';

export async function runStudioStickerBrowserQa({ browser, base, admin, sender, guest, apiJson }) {
  const id = 'qa-managed-moving-sticker';
  const prefix = `/api/designs/admin/studio-catalog/sticker/${id}`;
  const editor = await browser.newPage({ viewport: { width: 1440, height: 900 }, storageState: await admin.storageState(), locale: 'vi-VN' });
  const studio = await browser.newPage({ viewport: { width: 1440, height: 900 }, storageState: await sender.storageState(), locale: 'vi-VN' });
  const recipient = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', locale: 'vi-VN' });
  try {
    await editor.goto(base + '/admin');
    await editor.locator('.admin-workspace__nav [href="/admin/studio-catalog"]').click();
    const post = (suffix, trigger) => Promise.all([editor.waitForResponse(response =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === prefix + suffix), trigger.click()])
      .then(([response]) => apiJson(response, 200));
    const filter = editor.locator('[data-catalog-filter]');
    await filter.locator('[name=kind]').selectOption('sticker');
    await filter.locator('[type=submit]').click();
    assert.equal(await filter.getByRole('button', { name: 'Tải ảnh sticker' }).count(), 0);
    await filter.getByRole('button', { name: 'Thêm sticker' }).click();
    const dialog = editor.locator('.catalog-upload-dialog[open]');
    const upload = dialog.locator('[data-resource-upload]');
    await upload.locator('[name=id]').fill(id);
    await upload.locator('[name=nameVi]').fill('Sticker động QA');
    await upload.locator('[name=nameEn]').fill('QA Motion Sticker');
    await upload.locator('summary').filter({ hasText: 'Thông tin bổ sung' }).click();
    await upload.locator('[name=order]').fill('3');
    // Ô Giá chỉ hiện khi mở bán lẻ (admin-pricing.js).
    if (catalogPricingVisible) await upload.locator('[name=priceVnd]').fill('20000');
    const buffer = await sharp({ create: { width: 48, height: 48, channels: 4, background: '#ae372a' } }).png().toBuffer();
    await upload.locator('[name=file]').setInputFiles({ name: 'qa-sticker.png', mimeType: 'image/png', buffer });
    await upload.locator('[name=author]').fill('QA');
    await upload.locator('[name=license]').fill('Synthetic QA artwork');
    await upload.locator('[name=motion]').selectOption('bob');
    await post('/media', upload.locator('[type=submit]'));
    const publish = dialog.locator('[data-upload-publish]');
    await publish.locator('[name=reason]').selectOption('scheduled');
    const { item: live } = await post('/publish', publish.locator('[type=submit]'));
    assert.equal(live.status, 'published');
    assert.equal(live.published.order, 3);
    assert.equal(live.published.priceVnd, catalogPricingVisible ? 20000 : null);
    await dialog.locator('[data-upload-result] a[target=_blank]').waitFor();
    await dialog.locator('[data-upload-dismiss]').click();
    await filter.locator('[name=q]').fill(id);
    await filter.locator('[type=submit]').click();
    await editor.locator('[data-catalog-item="' + id + '"]').click();
    const actions = editor.locator('[data-catalog-action]');

    const { design } = await apiJson(await sender.post('/api/designs/designs', { data: {
      source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardTemplate: 'cherry-post',
      title: 'Sticker QA', mutationId: randomUUID(),
    } }), 201);
    const apiPath = `/api/designs/designs/${design.id}`;
    await studio.goto(base + `/design/${design.id}`);
    await studio.locator('.cs-studio .cs-env').first().waitFor();
    const panel = studio.locator('.cs-rail__item[data-tab=stickers]');
    const subTab = studio.locator('[data-sub-tab=envelope-stickers]');
    if (await panel.getAttribute('aria-expanded') !== 'true') await panel.click();
    await subTab.click();
    assert.equal(await studio.getByRole('button', { name: 'Thêm vào thư viện sticker' }).count(), 0);
    const uploadPrivate = studio.getByRole('button', { name: 'Tải sticker vào thiệp' });
    assert.equal(await uploadPrivate.count(), 0);
    await studio.locator('.cs-rail__item[data-tab="items"]').click();
    await studio.locator('[data-sub-tab="stickers"]').click();
    const [picker] = await Promise.all([studio.waitForEvent('filechooser'),
      uploadPrivate.click()]);
    const privateSave = studio.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === apiPath + '/save');
    await picker.setFiles({ name: 'personal.png', mimeType: 'image/png', buffer });
    await apiJson(await privateSave, 200);
    const privateDraft = (await apiJson(await sender.get(apiPath), 200)).design;
    const ownSticker = privateDraft.document.cardStudio.items.sticker;
    assert.equal(ownSticker?.stickerId, 'uploaded-image');
    assert(ownSticker.assetId);
    const privateImage = apiPath + '/assets/' + ownSticker.assetId;
    assert.equal((await guest.get(privateImage)).status(), 401);
    await studio.reload();
    await studio.locator('.cs-env image[href="' + privateImage + '"]').first().waitFor({ state: 'attached' });
    if (await panel.getAttribute('aria-expanded') !== 'true') await panel.click();
    await subTab.click();
    await studio.getByRole('searchbox', { name: 'Tìm hình dán…' }).fill(id);
    const pick = studio.locator(`button[data-sticker="${id}"]`);
    const saveClick = studio.waitForResponse(response => new URL(response.url()).pathname === apiPath + '/save');
    await pick.click();
    await apiJson(await saveClick, 200);
    const { design: draft } = await apiJson(await sender.get(apiPath), 200);
    const entry = draft.document.cardStudio.envelope.stickers.find(sticker => sticker.props.sticker.startsWith(`studio-sticker:${id}:`));
    assert(entry);
    const motion = `.cs-env .cs-sticker[data-motion=bob]:has(image[href*="/sticker-media/${id}/"])`;
    await studio.reload();
    await studio.locator(motion).first().waitFor();

    for (const [key, value] of Object.entries({ recipientName: 'QA Recipient', senderName: 'QA Sender', message: 'Thiệp có sticker động QA.' })) {
      draft.document.bindings[key].value = value;
    }
    await apiJson(await sender.post(apiPath + '/save', { data: {
      expectedRevision: draft.revision, mutationId: randomUUID(), title: draft.title, document: draft.document,
    } }), 200);
    const { design: saved } = await apiJson(await sender.get(apiPath), 200);
    const { documentHash } = await apiJson(await sender.post(apiPath + '/preflight', { data: { expectedRevision: saved.revision } }), 200);
    const { gift } = await apiJson(await sender.post('/api/gifts/gifts/from-design', { data: {
      designId: saved.id, expectedRevision: saved.revision, expectedDocumentHash: documentHash, idempotencyKey: randomUUID(),
      access: { open: 'link', send: 'link', read: 'link' },
    } }), 201);
    await actions.locator('[name=reason]').selectOption('operational_correction');
    await post('/hide', actions.locator('button[value=hide]'));
    const { stickers } = await apiJson(await guest.get('/api/designs/studio-catalog?kind=sticker'), 200);
    assert(!stickers.some(item => item.id === id));
    await studio.reload();
    await studio.locator(motion).first().waitFor();
    if (await panel.getAttribute('aria-expanded') !== 'true') await panel.click();
    await subTab.click();
    await studio.getByRole('searchbox', { name: 'Tìm hình dán…' }).fill(id);
    assert.equal(await pick.count(), 0);
    await recipient.goto(base + `/g/${gift.slug}`);
    await recipient.locator('.cs-env').click();
    await recipient.locator('.cs-env image[href*="' + ownSticker.assetId + '"]').first().waitFor();
    const rendered = recipient.locator(motion).first();
    await rendered.waitFor();
    assert.equal(await rendered.evaluate(node => node.getAnimations({ subtree: true }).length), 0);
    await recipient.emulateMedia({ reducedMotion: 'no-preference' });
    await recipient.waitForFunction(selector => globalThis.document.querySelector(selector)?.getAnimations({ subtree: true }).length > 0, motion);
    const served = await guest.get(`/api/designs/studio-catalog/sticker-media/${id}/${live.publishedRevision}`);
    assert.equal(served.status(), 200);
    assert.match(served.headers()['content-type'], /image\/webp/);

    await editor.goto(base + '/admin/studio-catalog/set/cherry-post/edit');
    await editor.locator('.cs-rail__item[data-tab=stickers]').click();
    await editor.getByRole('button', { name: 'Thêm vào thư viện sticker' }).click();
    const shared = editor.locator('.catalog-upload-dialog');
    const newId = 'qa-in-studio-sticker';
    const newPath = '/api/designs/admin/studio-catalog/sticker/' + newId;
    await shared.locator('[name=newId]').fill(newId);
    await shared.locator('[name=nameVi]').fill('Sticker từ Studio');
    await shared.locator('[name=nameEn]').fill('Studio sticker');
    await shared.locator('[name=author]').fill('QA');
    await shared.locator('[name=license]').fill('Synthetic QA artwork');
    await shared.locator('[name=file]').setInputFiles({ name: 'shared.png', mimeType: 'image/png', buffer });
    await shared.locator('[data-upload-save]').click();
    await shared.locator('[data-upload-publish] [name=reason]').selectOption('scheduled');
    assert(!(await apiJson(await guest.get('/api/designs/studio-catalog?kind=sticker'), 200)).stickers.some(s => s.id === newId));
    await Promise.all([editor.waitForResponse(response => new URL(response.url()).pathname === newPath + '/publish'),
      shared.locator('[data-upload-publish] button').click()]);
    await shared.locator('[data-upload-result] a[target=_blank]').waitFor();
    await shared.locator('[data-upload-dismiss]').click();
    await editor.getByRole('searchbox', { name: 'Tìm hình dán…' }).fill(newId);
    await editor.locator('button[data-sticker="' + newId + '"]').click();
    await editor.locator('.editor-save-status[data-tone=saved]').waitFor();
    console.log('PASS Admin uploads, publishes and hides moving sticker; Studio picker, saved draft, reduced-motion recipient, and pinned media verified');
  } finally {
    await Promise.all([editor.close(), studio.close(), recipient.close()]);
  }
}
