import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, devices } from 'playwright';

async function openPacket(root, { touch = false } = {}) {
  const stage = root.locator('.cs-env-stage');
  await stage.locator('.cs-env[data-red-packet]').waitFor();
  const flip = stage.locator('[data-red-packet-control="flip"]');
  const flap = stage.locator('[data-red-packet-control="open"]');
  assert.equal(await stage.getAttribute('data-side'), 'back');
  assert(await flap.isHidden());
  assert(await stage.locator('.cs-env__items').isHidden());
  const hint = root.locator('.cs-red-packet__hint');
  assert.equal(await hint.innerText(), await flip.getAttribute('aria-label'));
  if (touch) await flip.tap();
  else await flip.press('Enter');
  assert.equal(await stage.getAttribute('data-side'), 'front');
  assert(await flip.isHidden());
  assert.equal(await hint.innerText(), await flap.getAttribute('aria-label'));
  if (touch) await flap.tap();
  else await flap.press('Enter');
  const viewer = root.locator('.cs-viewer:not([hidden])');
  await viewer.locator('.cs-card').first().waitFor();
  await stage.evaluate(async el => {
    await new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
    await Promise.all(el.querySelector('.cs-env').getAnimations().map(motion => motion.finished));
  });
  const geometry = await stage.evaluate(el => {
    const envelope = el.querySelector('.cs-env').getBoundingClientRect();
    const card = el.querySelector('.cs-env__items [data-item="card"]').getBoundingClientRect();
    const flap = el.querySelector('.cs-env__flap-in > svg');
    const lining = flap.querySelector(':scope > path').getBoundingClientRect();
    return { gap: envelope.top - card.bottom, ratio: card.width / card.height, opacity: globalThis.getComputedStyle(flap).opacity,
      liningGap: envelope.top - lining.bottom, liningHeight: lining.height / envelope.height };
  });
  assert(geometry.gap >= 0, 'The entire card clears the mouth before reading');
  assert(Math.abs(geometry.ratio - 600 / 840) < .04, 'The card keeps its original aspect ratio');
  assert.equal(geometry.opacity, '1');
  assert.ok(Math.abs(geometry.liningGap) < 3, 'The inside of the flap meets the packet at the top fold');
  assert.ok(Math.abs(geometry.liningHeight - 177 / 1080) < .01, 'The open lining keeps its original height');
  const back = viewer.locator('.cs-viewer__back');
  if (touch) await back.tap();
  else await back.click();
  await viewer.waitFor({ state: 'hidden' });
  await flip.waitFor();
  assert.equal(await stage.getAttribute('data-side'), 'back');
  assert(await stage.locator('.cs-env__items').isHidden());
  assert(await flap.isHidden());
}

