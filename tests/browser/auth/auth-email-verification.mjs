import assert from 'node:assert/strict';
import { chromium } from 'playwright';

async function assertReflow(page, scope) {
  const overflow = await page.locator(scope).evaluate(panel => {
    const textSizes = [...panel.querySelectorAll('h1, p, label, span, button, input, a')]
      .map(node => [node, node.style.fontSize, parseFloat(globalThis.getComputedStyle(node).fontSize)]);
    for (const [node, , size] of textSizes) if (Number.isFinite(size)) node.style.fontSize = `${size * 2}px`;
    const range = panel.ownerDocument.createRange();
    const clipping = [];
    for (const [node] of textSizes) {
      if (!node.getClientRects().length || node.closest('.visually-hidden')) continue;
      for (const child of node.childNodes) if (child.nodeType === 3 && child.textContent.trim()) {
        range.selectNodeContents(child);
        if ([...range.getClientRects()].some(rect => rect.left < -1 || rect.right > panel.ownerDocument.documentElement.clientWidth + 1))
          clipping.push(node.tagName.toLowerCase());
      }
      if (node.matches('button, a.btn, input:not([type=hidden])') && node.getBoundingClientRect().height < 24) clipping.push(node.tagName.toLowerCase());
    }
    const overflow = panel.ownerDocument.documentElement.scrollWidth > panel.ownerDocument.documentElement.clientWidth + 1;
    for (const [node, size] of textSizes) node.style.fontSize = size;
    return { overflow, clipping };
  });
  assert.deepEqual(overflow, { overflow: false, clipping: [] }, `320 px + 200% text at ${page.url()}`);
}

async function assertFieldError(field, text) {
  await field.page().waitForFunction(input => input.getAttribute('aria-invalid') === 'true', await field.elementHandle());
  const error = await field.evaluate(input => {
    const ids = input.getAttribute('aria-describedby').split(/\s+/);
    return input.ownerDocument.getElementById(ids.at(-1)).textContent;
  });
  assert.match(error, text);
}

async function assertRecoveryContrast(page) {
  const ratios = await page.locator('.recovery-panel').evaluate(panel => {
    const style = node => globalThis.getComputedStyle(node);
    const luminance = rgb => {
      const channels = rgb.match(/\d+/g).slice(0, 3).map(number => Number(number) / 255);
      return channels.map(fraction => fraction <= 0.04045 ? fraction / 12.92 : ((fraction + 0.055) / 1.055) ** 2.4)
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    };
    const contrast = (a, b) => {
      const colors = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (colors[0] + 0.05) / (colors[1] + 0.05);
    };
    const background = style(panel).backgroundColor;
    const label = style(panel.querySelector('label.field > span'));
    const input = style(panel.querySelector('label.field input'));
    const hint = style(panel.querySelector('#recovery-code-hint'));
    return {
      label: contrast(label.color, background),
      hint: contrast(hint.color, background),
      text: contrast(input.color, input.backgroundColor),
      border: contrast(input.borderTopColor, background),
    };
  });
  for (const [element, ratio] of Object.entries(ratios))
    assert.ok(ratio >= (element === 'border' ? 3 : 4.5), `${element} contrast ${ratio.toFixed(2)} at ${page.url()}`);
}

async function paste(page, field, value) {
  await page.evaluate(value => globalThis.navigator.clipboard.writeText(value), value);
  await field.focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+v');
  assert.equal(await field.inputValue(), value);
}

