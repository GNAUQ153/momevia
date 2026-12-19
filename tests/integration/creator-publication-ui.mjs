import sharp from 'sharp';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

const base = '/designs/creator';
const community = '/designs/community/works';
const title = 'Thiệp bình minh dành tặng bạn';
const mobile = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };

async function waitForLayout(page) {
  await page.evaluate(async () => {
    await globalThis.document.fonts.ready;
    await new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
  });
}

async function checkLayout(page, label) {
  await waitForLayout(page);
  const dimensions = await page.evaluate(() => ({ viewport: globalThis.innerWidth, document: globalThis.document.documentElement.scrollWidth }));
  assert(dimensions.document <= dimensions.viewport, `${label}: horizontal overflow ${JSON.stringify(dimensions)}`);
}

async function changeUI(page, path, action) {
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api' + path),
    action(),
  ]);
  const body = await response.json();
  assert.equal(response.status(), 200, `${path}: ${body.code || body.message || response.status()}`);
  return body;
}

export async function checkPublicationUI({ browser, baseURL, admin, a, b, call, designId, shots }) {
  const pages = [];
  async function open(client, viewport = desktop, deviceScaleFactor = 1) {
    const page = await browser.newPage({ baseURL, storageState: await client.storageState(),
      viewport, deviceScaleFactor, reducedMotion: 'reduce' });
    pages.push(page);
    page.setDefaultTimeout(20000);
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    return page;
  }
  async function screenshot(page, name) {
    if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
  }

  try {
    const { design } = await call(a, '/designs/designs', { mutationId: randomUUID(), editor: 'card',
      source: { kind: 'blank' }, presetId: 'envelope-basic', title: 'Private QA' }, 201);
    assert.notEqual(design.id, designId, 'Publication UI must exercise a new draft');
    const studio = design.document.cardStudio;
    Object.assign(studio.card, { paper: '#fff5da', pattern: 'dots', patternColor: '#f7c89d', border: 'double', borderColor: '#964b48' });
    async function upload(background) {
      const data = Buffer.isBuffer(background) ? background
        : await sharp({ create: { width: 200, height: 180, channels: 4, background } }).png().toBuffer();
      const response = await a.post('/api/designs/designs/' + design.id + '/assets', {
        headers: { 'content-type': 'image/png', 'x-mutation-id': randomUUID() }, data,
      });
      assert.equal(response.status(), 201);
      const { asset } = await response.json();
      design.document.assets.push({ assetId: asset.id, kind: 'image' });
      return asset.id;
    }
    const chosen = studio.card.assetId = await upload('#afd5f8');
    const personal = studio.envelope.assetId = await upload('#ab1223');
    const source = await sharp(Buffer.concat([Buffer.alloc(96 * 96 * 4, 100), Buffer.alloc(96 * 96 * 4, 255)]),
      { raw: { width: 96, height: 192, channels: 4, pageHeight: 96 } }).gif({ delay: [150,250] }).toBuffer();
    const animation = source.toString('base64');
    await call(a, base + '/effects/prepare', { expectedOwnerId: randomUUID(), animation }, 403);
    const effect = await call(a, base + '/effects/prepare', { animation });
    const sheet = await upload(Buffer.from(effect.png, 'base64'));
    studio.backgroundEffect = { assetId: sheet, kinds: [], intensity: 1, frameDelays: effect.frameDelays, frameSpeed: 1.5 };
    studio.envelope.color = '#ef9b99';
    studio.background.color = '#f4c6cb';
    const shape = (id, type, x, y, width, height, rotation, props) => ({ id, type, x, y, width, height, rotation, props });
    const lettering = { text: 'PRIVATE', font: 'serif', size: 42, color: '#752948', align: 'center', italic: true };
    studio.card.elements.push(
      shape('portrait', 'image', 125, 145, 350, 375, 0, { assetId: null, frame: 'arch' }),
      shape('flower', 'sticker', 64, 365, 168, 168, -15, { sticker: 'daisy' }),
      shape('flower2', 'sticker', 386, 70, 135, 135, 12, { sticker: 'daisy' }),
      shape('word', 'text', 45, 535, 510, 105, 0, { ...lettering, binding: 'message' }),
      shape('sign', 'text', 90, 670, 420, 95, 0, { ...lettering, size: 32, binding: 'senderName' })
    );
    const malformed = structuredClone(design.document);
    malformed.cardStudio.backgroundEffect.frameDelays.push(200);
    await call(a, '/designs/designs/' + design.id + '/save', { expectedRevision: 1, mutationId: randomUUID(),
      document: malformed, title: 'QA' }, 422);
    await call(a, '/designs/designs/' + design.id + '/save', { expectedRevision: 1, mutationId: randomUUID(),
      document: design.document, title: 'Private QA' });
    const artist = await open(a);
    await artist.goto('/studio/creator/works');
    const form = artist.locator('[data-work-form]');
    await form.locator('[name=designId]').selectOption(design.id);
    assert.equal(await form.locator('[name=title]').inputValue(), '', 'Private draft title must never prefill the public title');
    const artwork = base + '/drafts/' + design.id + '/artwork';
    const privateRow = form.locator('[data-artwork-row][data-asset-id="' + personal + '"]');
    const selected = form.locator('[data-artwork-row][data-asset-id="' + chosen + '"]');
    await privateRow.waitFor();
    assert(await selected.locator('[data-work=artworkSubmit]').isDisabled());
    assert((await call(a, artwork)).images.every(image => image.status === 'private'));
    await call(a, artwork, { assetId: chosen, confirmed: false, designRevision: 2 }, 422);
    await call(a, artwork, { assetId: chosen, confirmed: true, designRevision: 1 }, 409);
    await selected.locator('[name=artworkConsent]').check();
    const { id: approval } = await changeUI(artist, artwork, () => selected.locator('[data-work=artworkSubmit]').click());
    const effectRow = form.locator('[data-artwork-row][data-asset-id="' + sheet + '"]');
    await effectRow.locator('[data-effect-frames]').click();
    await artist.locator('.creator-effect-dialog').waitFor();
    await artist.keyboard.press('Escape');
    await artist.locator('.creator-effect-dialog').waitFor({ state: 'detached' });
    const effectApproval = await call(a, artwork, { assetId: sheet, confirmed: true, designRevision: 2 });
    const pin = '/api' + base + '/artwork/' + approval;
    assert.equal((await b.get(pin)).status(), 404);
    assert.equal((await admin.get(pin)).status(), 200);
    const proposal = { id: null, designId: design.id, designRevision: 2, title, expectedRevision: 0, rights: true,
      fields: ['message','photo'], style: '', topic: '', collection: '', artworkIds: [approval] };
    await call(a, base + '/works', proposal, 403);
    const queue = '/designs/admin/community/artwork/' + approval;
    await call(a, queue, { decision: 'approve', reason: '', expectedRevision: 1 }, 403);
    const reviewer = await open(admin);
    await reviewer.goto('/admin/community');
    await reviewer.locator('[data-community-refresh]:enabled').waitFor();
    assert.equal(await reviewer.locator('[data-admin-tab=works] b').textContent(), '2');
    await reviewer.locator('[data-admin-tab=works]').click();
    const row = reviewer.locator('[data-queue=artwork][data-id="' + approval + '"]');
    await row.waitFor();
    const inspect = reviewer.locator('.creator-queue-row [data-effect-frames]').first();
    await inspect.click();
    const dialog = reviewer.locator('.creator-effect-dialog');
    await dialog.locator('input').fill('2');
    assert.equal(await dialog.locator('output').innerText(), '2 / 2');
    await dialog.locator('[data-effect-play]').click();
    assert.equal(await dialog.locator('img').evaluate(img => img.getAnimations()[0].playState), 'running');
    await dialog.locator('[data-effect-play]').click();
    if (shots) await dialog.screenshot({ path: join(shots, 'effect-review.png') });
    await reviewer.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await call(admin, '/designs/admin/community/artwork/' + effectApproval.id, { expectedRevision: 1, decision: 'approve', reason: 'QA' });
    await row.locator('[name=reason]').fill('Đủ điều kiện đi kèm mẫu');
    await screenshot(reviewer, 'artwork-review');
    await changeUI(reviewer, queue, () => row.locator('button[value=approve]').click());
    await row.waitFor({ state: 'detached' });
    await call(admin, queue, { decision: 'approve', reason: '', expectedRevision: 1 }, 409);
    await call(a, base + '/works', { ...proposal, artworkIds: [personal] }, 403);
    await form.locator('[data-work=artworkRefresh]').click();
    const include = selected.locator('[name=artworkId]');
    await include.waitFor();
    assert(!await include.isChecked(), 'Approval alone must never attach a file');
    assert(!await privateRow.locator('[name=artworkConsent]').isChecked());
    await include.check();
    await effectRow.locator('[name=artworkId]').check();
    for (const [width,height] of [[320,680],[390,844],[844,390],[1440,900]]) {
      await artist.setViewportSize({ width, height });
      await checkLayout(artist, 'artwork ' + width);
    }
    if (shots) {
      const choices = form.locator('[data-work-artwork]');
      await choices.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await choices.screenshot({ path: join(shots, 'artwork-choices.png') });
    }
    await form.locator('[name=title]').fill(title);
    await form.locator('[name=topic]').fill('Bình minh');
    await form.locator('[name=style]').fill('Giấy màu');
    await form.locator('[name=collection]').fill('Bộ thiệp QA');
    for (const field of ['photo', 'message']) {
      const control = form.locator(`[name=field][value="${field}"]`);
      assert(await control.isChecked() && await control.isDisabled(), `${field} must stay personalizable`);
    }
    await form.locator('[name=field][value=senderName]').check();
    await form.locator('[name=rights]').check();
    const { work } = await changeUI(artist, base + '/works', () => form.locator('button[type=submit]').press('Enter'));
    assert.deepEqual(work.artworkIds, [approval, effectApproval.id]);
    await artist.locator('[data-publish-panel] [data-pinned-artwork] img[data-artwork-id="' + approval + '"]').waitFor();
    assert.equal(work.title, title);
    assert.equal(work.designId, design.id);
    assert.equal(work.priceVnd, 0);
    const details = `${base}/works/${work.id}`;
    const panel = artist.locator('[data-publish-panel]');
    await panel.getByRole('heading', { name: `${title} · Bản nháp` }).waitFor();
    await checkLayout(artist, 'desktop work editor');
    await screenshot(artist, 'publication-work-desktop-vi');
    const { versionId } = await changeUI(artist, `${details}/submit`, () => panel.locator('[data-publish=submit]').press('Enter'));
    assert(versionId);
    await panel.getByRole('heading', { name: `${title} · Đang duyệt` }).waitFor();
    assert.equal((await call(b, `${community}?id=${work.id}`)).total, 0, 'Pending work must stay private');

    const moderator = await open(admin);
    await moderator.goto('/admin/community');
    await moderator.locator('[data-admin-tab=profiles]').press('ArrowRight');
    await moderator.locator('[data-admin-tab=works][aria-selected=true]').waitFor();
    const review = moderator.locator(`[data-queue=reviews][data-id="${versionId}"]`);
    await review.locator('[name=reason]').fill('Bản kiểm thử giao diện');
    await screenshot(moderator, 'publication-admin-desktop-vi');
    await changeUI(moderator, `/designs/admin/community/reviews/${versionId}/decision`,
      () => review.locator('button[value=approve]').press('Enter'));
    await review.waitFor({ state: 'detached' });
    assert.equal((await call(b, `${community}?id=${work.id}`)).total, 0, 'Approval must not publish a work automatically');

    await artist.reload({ waitUntil: 'domcontentloaded' });
    await artist.locator(`[data-work=edit][data-id="${work.id}"]`).press('Enter');
    await panel.getByRole('heading', { name: `${title} · Đã duyệt` }).waitFor();
    const published = await changeUI(artist, `${details}/publish`, () => panel.locator('[data-publish=publish]').press('Enter'));
    assert.equal(published.work.publishedVersionId, versionId);
    await panel.getByRole('heading', { name: `${title} · Đã công bố` }).waitFor();
    const publicWork = (await call(b, `${community}?id=${work.id}`)).works[0];
    assert.equal(publicWork.versionId, versionId);
    assert([approval, chosen, personal].every(id => !JSON.stringify(publicWork).includes(id)));
    assert.equal((await b.get(pin)).status(), 404);
    const thumb = await b.get('/api' + community + '/' + work.id + '/cover?versionId=' + versionId);
    const pixel = await sharp(await thumb.body()).extract({ left: 315, top: 95, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    // The PNG thumbnail palette may round channel values.
    assert([175,213,248].every((channel, i) => Math.abs(pixel[i] - channel) <= 2), 'Cover missing the approved blue paper');
    const usePath = community + '/' + work.id + '/use';
    const request = { versionId, mutationId: randomUUID() };
    const { designId: copyId } = await call(b, usePath, request);
    assert.equal((await call(b, usePath, request)).designId, copyId);
    const copyPath = '/designs/designs/' + copyId;
    const { document } = (await call(b, copyPath)).design;
    const newId = document.cardStudio.card.assetId;
    assert(newId && ![approval, chosen, personal].includes(newId));
    const received = document.cardStudio.backgroundEffect;
    assert.deepEqual(received.frameDelays, [150,250]);
    assert.equal(received.frameSpeed, 1.5);
    assert(![sheet, effectApproval.id].includes(received.assetId));
    assert.deepEqual(document.assets, [{ assetId: newId, kind: 'image' }, { assetId: received.assetId, kind: 'image' }]);
    assert(!document.cardStudio.envelope.assetId);
    const copied = '/api' + copyPath + '/assets/' + newId;
    assert.equal((await a.get(copied)).status(), 404);
    assert.deepEqual(await (await b.get(copied)).body(), await (await admin.get(pin)).body());
    const blank = (await call(b, '/designs/designs', { mutationId: randomUUID(), editor: 'card',
      source: { kind: 'blank' }, presetId: 'envelope-basic', title: 'QA' }, 201)).design;
    const update = { document, expectedRevision: 1, mutationId: randomUUID(), title: 'QA' };
    await call(b, '/designs/designs/' + blank.id + '/save', update, 403);
    await call(b, copyPath + '/save', { ...update, mutationId: randomUUID() });
    console.log('PASS D06 explicit consent, approval, selection, private omission, pinned copy and replay');
    assert(!/Private QA|designId|ownerId|document/.test(JSON.stringify(publicWork)), 'Public lookup must contain no private draft fields');

    const sender = await open(b);
    const explorePath = '/explore?cardType=greeting';
    const exploreFilter = sender.locator('input[name=cardType][value=greeting]');
    const publicCard = sender.locator('.creator-community-card__link').filter({ hasText: title });
    const previewPath = `/community/works/${work.id}`;
    await sender.goto(explorePath);
    await sender.waitForFunction(() => globalThis.document.querySelector('input[name=cardType][value=greeting]')?.checked);
    await publicCard.waitFor();
    await publicCard.scrollIntoViewIfNeeded();
    await publicCard.press('Enter');
    await sender.waitForURL(url => url.pathname === previewPath);
    await sender.goBack({ waitUntil: 'domcontentloaded' });
    await sender.waitForURL(url => url.pathname + url.search === explorePath);
    await sender.waitForFunction(() => globalThis.document.querySelector('input[name=cardType][value=greeting]')?.checked);
    assert(await exploreFilter.isChecked(), 'Explore must keep the greeting card filter on browser Back');
    const priorY = await sender.evaluate(() => globalThis.history.state?.exploreReturnY);
    if (priorY > 0) await sender.waitForFunction(y => Math.abs(y - globalThis.scrollY) <= 4, priorY);
    await publicCard.waitFor();
    assert(await sender.locator('.design-set:not([data-work-id]):visible').count() > 0, 'Explore must retain Momevia cards in the shared list');
    const filter = sender.locator('[data-design-filters] [data-community-filters]');
    assert.equal(await filter.locator('[data-source]').count(), 0);
    await filter.locator('[name=q]').fill('Bình minh');
    await filter.locator('[name=price]').selectOption('free');
    await filter.locator('[name=q]').press('Enter');
    await sender.waitForURL(url => url.searchParams.get('q') === 'Bình minh' && url.searchParams.get('price') === 'free');
    await publicCard.waitFor();
    await sender.setViewportSize(mobile);
    await checkLayout(sender, 'Vietnamese mobile community filters');
    await screenshot(sender, 'publication-browse-mobile-vi');
    await publicCard.press('Enter');
    await sender.waitForURL(url => url.pathname === previewPath);
    await sender.getByRole('heading', { name: title, exact: true }).waitFor();
    const cover = sender.locator('.creator-community-cover--detail img');
    await sender.waitForFunction(() => {
      const image = globalThis.document.querySelector('.creator-community-cover--detail img');
      return image?.complete && image.naturalWidth > 0 && image.hasAttribute('data-community-cover');
    });
    assert((await cover.getAttribute('src')).endsWith(`versionId=${versionId}`));
    await checkLayout(sender, 'Vietnamese mobile public preview');
    await screenshot(sender, 'publication-preview-mobile-vi');
    await sender.locator('[data-community-back]').click();
    await sender.waitForURL(url => url.searchParams.get('q') === 'Bình minh' && url.searchParams.get('price') === 'free');
    await publicCard.waitFor();
    assert.equal(await filter.locator('[name=q]').inputValue(), 'Bình minh');
    assert.equal(await filter.locator('[name=price]').inputValue(), 'free');

    await sender.setViewportSize(desktop);
    await sender.locator('#site-header .nav-actions [data-locale-select]').selectOption('en');
    await sender.getByRole('heading', { name: 'Explore card designs', exact: true }).waitFor();
    const englishSearch = filter.getByRole('searchbox', { name: 'Find works', exact: true });
    const englishPrice = filter.getByRole('combobox', { name: 'Price', exact: true });
    await englishSearch.waitFor();
    assert.equal(await englishSearch.inputValue(), 'Bình minh');
    assert.equal(await englishPrice.inputValue(), 'free');
    assert.equal(await englishPrice.locator('option:checked').textContent(), 'Free');
    await publicCard.getByRole('heading', { name: title }).waitFor();
    await checkLayout(sender, 'English desktop community');
    await screenshot(sender, 'publication-browse-desktop-en');
    await sender.setViewportSize(mobile);
    await publicCard.press('Enter');
    await sender.getByRole('button', { name: 'Use template' }).waitFor();
    await checkLayout(sender, 'English mobile public preview');
    await screenshot(sender, 'publication-preview-mobile-en');

    // A 1280-pixel browser at 200% presents a 640 CSS-pixel layout viewport.
    const zoom = await open(b, { width: 640, height: 450 }, 2);
    await zoom.goto(previewPath);
    const use = zoom.getByRole('button', { name: 'Dùng mẫu' });
    await use.waitFor();
    await use.focus();
    assert(await use.evaluate(element => element === globalThis.document.activeElement));
    await checkLayout(zoom, 'public preview at 200% reflow equivalent');
    await screenshot(zoom, 'publication-preview-200-reflow');
    console.log('PASS G3 publication UI create, submit, Admin approve, Creator publish, filtered Back, VI/EN keyboard and 200% reflow');
  } finally {
    await Promise.all(pages.map(page => page.close()));
  }
}
