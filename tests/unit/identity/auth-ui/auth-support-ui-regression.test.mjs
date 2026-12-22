import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createAuthViews } from "../../../../web/js/pages/auth.js";
import { createLayout } from "../../../../web/js/ui/layout.js";
import { JSDOM } from "jsdom";

const project = new URL("../../../../", import.meta.url);
const file = name => readFileSync(new URL(name, project), "utf8");
const makeViews = (user = null) => createAuthViews({
  state: { user, providers: { google: false, zalo: false } },
  buttonLink: (href, label) => `<a href="${href}">${label}</a>`,
});

test("Login có một CTA Đăng ký ngay, dẫn đúng /register và giữ social login riêng phía dưới", () => {
  const html = makeViews().authPage("login");
  assert.match(html, /auth-switch auth-switch--signup/);
  assert.match(html, /href="\/register" data-link/);
  assert.match(html, /Bạn chưa có tài khoản\?/);
  assert.match(html, /Đăng ký ngay/);
  assert.equal((html.match(/href="\/register"/g) || []).length, 1);
  assert.ok(html.indexOf("auth-switch--signup") > html.indexOf("email-login-form"));
  assert.match(html, /class="auth-divider auth-divider--social"/);
  assert.equal((html.match(/class="auth-social auth-social--disabled"/g) || []).length, 2);
  assert.match(html, /href="\/recover" data-link/);
});

test("Register có hai lựa chọn OAuth, liên kết đăng nhập và ô đồng ý bắt buộc", () => {
  const html = makeViews().authPage("register");
  assert.match(html, /id="register-form"/);
  assert.match(html, /name="confirmPassword"/);
  assert.match(html, /href="\/login" data-link/);
  assert.match(html, /minlength="8"/);
  assert.doesNotMatch(html, /auth-switch--signup/);
  assert.doesNotMatch(html, /href="\/register"/);
  assert.match(html, /data-auth-provider="google" disabled/);
  assert.match(html, /data-auth-provider="zalo" disabled/);
  assert.equal((html.match(/type="checkbox" required data-auth-consent/g) || []).length, 2);
});

test("Khôi phục và xác minh báo rõ khi kênh email tắt", () => {
  for (const html of [makeViews().recoveryPage(), makeViews({provider: "email", emailVerified: false}).recoveryPage({verify: true})]) {
    assert.match(html, /Email khôi phục đang tạm tắt/);
    assert.match(html, /hidden data-recovery-send/);
    assert.match(html, /id="recovery-confirm-form"/);
    assert.match(html, /autocomplete="one-time-code"/);
    assert.match(html, /data-action="support"/);
  }
  const verified = makeViews({provider: "email", emailVerified: true}).recoveryPage({verify: true});
  assert.match(verified, /đã được xác minh/);
  assert.doesNotMatch(verified, /đang tạm tắt/);
});

test("Login và Register dùng nút hỗ trợ có biểu tượng của site shell", () => {
  for (const mode of ["login", "register"]) {
    assert.doesNotMatch(makeViews().authPage(mode), /data-action="support"/);
  }
  const shell = file("web/index.html");
  assert.match(shell, /class="floating-tool floating-tool--support" data-action="support"[^>]*>\s*<svg/);
});

test("CSS không còn ẩn liên kết .auth-switch và có vùng bấm/focus rõ", () => {
  const css = file("web/css/auth-pages.css");
  assert.doesNotMatch(css, /\.auth-switch a\s*,\s*\.is-auth \.site-tools\s*\{\s*display:\s*none/);
  assert.match(css, /\.auth-page \.auth-switch\s*\{[^}]*border: 1px solid/);
  assert.match(css, /\.auth-switch a\s*\{/);
  assert.match(css, /\.auth-recovery-link a\s*\{/);
  assert.match(css, /\.auth-panel \.auth-social:focus-visible/);
});

test("Header có một bộ chọn ngôn ngữ dùng chung, kể cả khi mở Support", () => {
  const main = file("web/js/app/main.js");
  const previous = globalThis.location;
  try {
    for (const path of ['/login', '/register']) {
      globalThis.location = new URL(path, 'https://momevia.example');
      const header = {};
      createLayout({ state: { user: null }, header, footer: {} }).refreshNav();
      const dom = JSDOM.fragment(header.innerHTML);
      const controls = dom.querySelectorAll('[data-locale-select]');
      assert.equal(controls.length, 1);
      assert(controls[0].closest('.nav-actions'));
    }
  } finally { globalThis.location = previous; }
  assert.doesNotMatch(main, /localeControl\(|showLocaleControl/);
  const form = main.slice(main.indexOf("function openSupport(report,"), main.indexOf("function setAccountMenu("));
  assert.match(form, /<form id="support-form"/);
  const success = main.slice(main.indexOf('form.id === "support-form"'), main.indexOf('form.id === "reply-form"'));
  assert.match(success, /support-success/);
});

test("Ngôn ngữ VI/EN lấy từ dictionary chung và đồng nhất khóa", () => {
  const vi = JSON.parse(file("web/assets/locales/vi.json"));
  const en = JSON.parse(file("web/assets/locales/en.json"));
  assert.deepEqual(Object.keys(vi), Object.keys(en));
  for (const key of ["auth.register.switch", "auth.login.noAccount", "support.title", "support.success.title"]) {
    assert.ok(vi[key]?.trim());
    assert.ok(en[key]?.trim());
    assert.notEqual(vi[key], en[key]);
  }
});