export async function runAuthEmailBrowser({ base, mailCode, emailOf, oldPassword, changedPassword, resetPassword }) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    for (const [locale, colorScheme] of [['vi', 'light'], ['en', 'dark']]) {
      const context = await browser.newContext({ viewport: { width: 320, height: 700 }, colorScheme,
        permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce' });
      await context.addInitScript(locale => globalThis.localStorage.setItem('momevia-locale', locale), locale);
      const alias = `browser-${locale}`, email = emailOf(alias);
      const passwordCopy = locale === 'vi' ? /thường được sử dụng/ : /commonly used/;
      let page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base + '/studio');
      await page.waitForURL('**/login');
      const loginEmail = page.locator('#email-login-form [name="email"]');
      await loginEmail.waitFor();
      assert.equal(await loginEmail.getAttribute('autocomplete'), 'username');
      await assertReflow(page, '#email-login-form');
      await page.locator('.auth-switch--signup').getByRole('link').click();
      const register = page.locator('#register-form');
      const signupPassword = register.locator('[name="password"]');
      await register.locator('[name="name"]').fill('Browser Auth QA');
      await register.locator('[name="email"]').fill(email);
      await signupPassword.fill('Password123!');
      await register.locator('[name="confirmPassword"]').fill('Password123!');
      await register.locator('#auth-terms').check();
      await register.locator('#auth-privacy').check();
      await register.locator('[type=submit]').press('Enter');
      await assertFieldError(signupPassword, passwordCopy);
      await assertReflow(page, '#register-form');
      await signupPassword.fill(oldPassword);
      await register.locator('[name="confirmPassword"]').fill(oldPassword);
      await register.locator('[type=submit]').press('Enter');
      await page.waitForURL('**/verify-email');
      let codeInput = page.locator('[autocomplete="one-time-code"]');
      await codeInput.waitFor();
      await page.waitForFunction(() => globalThis.document.activeElement.name === 'code');
      const firstCode = await mailCode(alias);
      assert.equal((await (await page.request.get(base + '/api/auth/me')).json()).user, null);
      assert.equal((await page.request.get(base + '/api/studio/drafts')).status(), 401);
      await page.reload();
      await codeInput.waitFor();
      assert.equal(await codeInput.count(), 1);
      assert.equal(await page.locator('[data-recovery-countdown]').getAttribute('aria-hidden'), 'true');
      assert.equal(await page.locator('[data-recovery-send]').isDisabled(), true);
      await assertReflow(page, '.recovery-panel');
      await assertRecoveryContrast(page);
      await page.close();
      page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base + '/studio');
      await page.waitForURL('**/login');
      const resume = page.locator('#email-login-form');
      await resume.locator('[name="email"]').fill(email);
      await resume.locator('[name="password"]').fill(oldPassword);
      await resume.locator('[type=submit]').press('Enter');
      await page.waitForURL('**/verify-email');
      codeInput = page.locator('[autocomplete="one-time-code"]');
      await codeInput.waitFor();
      assert.equal(await mailCode(alias), firstCode);
      await paste(page, codeInput, firstCode);
      await page.locator('#recovery-confirm-form [type=submit]').press('Enter');
      await page.waitForURL('**/studio');

      // Reopen in a new tab, sign in, then set a new password in Privacy Center.
      await page.request.post(base + '/api/auth/logout', { data: {} });
      await page.close();
      page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base + '/login');
      await page.locator('[name="email"]').fill(email);
      await page.locator('[name="password"]').fill(oldPassword);
      await page.locator('#email-login-form [type=submit]').press('Enter');
      await page.waitForURL('**/studio');
      await page.goto(base + '/privacy-center');
      const change = page.locator('#privacy-password-form');
      await change.locator('[name="currentPassword"]').fill(oldPassword);
      await change.locator('[name="password"]').fill('Password123!');
      await change.locator('[name="confirmPassword"]').fill('Password123!');
      await change.locator('[name="confirmLogout"]').check();
      await change.locator('[type=submit]').press('Enter');
      await assertFieldError(change.locator('[name="password"]'), passwordCopy);
      await assertReflow(page, '#privacy-password-form');
      await change.locator('[name="password"]').fill(changedPassword);
      await change.locator('[name="confirmPassword"]').fill(changedPassword);
      await change.locator('[type=submit]').press('Enter');
      await page.locator('[data-password-result]').waitFor();
      assert.equal((await (await page.request.get(base + '/api/auth/me')).json()).user, null);

      await page.goto(base + '/recover');
      const request = page.locator('#recovery-request-form');
      await request.locator('[name="email"]').fill(emailOf('mistyped'));
      await request.locator('[type=submit]').press('Enter');
      const editEmail = request.locator('[data-recovery-edit]');
      await editEmail.waitFor();
      await editEmail.press('Enter');
      assert.equal(await page.evaluate(() => globalThis.document.activeElement.name), 'email');
      await request.locator('[name="email"]').fill(email);
      await request.locator('[type=submit]').press('Enter');
      const code = await mailCode(alias, 2);
      const confirm = page.locator('#recovery-confirm-form');
      codeInput = confirm.locator('[name="code"]');
      await codeInput.waitFor();
      await paste(page, codeInput, '00001234');
      await paste(page, codeInput, code);
      await confirm.locator('[name="password"]').fill('VietNam@123');
      await confirm.locator('[name="confirmPassword"]').fill('VietNam@123');
      await confirm.locator('[type=submit]').press('Enter');
      await assertFieldError(confirm.locator('[name="password"]'), passwordCopy);
      await assertReflow(page, '.recovery-panel');
      await assertRecoveryContrast(page);
      await confirm.locator('[name="password"]').fill(resetPassword);
      await confirm.locator('[name="confirmPassword"]').fill(resetPassword);
      await confirm.locator('[type=submit]').press('Enter');
      await page.waitForURL('**/studio');
      assert.equal((await (await page.request.get(base + '/api/auth/me')).json()).user.emailVerified, true);
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('PASS Chrome (VI/light, EN/dark): signup, reload, verify, login, change, edit email, paste, reset, field errors and 320 px / 200% text.');
  } finally {
    await browser.close();
  }
}
