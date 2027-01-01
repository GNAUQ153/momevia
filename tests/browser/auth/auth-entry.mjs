import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import { registrationPolicyVersion } from '../../../web/js/shared/registration-consent.js';

export async function runAuthEntryBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-12-05T02:00:00Z'));
    for (const route of ['login', 'register']) {
      for (const [width, height] of [[320, 640], [390, 844], [1100, 760], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await page.goto(base + '/' + route);
        const panel = page.locator('.auth-panel');
        const headline = panel.getByRole('heading', { level: 1 });
        await headline.waitFor();
        assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width);
        assert.equal(await panel.locator('[data-action="support"]').count(), 0);
        const support = page.locator('.site-tools .floating-tool--support');
        await support.waitFor();
        assert.equal(await page.locator('[data-action="support"]:visible').count(), 1);
        assert.equal(await support.getAttribute('aria-label'), 'Liên hệ hỗ trợ');
        const supportBox = await support.boundingBox();
        assert(supportBox && supportBox.width >= 44 && supportBox.height >= 44);
        assert(supportBox.x + supportBox.width >= width - 32 && supportBox.x + supportBox.width <= width);
        assert(supportBox.y + supportBox.height >= height - 32 && supportBox.y + supportBox.height <= height);
        assert.equal(await page.locator('#site-header [data-action="support"]').count(), 0);
        if (width <= 390) {
          if (width === 320) await support.click();
          else await support.press('Enter');
          const form = page.locator('#support-form');
          await form.waitFor();
          await page.keyboard.press('Escape');
          await form.waitFor({ state: 'detached' });
          assert(await support.evaluate(node => node === node.ownerDocument.activeElement));
          await page.mouse.move(0, 0);
        }
        const showcase = page.locator('.auth-showcase');
        assert.equal(await showcase.isVisible(), width > 990);
        if (width > 990) {
          const artBox = await showcase.boundingBox();
          const panelBox = await panel.boundingBox();
          assert(artBox.x + artBox.width <= panelBox.x + 1);
          assert.equal(artBox.y, panelBox.y);
        }
        const input = panel.locator('input[name="email"]');
        assert.equal(await input.getAttribute('placeholder'), 'Nhập địa chỉ email');
        assert.equal(await panel.locator('input[name="password"]').getAttribute('placeholder'), 'Nhập mật khẩu');
        if (route === 'register') {
          assert.equal(await panel.locator('input[name="confirmPassword"]').getAttribute('placeholder'), 'Nhập lại mật khẩu');
          assert.equal(await panel.locator('.auth-password-rules').isHidden(), true);
          const nameBox = await panel.locator('input[name="name"]').boundingBox();
          const emailBox = await input.boundingBox();
          assert.equal(nameBox.x, emailBox.x);
          assert(nameBox.y + nameBox.height < emailBox.y);
        }
        // Both forms use the shared input radius from controls.css.
        for (const field of await panel.locator('.auth-input input').all()) {
          const { actual, expected } = await field.evaluate(node => {
            const style = globalThis.getComputedStyle(node);
            return { actual: style.borderRadius, expected: style.getPropertyValue('--radius-sm').trim() };
          });
          assert.match(expected, /^[1-9][0-9]*px$/);
          assert.equal(actual, expected);
          assert.equal(await field.evaluate(node => globalThis.getComputedStyle(node).fontSize), '16px');
          assert((await field.boundingBox()).height >= 44);
        }
        // Đồng hồ đặt trong mùa Tết (5/12/2026): form dùng nền giấy kem Tết như Trang chủ, Khám phá, Giới thiệu.
        assert.deepEqual(await panel.evaluate(node => globalThis.getComputedStyle(node).backgroundColor), 'rgb(255, 250, 241)');
        if (width <= 390) {
          const submit = panel.locator('button[type="submit"]');
          await submit.scrollIntoViewIfNeeded();
          const submitBox = await submit.boundingBox();
          assert(submitBox.y + submitBox.height < supportBox.y);
          assert.deepEqual(await support.boundingBox(), supportBox);
        }
        if (process.env.BROWSER_ARTIFACT_DIR && (width === 390 || width === 1440)) {
          await page.evaluate(() => globalThis.document.fonts.ready);
          await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, `auth-${route}-${width}.png`), fullPage: true });
        }
      }
    }
    const register = page.locator('#register-form');
    const password = register.locator('input[name="password"]');
    const confirmation = register.locator('input[name="confirmPassword"]');
    const terms = register.locator('#auth-terms');
    const privacy = register.locator('#auth-privacy');
    const registerSubmit = register.locator('[type=submit]');
    assert.equal(await registerSubmit.isEnabled(), true);
    assert.equal(await terms.isChecked(), false);
    assert.equal(await privacy.isChecked(), false);
    let registerRequests = 0;
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().endsWith('/api/auth/register')) registerRequests++;
    });
    // An untouched form can be submitted for validation; no invalid data may reach the API.
    await registerSubmit.click();
    assert.equal(registerRequests, 0);
    assert.equal(await register.locator('input[name="name"]').getAttribute('aria-invalid'), 'true');
    assert.equal(await register.locator('#auth-form-error').isHidden(), true);
    await register.locator('label[for="auth-terms"]').click();
    assert.equal(await terms.isChecked(), true);
    assert.equal(await registerSubmit.isEnabled(), true);
    await privacy.check();
    assert.equal(await registerSubmit.isEnabled(), true);
    await register.locator('input[name="name"]').fill('Kiểm thử');
    await register.locator('input[name="email"]').fill('auth-entry@example.test');
    await password.fill('LettersOnly');
    assert.equal(await register.locator('[data-password-rule][data-met="true"]').count(), 2);
    await password.fill('lowercase1');
    assert.equal(await register.locator('[data-password-rule="letter"]').getAttribute('data-met'), 'false');
    await password.fill('TestPassword123');
    assert.equal(await register.locator('[data-password-rule][data-met="true"]').count(), 3);

    const toggle = register.locator('[aria-controls="auth-password"]');
    await toggle.press('Enter');
    assert.equal(await password.getAttribute('type'), 'text');
    await toggle.press('Space');
    assert.equal(await password.getAttribute('type'), 'password');
    await confirmation.fill('AnotherPassword123');
    await registerSubmit.click();
    assert.equal(await confirmation.getAttribute('aria-invalid'), 'true');
    assert.equal(await confirmation.evaluate(node => node === node.ownerDocument.activeElement), true);
    assert.equal(registerRequests, 0);
    const locale = page.locator('#site-header .nav-actions [data-locale-select]');
    await locale.selectOption('en');
    await page.waitForFunction(() => globalThis.document.documentElement.lang === 'en');
    assert.match(await page.locator('.site-tools .floating-tool--support').getAttribute('aria-label'), /support/i);
    const mismatch = register.locator('#auth-error-confirmPassword');
    assert.match(await mismatch.innerText(), /match/i);
    assert.equal(await register.locator('#auth-form-error').isHidden(), true);
    assert.equal(await register.locator('input[name="email"]').getAttribute('placeholder'), 'Enter your email address');
    assert.equal(await confirmation.getAttribute('placeholder'), 'Re-enter your password');
    assert.equal(await terms.isChecked(), true);
    assert.equal(await privacy.isChecked(), true);
    await privacy.uncheck();
    assert.equal(await registerSubmit.isEnabled(), true);
    assert.equal(await password.inputValue(), 'TestPassword123');
    await confirmation.fill('TestPassword123');
    await mismatch.waitFor({ state: 'hidden' });
    assert.equal(await confirmation.getAttribute('aria-invalid'), null);
    await registerSubmit.click();
    assert.equal(await privacy.getAttribute('aria-invalid'), 'true');
    assert.equal(await privacy.evaluate(node => node === node.ownerDocument.activeElement), true);
    assert.equal(registerRequests, 0);
    await privacy.check();
    // A valid form reaches the API once with both consents and the current policy version.
    let registrationBody;
    await page.route('**/api/auth/register', async route => {
      registrationBody = route.request().postDataJSON();
      await route.fulfill({ status: 409, json: { messageKey: 'errors.auth.emailTaken' } });
    });
    await registerSubmit.click();
    await register.locator('#auth-form-error').waitFor();
    assert.equal(registerRequests, 1);
    assert.deepEqual(registrationBody.consent, { terms: true, privacy: true, version: registrationPolicyVersion });
    assert.equal(await registerSubmit.isEnabled(), true);
    await page.unroute('**/api/auth/register');

    await page.goto(base + '/login');
    const login = page.locator('#email-login-form');
    let release;
    let requests = 0;
    const hold = new Promise(resolve => { release = resolve; });
    await page.route('**/api/auth/login', async route => {
      requests++;
      await hold;
      await route.fulfill({ status: 401, json: { messageKey: 'errors.auth.badCredentials' } });
    });
    await login.locator('input[name="email"]').fill('auth-entry@example.test');
    await login.locator('input[name="password"]').fill('TestPassword123');
    const submit = login.locator('[type=submit]');
    await submit.click();
    assert.equal(await login.getAttribute('aria-busy'), 'true');
    assert.equal(await submit.isDisabled(), true);
    assert.match(await submit.innerText(), /Signing in/);
    await login.evaluate(form => form.requestSubmit());
    release();
    const loginError = login.locator('#auth-form-error');
    await loginError.waitFor();
    assert.equal(requests, 1);
    assert.equal(await submit.isEnabled(), true);
    assert.equal(await login.getAttribute('aria-busy'), 'false');
    assert.equal(await loginError.evaluate(node => node === node.ownerDocument.activeElement), true);
    await login.locator('input[name="password"]').fill('Corrected123');
    await loginError.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    await page.route('**/api/auth/providers', route => route.fulfill({ json: { google: true, zalo: false } }));
    const oauthDestination = 'https://accounts.google.com/o/oauth2/v2/auth?state=browser-fixture';
    const oauthStarts = [];
    let legacyGoogleGets = 0;
    page.on('request', request => {
      if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/auth/google') legacyGoogleGets++;
    });
    await page.route('**/api/auth/google/start', async route => {
      oauthStarts.push({ method: route.request().method(), body: route.request().postDataJSON() });
      await route.fulfill({ json: { url: oauthStarts.length === 1 ? 'https://invalid.example/redirect' : oauthDestination } });
    });
    // Intercept the provider navigation: never contact the real OAuth service in CI.
    await page.route('https://invalid.example/redirect', route => route.abort());
    await page.route(oauthDestination, route => route.fulfill({ status: 200, contentType: 'text/plain', body: 'OAuth fixture' }));
    await page.goto(base + '/register');
    const google = page.locator('[data-auth-provider="google"]');
    const zalo = page.locator('[data-auth-provider="zalo"]');
    // Nút bấm được ngay; thiếu đồng ý thì báo rõ lý do, đánh dấu ô còn thiếu và không gửi gì.
    assert.equal(await google.isEnabled(), true);
    assert.equal(await zalo.isDisabled(), true, 'Zalo chưa cấu hình trong fixture nên vẫn tắt');
    await google.click();
    const notice = register.locator('#auth-form-error');
    await notice.waitFor();
    assert.match(await notice.textContent(), /Google/);
    assert.equal(await terms.getAttribute('aria-invalid'), 'true');
    assert.equal(await privacy.getAttribute('aria-invalid'), 'true');
    assert.equal(await terms.evaluate(node => node === node.ownerDocument.activeElement), true);
    assert.equal(new URL(page.url()).pathname, '/register');
    await terms.check();
    assert.equal(await terms.getAttribute('aria-invalid'), null);
    await google.click();
    assert.equal(await privacy.evaluate(node => node === node.ownerDocument.activeElement), true);
    await privacy.check();
    await notice.waitFor({ state: 'hidden' });
    assert.equal(oauthStarts.length, 0);
    await google.click();
    await register.locator('#auth-form-error').waitFor();
    assert.equal(new URL(page.url()).pathname, '/register');
    assert.equal(await google.isEnabled(), true);
    await Promise.all([page.waitForURL(oauthDestination), google.click()]);
    assert.equal(oauthStarts.length, 2);
    for (const start of oauthStarts) {
      assert.equal(start.method, 'POST');
      assert.deepEqual(start.body, { consent: { terms: true, privacy: true, version: registrationPolicyVersion } });
    }
    assert.equal(legacyGoogleGets, 0);
    // Đăng nhập Google với tài khoản chưa có: chỉ hiện tài khoản đã chọn và hai ô đồng ý, không có form mật khẩu.
    const completes = []; let cleared = 0;
    await page.route('**/api/auth/oauth/pending', route => route.fulfill({ json: { pending: cleared ? null
      : { provider: 'google', name: 'Lan <b>Anh</b>', email: 'lan@example.com', avatar: null } } }));
    await page.route('**/api/auth/oauth/complete', async route => {
      completes.push(route.request().postDataJSON());
      await route.fulfill({ status: 403, json: { messageKey: 'errors.auth.oauthPendingExpired' } });
    });
    await page.route('**/api/auth/oauth/pending/clear', async route => { cleared++; await route.fulfill({ json: { ok: true } }); });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + '/register?oauth=consent');
    const finish = page.locator('#oauth-complete-form');
    await finish.waitFor();
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), 'Finish signing up', 'Bước trước đã chuyển giao diện sang tiếng Anh');
    assert.equal(await finish.locator('.auth-oauth-identity__name').textContent(), 'Lan <b>Anh</b>');
    assert.equal(await finish.locator('.auth-oauth-identity__email').textContent(), 'lan@example.com');
    assert.equal(await page.locator('input[type="password"], #register-form, [data-auth-provider-url]').count(), 0);
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
    const finishError = finish.locator('#auth-form-error');
    assert.equal(await finishError.isHidden(), true, 'Không hiện hộp đỏ khi người dùng chưa làm gì');
    await finish.locator('[type="submit"]').click();
    await finishError.waitFor();
    assert.match(await finishError.textContent(), /Terms of use/);
    assert.equal(await finish.locator('#auth-terms').evaluate(node => node === node.ownerDocument.activeElement), true);
    assert.equal(completes.length, 0);
    await finish.locator('#auth-terms').check();
    await finish.locator('#auth-privacy').check();
    await finishError.waitFor({ state: 'hidden' });
    await finish.locator('[type="submit"]').click();
    await finishError.waitFor();
    assert.match(await finishError.textContent(), /expired/);
    assert.deepEqual(completes, [{ consent: { terms: true, privacy: true, version: registrationPolicyVersion } }]);
    assert.equal(await finish.locator('[type="submit"]').isEnabled(), true);
    await finish.locator('[data-oauth-other]').click();
    await page.locator('#register-form').waitFor();
    assert.equal(cleared, 1);
    assert.equal(new URL(page.url()).search, '');
    // Email Google trùng tài khoản mật khẩu: trang đăng nhập nêu rõ cách vào tài khoản cũ.
    await page.goto(base + '/login?oauth=password&provider=google');
    const passwordNotice = page.locator('#email-login-form #auth-form-error');
    await passwordNotice.waitFor();
    assert.match(await passwordNotice.textContent(), /Google.*password/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS auth entry: responsive seasonal layout, placeholders, consent, OAuth gating, OAuth finish step, password controls, locale, pending and retry.');
}