export async function runRedPacketBrowser(base, account) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const desktop = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
    const phone = await browser.newContext({ ...devices['Pixel 7'], reducedMotion: 'no-preference' });
    const sender = await desktop.newPage();
    await sender.goto(base + '/login');
    const login = sender.locator('#email-login-form');
    await login.locator('[name="email"]').fill(account.email);
    await login.locator('[name="password"]').fill(account.password);
    await login.locator('[type="submit"]').click();
    await sender.waitForURL('**/studio');
    await sender.goto(base + '/design/new?type=greeting&selectedSet=cherry-post');
    await sender.waitForURL(/\/design\/[a-f\d-]{36}$/);
    const id = new URL(sender.url()).pathname.split('/').at(-1);
    const studio = sender.locator('.cs-studio');
    await studio.locator('button[data-value="red-packet"]').click();
    assert.equal(await studio.locator('button[data-value="straight"]').count(), 0);
    const studioStage = studio.locator('.cs-canvas__envelope .cs-env-stage');
    await studioStage.locator('[data-red-packet-control="flip"]').waitFor();
    const stageBounds = await studioStage.locator('[data-red-packet-control="flip"]').boundingBox();
    await sender.mouse.move(stageBounds.x + stageBounds.width * .12, stageBounds.y + stageBounds.height * .5);
    await sender.mouse.down();
    await sender.mouse.move(stageBounds.x + stageBounds.width * .93, stageBounds.y + stageBounds.height * .53, { steps: 8 });
    await sender.mouse.up();
    assert.equal(await studioStage.getAttribute('data-side'), 'front');
    await studio.locator('[data-red-packet-title]').fill('Mừng xuân');
    assert.equal(await studioStage.getAttribute('data-side'), 'back');
    assert.equal(await studioStage.locator('.cs-red-packet__title').innerText(), 'Mừng xuân');
    await studio.locator('.cs-canvas__envelope [data-red-packet]').first().waitFor();
    await sender.locator('.editor-save-status[data-tone="saved"]').waitFor();
    await sender.reload();
    assert.equal(await studio.locator('button[data-value="red-packet"]').getAttribute('aria-checked'), 'true');
    await sender.locator('[data-editor-action="preview"]').click();
    const preview = sender.locator('dialog.cs-preview[open]');
    await openPacket(preview);
    const hint = preview.locator('.cs-red-packet__hint');
    await hint.click();
    const lid = preview.locator('[data-red-packet-control="open"]');
    await lid.waitFor();
    const { x, y, width, height } = await lid.boundingBox();
    const pull = async distance => {
      await sender.mouse.move(x + width / 2, y + height * .8);
      await sender.mouse.down();
      await sender.mouse.move(x + width / 2, y + height * .8 - distance, { steps: 8 });
      await sender.mouse.up();
    };
    await pull(8);
    assert(await lid.isVisible());
    await pull(height);
    await preview.locator('.cs-viewer:not([hidden]) .cs-card').first().waitFor();
    await sender.locator('[data-editor-action="preview-close"]').click();

    const route = base + '/api/designs/designs/' + id;
    const response = await sender.request.get(route);
    const { design } = await response.json();
    assert.equal(design.document.cardStudio.envelope.delivery, 'red-packet');
    assert.equal(design.document.cardStudio.envelope.packetTitle, 'Mừng xuân');
    for (const [key, value] of Object.entries({ recipientName: 'Mai', senderName: 'An', message: 'Chúc mừng năm mới!' })) {
      design.document.bindings[key].value = value;
    }
    const saved = await sender.request.post(route + '/save', {
      headers: { origin: base },
      data: { document: design.document, title: design.title, expectedRevision: design.revision, mutationId: randomUUID() },
    });
    assert.equal(saved.status(), 200, await saved.text());
    const updated = await sender.request.get(route);
    const { design: ready } = await updated.json();
    assert.equal(ready.document.cardStudio.envelope.delivery, 'red-packet');
    const preflight = await sender.request.post(route + '/preflight', {
      headers: { origin: base }, data: { expectedRevision: ready.revision },
    });
    assert.equal(preflight.status(), 200, await preflight.text());
    const check = await preflight.json();
    assert(check.canPublish, JSON.stringify(check));
    const publication = await sender.request.post(base + '/api/gifts/gifts/from-design', {
      headers: { origin: base },
      data: {
        designId: design.id, expectedRevision: ready.revision, expectedDocumentHash: check.documentHash,
        idempotencyKey: randomUUID(), access: { open: 'link', send: 'link', read: 'link' },
      },
    });
    assert.equal(publication.status(), 201, await publication.text());
    const { gift } = await publication.json();
    const recipient = await phone.newPage();
    await recipient.goto(base + '/g/' + gift.slug);
    assert.equal(await recipient.locator('.cs-red-packet__title').textContent(), 'Mừng xuân');
    await openPacket(recipient.locator('.cs-player').first(), { touch: true });
    console.log('PASS red packet: Studio, autosave, preview, publishing and touch recipient opening.');
  } finally {
    await browser.close();
  }
}
