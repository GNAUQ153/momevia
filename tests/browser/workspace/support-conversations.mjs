import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { createHttpApp } from '../../../src/server/app.mjs';

const directory = await mkdtemp(path.join(tmpdir(), 'momevia-support-browser-'));
Object.assign(process.env, {
  NODE_ENV: 'test',
  IDENTITY_STORAGE: 'json',
  GIFTS_STORAGE: 'json',
  SUPPORT_STORAGE: 'json',
  DESIGNS_STORAGE: 'json',
  MOMEVIA_DATA_DIR: directory,
  PAYMENT_PROVIDER: 'manual',
  TEST_ACCOUNT_ENABLED: 'false',
});
const mail = [];
const config = { baseUrl: 'http://127.0.0.1', internalKey: randomUUID(), jwtSecret: randomUUID() };
const app = await createHttpApp(config, {
  sendSupportMail: async (message) => mail.push(message),
  staticOptions: { preferSourceClient: true },
});
const errors = [];
let browser;
try {
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const url = (config.baseUrl = 'http://127.0.0.1:' + app.server.address().port);
  app.modules.support.service.conversations.link = url + '/support';
  browser = await chromium.launch();
  const makePage = async (role, verified = true) => {
    const context = await browser.newContext({
      viewport: role === 'admin' ? { width: 1280, height: 950 } : { width: 375, height: 812 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === url ? route.continue() : route.abort(),
    );
    if (role) {
      const user = {
        id: randomUUID(),
        name: 'QA ' + role,
        email: (verified ? role : 'unverified') + '@example.test',
        role,
        provider: 'email',
        emailVerifiedAt: verified ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
      };
      const identity = app.modules.identity;
      await identity.service.users.insert(user);
      await context.addCookies([{ url, name: 'session', value: await identity.sessions.create(user) }]);
    }
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(45000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400 && response.url().includes('/api/support'))
        errors.push(response.status() + ' ' + response.url());
    });
    return page;
  };
  const admin = await makePage('admin');
  const guest = await makePage(null);
  await guest.goto(url + '/support');
  const settingsUrl = url + '/api/support/admin/mail-settings';
  assert.equal((await guest.request.get(settingsUrl)).status(), 401);
  await guest.locator('.support-inbox [data-action="support"]').click();
  const guestForm = guest.locator('#support-form');
  await guestForm.locator('[name=name]').fill('Hà My');
  await guestForm.locator('[name=email]').fill('hamy@example.test');
  await guestForm.locator('[name=phone]').fill('123');
  await guestForm.locator('textarea').fill('Mình cần hỗ trợ cập nhật thông tin trên thiệp.');
  await guestForm.locator('[type=submit]').click();
  await guestForm.locator('[role=alert]').waitFor();
  await guestForm.locator('[name=phone]').fill('0901 234 567');
  assert.equal(await guestForm.locator('[role=alert]').isVisible(), false);
  if (process.env.SUPPORT_CONFIRM_SHOTS) {
    await guest.setViewportSize({ width: 1024, height: 1250 });
    await guest.locator('.dialog').evaluate((dialog) => {
      dialog.scrollTop = 0;
    });
    await guest.locator('.dialog').screenshot({ path: path.join(process.env.SUPPORT_CONFIRM_SHOTS, 'lien-he.png') });
    await guest.setViewportSize({ width: 375, height: 812 });
  }
  await guestForm.locator('[type=submit]').click();
  assert.equal(await guest.locator('.support-confirm__phone').innerText(), '0901234567');
  await guest.locator('.support-confirm__warning').waitFor();
  await guest.locator('[data-support-edit]').click();
  assert.equal(await guestForm.locator('[name=phone]').inputValue(), '0901 234 567');
  await guestForm.locator('[type=submit]').click();
  await guest.locator('[data-support-accept]').click();
  const manualCode = await guest.locator('.support-success__code strong').innerText();
  assert.equal(mail.length, 0);
  await guest.context().close();
  await admin.goto(url + '/admin/support?q=' + manualCode);
  const panel = admin.locator('.support-settings');
  const toggle = panel.locator('[name=receipts]');
  const guide = panel.locator('.support-settings__guide');
  await toggle.waitFor();
  assert.equal(await guide.locator('code').first().isVisible(), false);
  for (const name of ['assignment', 'from', 'to']) await admin.locator(`[data-work-filter] [name="${name}"]`).waitFor();
  assert.equal(await toggle.isChecked(), false);
  if (process.env.SUPPORT_CONFIRM_SHOTS)
    await panel.screenshot({ path: path.join(process.env.SUPPORT_CONFIRM_SHOTS, 'thiet-lap.png') });
  await admin.locator('[data-work-open]').click();
  assert.equal(await admin.locator('[data-work-detail] a[href^="tel:"]').getAttribute('href'), 'tel:0901234567');
  if (process.env.SUPPORT_CONFIRM_SHOTS)
    await admin
      .locator('[data-work-detail]')
      .screenshot({ path: path.join(process.env.SUPPORT_CONFIRM_SHOTS, 'chi-tiet.png') });
  await toggle.check();
  await panel.locator('[type=submit]').click();
  await panel.locator('[data-settings-notice]').getByText('Đã lưu thiết lập email.').waitFor();
  await admin.reload();
  await toggle.waitFor();
  assert.equal(await toggle.isChecked(), true);
  assert.equal(mail.length, 0, 'Enabling receipts does not backfill old tickets');
  console.log('PASS manual intake, optional phone, contact link and admin activation');
  for (const role of ['sender', null]) {
    const page = await makePage(role);
    await page.goto(url + '/support');
    await page.locator('.support-inbox [data-action="support"]').click();
    await page.locator('#support-form [name="name"]').fill('QA Customer');
    const email = (role || 'guest') + '@example.test';
    const contactEmail = page.locator('#support-form [name="email"]');
    if (role) {
      assert.equal(
        (await page.request.post(settingsUrl, { data: { automaticReceipts: false, revision: 1 } })).status(),
        403,
      );
      assert.equal(await contactEmail.inputValue(), email);
      assert.equal(await contactEmail.isEditable(), false);
    } else await contactEmail.fill(email);
    const topic = page.locator('#support-form [name="topic"]');
    assert.equal(await page.locator('#support-form [name="orderCode"]').count(), 0);
    await topic.selectOption('payment');
    await page.locator('#support-form [name="orderCode"]').fill('12345678901');
    if (!role) {
      await topic.selectOption('gifts');
      assert.equal(await page.locator('#support-form [name="orderCode"]').count(), 0);
      await page.locator('#support-form [name="giftPath"]').fill(url + '/g/sampleCard42?invite=omitted#private');
    }
    const image = {
      name: 'sample.png',
      mimeType: 'image/png',
      buffer: await sharp({
        create: { width: 32, height: 16, channels: 3, background: 'purple' },
      })
        .png()
        .toBuffer(),
    };
    const attachment = page.locator('[data-support-photo]');
    await attachment.setInputFiles(image);
    await page.locator('[data-support-preview] img').waitFor();
    await page.locator('[data-support-remove]').click();
    assert.equal(await attachment.inputValue(), '');
    await attachment.setInputFiles(image);
    assert.ok(await page.locator('#support-form').evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
    const before = mail.length;
    await page.locator('#support-form [name="message"]').fill('Please help me with my card');
    await page.locator('#support-form [type="submit"]').click();
    await page.locator('[data-support-edit]').click();
    assert.equal(mail.length, before);
    assert.equal(await page.locator('#support-form [name="message"]').inputValue(), 'Please help me with my card');
    assert.ok((await attachment.inputValue()).endsWith('sample.png'));
    await page.locator('#support-form [type="submit"]').click();
    await page.locator('[data-support-accept]').click();
    const code = await page.locator('.support-success__code strong').innerText();
    assert.ok((await page.locator('.support-receipt').innerText()).includes(email));
    assert.equal(mail.length, before + 1, 'Creation sends only the receipt, without an OTP');
    const receipt = mail.at(-1);
    assert.equal(receipt.to, email);
    assert.equal(receipt.subject, 'Momevia đã tiếp nhận yêu cầu hỗ trợ của bạn');
    assert.ok(receipt.text.includes(code));
    assert.ok(receipt.text.includes(url + '/support'));
    assert.ok(receipt.text.includes(role ? 'đăng nhập bằng tài khoản' : 'tra cứu đơn gửi khi chưa đăng nhập'));
    assert.doesNotMatch(receipt.text, /QA Customer|Please help me|data:image|12345678901|sampleCard42|omitted/);
    await page.locator('.support-success [data-action="support-inbox"]').click();
    await admin.goto(url + '/admin/support?q=' + code);
    await admin.locator('[data-work-open]').click();
    await admin
      .getByText(role ? '12345678901' : '/g/sampleCard42', { exact: false })
      .first()
      .waitFor();
    await admin.locator('.support-evidence summary').click();
    await admin.locator('.support-evidence img').evaluate((image) => image.decode());
    assert.ok(!(await admin.locator('[data-work-detail]').innerText()).includes('omitted'));
    await admin.locator('[value="claim"]').click();
    const form = admin.locator('form.support-response');
    await form.locator('textarea').fill('Testing <b>reply</b>');
    if (role) assert.equal(await form.locator('select').inputValue(), 'web');
    if (role) await form.locator('select').selectOption('full');
    await form.locator('button[value="reply"]').click();
    await admin.locator('.support-turn--staff').waitFor();
    assert.equal(mail.length, before + 2);
    assert.equal(mail.at(-1).to, email);
    assert.equal(mail.at(-1).text.includes('Testing'), Boolean(role));
    await page.goto(url + '/support');
    if (role) {
      await page.locator('[data-ticket]').click();
    } else {
      const lookup = page.locator('[data-inbox-form="lookup"]');
      await lookup.locator('[name="code"]').fill(code);
      await lookup.locator('[name="email"]').fill(email);
      await lookup.locator('button').click();
      const verify = page.locator('[data-inbox-form="verify"]');
      await verify.waitFor();
      assert.equal(mail.length, before + 3);
      assert.equal(mail.at(-1).subject, 'Mã xác minh hộp thư hỗ trợ Momevia');
      await verify.locator('input').fill(mail.at(-1).text.match(/[0-9]{8}/)[0]);
      await verify.locator('button').click();
    }
    assert.equal(await page.locator('.support-turn--staff p').innerText(), 'Testing <b>reply</b>');
    await page.locator('.support-evidence summary').click();
    await page.locator('.support-evidence img').evaluate((image) => image.decode());
    assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
    assert.equal(await page.locator('.floating-tool--support').isVisible(), false);
    const reply = page.locator('[data-inbox-form="reply"]');
    await reply.locator('textarea').fill('Thanks for helping!');
    await reply.locator('button').click();
    await page.getByText('Thanks for helping!').waitFor();
    if (process.env.SUPPORT_QA_SCREENSHOT)
      await page.screenshot({ path: process.env.SUPPORT_QA_SCREENSHOT, fullPage: true });
    await admin.reload();
    await admin.locator('[data-work-open]').click();
    await admin.getByText('Thanks for helping!').waitFor();
    await admin.locator('[name="resolution"]').fill('Private staff note');
    await admin.locator('[value="resolve"]').click();
    await admin.locator('[value="reopen"]').waitFor();
    await page.context().close();
    console.log('PASS chromium 375px', role || 'guest', 'and desktop admin, send, mail, read, follow-up, close');
  }
  const alternate = await makePage('sender', false);
  const conversations = app.modules.support.service.conversations;
  const initialMail = mail.length;
  const count = () => conversations.repo.all().length;
  const initialTickets = count();
  await alternate.goto(url + '/support');
  await alternate.locator('[data-action="toggle-color-mode"]:visible').first().click();
  await alternate.locator('.support-inbox [data-action="support"]').click();
  const contact = alternate.locator('#support-form');
  await contact.locator('[name="email"]').fill('wrong@example.test');
  await contact.locator('textarea').fill('Mình muốn hỏi cách cập nhật thiệp đã gửi.');
  await contact.locator('[type="submit"]').click();
  await alternate.locator('.support-confirm').waitFor();
  await alternate.keyboard.press('Escape');
  await contact.waitFor();
  assert.equal(count(), initialTickets);
  assert.equal(mail.length, initialMail);
  await contact.locator('[name="email"]').fill('hamy@example.test');
  await contact.locator('[type="submit"]').click();
  assert.equal(await alternate.locator('.support-confirm__address').innerText(), 'hamy@example.test');
  assert.equal(count(), initialTickets);
  if (process.env.SUPPORT_CONFIRM_SHOTS)
    await alternate
      .locator('.dialog')
      .screenshot({ path: path.join(process.env.SUPPORT_CONFIRM_SHOTS, 'xac-nhan.png') });
  await alternate.locator('[data-support-accept]').click();
  await alternate.locator('.support-success').waitFor();
  assert.equal(count(), initialTickets + 1);
  assert.equal(mail.length, initialMail + 1);
  assert.equal(mail.at(-1).to, 'hamy@example.test');
  if (process.env.SUPPORT_CONFIRM_SHOTS)
    await alternate.locator('.dialog').screenshot({ path: path.join(process.env.SUPPORT_CONFIRM_SHOTS, 'da-gui.png') });
  conversations.sendMail = null;
  await admin.goto(url + '/admin/support');
  await toggle.waitFor();
  await toggle.uncheck();
  await panel.locator('[type=submit]').click();
  await panel.locator('[data-settings-notice]').getByText('Đã lưu thiết lập email.').waitFor();
  assert.equal(await toggle.isDisabled(), true);
  assert.equal(await guide.locator('code').first().isVisible(), false);
  await guide.locator('summary').press('Enter');
  await guide.getByText('GMAIL_SMTP_USER', { exact: true }).waitFor();
  await guide.locator('summary').press('Enter');
  await guide.getByText('GMAIL_SMTP_USER', { exact: true }).waitFor({ state: 'hidden' });
  if (process.env.SUPPORT_CONFIRM_SHOTS)
    await panel.screenshot({ path: path.join(process.env.SUPPORT_CONFIRM_SHOTS, 'setup.png') });
  await alternate.keyboard.press('Escape');
  await alternate.locator('.support-inbox [data-action="support"]').click();
  await contact.locator('[name="email"]').fill('hamy@example.test');
  await contact.locator('textarea').fill('Mình muốn hỏi cách cập nhật thiệp đã gửi.');
  await contact.locator('[type="submit"]').click();
  await alternate.locator('.support-confirm__warning').waitFor();
  if (process.env.SUPPORT_CONFIRM_SHOTS)
    await alternate
      .locator('.dialog')
      .screenshot({ path: path.join(process.env.SUPPORT_CONFIRM_SHOTS, 'chua-bat-email.png') });
  assert.equal(count(), initialTickets + 1);
  await alternate.locator('[data-support-accept]').click();
  assert.match(await alternate.locator('.support-receipt').innerText(), /không gửi email/);
  assert.equal(count(), initialTickets + 2);
  assert.equal(mail.length, initialMail + 1);
  console.log(
    'PASS dark mobile alternate email, cancel, edit, explicit confirmation, receipt and mail-disabled warning',
  );
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(errors);
  for (const context of browser?.contexts() || [])
    for (const page of context.pages())
      console.error(
        page.url(),
        (
          await page
            .locator('body')
            .innerText({ timeout: 1500 })
            .catch(() => '')
        ).slice(0, 1050),
      );
  throw error;
} finally {
  await browser?.close();
  app.server.close();
  await app.close();
  await rm(directory, { recursive: true, force: true });
}
