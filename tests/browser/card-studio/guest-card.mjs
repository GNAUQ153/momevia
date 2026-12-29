import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export async function checkGuestCard(
  page,
  base,
  { email = 'env-qa@example.test', password = 'EnvFixturePass123' } = {},
) {
  const writes = [];
  const collect = (request) => {
    if (request.method() === 'POST' && request.url().startsWith(base + '/api/designs/designs'))
      writes.push(request.url());
  };
  page.on('request', collect);
  const action = (name) => page.locator('[data-editor-action="' + name + '"]');
  const choose = (name) => page.locator('[data-guest-choice="' + name + '"]');
  const title = page.locator('.editor-title');
  const heading = 'Bản tạm · QA';
  await page.goto(base + '/design/new?selectedSet=cherry-post&type=greeting');
  await title.fill(heading);
  // Lớp lót phong thư: mọi người gửi (kể cả khách) đều có nút tải ảnh riêng; ảnh mặt phong thư vẫn chỉ dành cho creator.
  // Lớp lót là một nút riêng ở hàng mục con của Thiết kế.
  await page.locator('[data-sub-tab="envelope:liner"]').click();
  await page
    .locator('[data-creator-surface="liner"]')
    .getByRole('button', { name: 'Tải ảnh lên', exact: true })
    .waitFor();
  assert.equal(await page.locator('[data-creator-surface="envelope"]').count(), 0);
  const photo = await sharp({ create: { width: 96, height: 96, channels: 3, background: '#779aa8' } })
    .png()
    .toBuffer();
  await page.locator('.cs-stage-tab[data-stage="card"]').click();
  await page.locator('.cs-editor .cs-el--image').first().click();
  await page
    .locator('.cs-panel input[type="file"]')
    .first()
    .setInputFiles({ name: 'guest.png', mimeType: 'image/png', buffer: photo });
  await page.locator('.cs-editor .cs-el--image img[src^="data:image/"]').first().waitFor();
  await page.locator('.editor-save-status[data-tone="guest"]').waitFor({ state: 'attached' });
  const id = await page.evaluate(() => globalThis.history.state.guest.id);
  page.once('dialog', (dialog) => dialog.accept());
  await page.reload();
  await title.waitFor();
  assert.equal(await title.inputValue(), heading);
  assert.equal(await page.evaluate(() => globalThis.history.state.guest.id), id);
  await action('preview').click();
  await page.locator('dialog.cs-preview').waitFor();
  await page.keyboard.press('Escape');
  await action('studio').click();
  await choose('login').waitFor();
  assert.match(await page.locator('#guest-hint').innerText(), /đăng nhập hoặc đăng ký/i);
  assert.equal(await choose('leave').count(), 0);
  await choose('stay').click();
  assert.equal(await title.inputValue(), heading);
  await action('save-draft').click();
  await choose('login').click();
  await page.locator('#email-login-form').waitFor();
  await page.goBack();
  await title.waitFor();
  assert.equal(await page.evaluate(() => globalThis.sessionStorage.getItem('momevia:auth-return')), null);
  await action('publish').click();
  await choose('stay').click();
  await title.press('Control+s');
  await choose('register').click();
  await page.locator('#register-form').waitFor();
  await page.locator('.auth-switch a[href="/login"]').click();
  assert.deepEqual(writes, []);
  await page.locator('#email-login-form [name="email"]').fill(email);
  await page.locator('#email-login-form [name="password"]').fill(password);
  // The first attempt never reaches the server. On retry the save commits but its response is lost.
  await page.route('**/api/designs/designs', (route) => route.abort(), { times: 1 });
  await page.route(
    '**/designs/designs/*/save',
    async (route) => {
      assert.equal((await route.fetch()).status(), 200);
      await route.abort();
    },
    { times: 1 },
  );
  await page.locator('#email-login-form [type="submit"]').click();
  const lostSave = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/save'));
  await action('load-retry').click();
  await lostSave;
  // Recovery must work without history.state or an auth-return pointer.
  const studio = await page.context().newPage();
  studio.on('request', collect);
  try {
    await studio.goto(base + '/studio');
    await studio.locator('[data-guest-recover]').click();
    await studio.waitForURL(/\/design\/[a-f0-9-]{36}$/);
    await studio.locator('.editor-title').waitFor();
    await page.goto(studio.url());
  } finally {
    await studio.close();
  }
  await title.waitFor();
  const response = await page.request.get(
    base + '/api/designs/designs/' + new URL(page.url()).pathname.split('/').at(-1),
  );
  const { design } = await response.json();
  assert.equal(design.title, heading);
  assert.equal(design.document.assets.filter((ref) => ref.kind === 'image').length, 1);
  assert.equal(design.revision, 2);
  assert.equal(writes.filter((url) => url === base + '/api/designs/designs').length, 3);
  const drafts = await (await page.request.get(base + '/api/designs/designs')).json();
  assert.equal(drafts.designs.filter((row) => row.title === heading).length, 1);
  const changedAccount = await page.request.post(base + '/api/designs/designs', {
    data: { editor: 'card', expectedOwnerId: randomUUID(), mutationId: id, source: { kind: 'blank' } },
  });
  assert.equal(changedAccount.status(), 409);
  assert.equal((await changedAccount.json()).messageKey, 'trial.otherPending');
  assert.equal(await action('save-draft').count(), 0);
  page.off('request', collect);

  await page.context().clearCookies();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(base + '/explore');
  await page.locator('.design-set__use').first().click();
  await page.locator('dialog.create-dialog .create-choice--greeting').click();
  await title.fill('QA · gửi thiệp');
  await page.evaluate(() => globalThis.history.back());
  await choose('stay').click();
  assert.equal(await title.inputValue(), 'QA · gửi thiệp');
  assert(await action('save-draft').isVisible());
  await action('preview').click();
  await action('preview-send').click();
  await choose('register').click();
  const register = page.locator('#register-form');
  async function registerGuest() {
    await register.locator('[name="name"]').fill('QA Guest');
    await register.locator('[name="email"]').fill('guest-' + randomUUID() + '@example.test');
    for (const key of ['password', 'confirmPassword'])
      await register.locator('[name="' + key + '"]').fill('GuestTestDraft123!');
    await register.locator('#auth-terms').check();
    await register.locator('#auth-privacy').check();
    await register.locator('[type="submit"]').click();
  }
  const preflight = page.waitForResponse('**/designs/designs/*/preflight');
  await registerGuest();
  assert.equal((await preflight).status(), 200);
  assert.equal(await title.inputValue(), 'QA · gửi thiệp');
  const savedUrl = page.url();
  await page.context().clearCookies();
  await page.goto(savedUrl);
  await page.waitForURL('**/login');
  await page.goto(base + '/design/new?type=invitation');
  await page.locator('.cs-studio[data-mode="invitation"]').waitFor();
  await title.fill('QA · thiệp mời');
  await action('studio').click();
  await choose('login').waitFor();
  assert.equal(await choose('leave').count(), 0);
  await choose('stay').click();
  assert.equal(await title.inputValue(), 'QA · thiệp mời');
  assert.equal(await page.locator('.cs-studio').getAttribute('data-mode'), 'invitation');
  await action('studio').click();
  await choose('delete').click();
  await choose('stay').click();
  assert.equal(await title.inputValue(), 'QA · thiệp mời');
  await action('studio').click();
  await choose('delete').click();
  await choose('confirm-delete').click();
  await page.waitForURL('**/explore');
  await page.locator('.design-set__use').first().waitFor();
  assert.equal(await page.locator('.explore-drafts').count(), 0);
  await page.goto(base + '/design/new?type=invitation');
  await title.waitFor();
  assert.notEqual(await title.inputValue(), 'QA · thiệp mời');
  assert.equal(await choose('resume').count(), 0);
  const kept = 'Thiệp A · Lưu khi rời đi';
  await title.fill(kept);
  await action('studio').click();
  await choose('login').click();
  await page.locator('#email-login-form [name="email"]').fill(email);
  await page.locator('#email-login-form [name="password"]').fill(password);
  await page.locator('#email-login-form [type="submit"]').click();
  await page.waitForURL('**/explore');
  const saved = page.locator('.explore-draft').filter({ hasText: kept });
  await saved.locator('[data-draft-thumb][data-state="ready"]').waitFor();
  assert.equal(await saved.count(), 1);
  assert.equal(await page.locator('.explore-draft').filter({ hasText: heading }).count(), 1);
  assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
  await saved.locator('a').click();
  await title.waitFor();
  assert.equal(await title.inputValue(), kept);
  await page.goto(base + '/explore');
  const archived = page.waitForResponse('**/designs/designs/*/archive');
  page.once('dialog', (dialog) => dialog.accept());
  await saved.locator('[data-action="archive-design"]').click();
  assert((await archived).ok());
  await page.locator('.explore-draft').filter({ hasText: heading }).waitFor();
  await saved.waitFor({ state: 'detached' });
  // A second account must only see its own card, including when leaving through browser Back.
  await page.context().clearCookies();
  await page.goto(base + '/explore');
  await page.locator('.design-set__use').first().click();
  await page.locator('dialog.create-dialog .create-choice--greeting').click();
  const registered = 'Thiệp B · Đăng ký để lưu';
  await title.fill(registered);
  await page.evaluate(() => globalThis.history.back());
  await choose('register').click();
  await registerGuest();
  await page.waitForURL('**/explore');
  await page.locator('.explore-draft').filter({ hasText: registered }).waitFor();
  assert.equal(await page.locator('.explore-draft').count(), 1);
}
