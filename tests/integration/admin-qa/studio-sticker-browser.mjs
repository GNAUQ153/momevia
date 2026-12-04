import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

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
    await editor.locator('[data-catalog-new]').click();
    const metadata = editor.locator('[data-catalog-edit]');
    await metadata.locator('[name=id]').fill(id);
    await metadata.locator('[name=nameVi]').fill('Sticker động QA');
    await metadata.locator('[name=nameEn]').fill('QA Motion Sticker');
    await metadata.locator('[name=order]').fill('0');
    await post('', metadata.locator('[type=submit]'));
    const upload = editor.locator('[data-catalog-sticker-media]');
    await editor.locator('details').filter({ has: upload }).locator('summary').click();
    const buffer = await sharp({ create: { width: 48, height: 48, channels: 4, background: '#ae372a' } }).png().toBuffer();
    await upload.locator('[name=file]').setInputFiles({ name: 'qa-sticker.png', mimeType: 'image/png', buffer });
    await upload.locator('[name=rightsAuthor]').fill('QA');
    await upload.locator('[name=rightsLicense]').fill('Synthetic QA artwork');
    await upload.locator('[name=motion]').selectOption('bob');
    await post('/media', upload.locator('[type=submit]'));
    const actions = editor.locator('[data-catalog-action]');
    await actions.locator('[name=reason]').selectOption('scheduled');
    const { item: live } = await post('/publish', actions.locator('button[value=publish]'));
    assert.equal(live.status, 'published');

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
    assert.equal(await pick.count(), 0);
    await recipient.goto(base + `/g/${gift.slug}`);
    const rendered = recipient.locator(motion).first();
    await rendered.waitFor();
    assert.equal(await rendered.evaluate(node => node.getAnimations({ subtree: true }).length), 0);
    await recipient.emulateMedia({ reducedMotion: 'no-preference' });
    await recipient.waitForFunction(selector => globalThis.document.querySelector(selector)?.getAnimations({ subtree: true }).length > 0, motion);
    const served = await guest.get(`/api/designs/studio-catalog/sticker-media/${id}/${live.publishedRevision}`);
    assert.equal(served.status(), 200);
    assert.match(served.headers()['content-type'], /image\/webp/);
    console.log('PASS Admin uploads, publishes and hides moving sticker; Studio picker, saved draft, reduced-motion recipient, and pinned media verified');
  } finally {
    await Promise.all([editor.close(), studio.close(), recipient.close()]);
  }
}
