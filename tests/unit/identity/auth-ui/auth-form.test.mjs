import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAuthViews } from '../../../../web/js/pages/auth.js';
import { registrationErrors } from '../../../../web/js/features/auth/registration.js';

const read = relative => readFileSync(new URL('../../../../' + relative, import.meta.url), 'utf8');
const buttonLink = (url, label) => '<a href="' + url + '">' + label + '</a>';
const authViews = providers => createAuthViews({ state: { user: null, providers }, buttonLink });
const views = (providers = {}) => authViews({ google: false, zalo: false, ...providers });
const renderAuth = (route, providers) => authViews(providers).authPage(route);
const valid = { name: 'Demo User', email: 'demo@example.test', password: 'Demo1234', confirmPassword: 'Demo1234', terms: true, privacy: true };

test('Register có thể gửi kiểm tra ngay cả khi chưa điền; hai checkbox vẫn bắt buộc', () => {
  const views = createAuthViews({ state: { user: null, providers: { google: true, zalo: true } }, buttonLink: () => '' });
  const login = views.authPage('login'), register = views.authPage('register');
  // Ảnh dự phòng phong thư/hộp quà đã gỡ: aside chỉ dùng phong thư thật của Studio.
  for (const page of [login, register]) assert.doesNotMatch(page, /auth-showcase__fallback|\/assets\/brand\/auth-/);
  assert.match(register, /id="register-form" class="auth-form" novalidate/);
  assert.match(register, /auth-submit" type="submit">/);
  assert.equal((register.match(/required data-auth-consent/g) || []).length, 2);
  assert.match(register, /data-auth-provider-url="\/api\/auth\/google" aria-describedby="auth-form-error"/);
  assert.doesNotMatch(login, /novalidate/);
});

test('Kiểm tra toàn bộ dữ liệu trống và chỉ cho qua dữ liệu hợp lệ', () => {
  assert.deepEqual(Object.keys(registrationErrors()), ['name', 'email', 'password', 'confirmPassword', 'terms', 'privacy']);
  assert.deepEqual(registrationErrors(valid), {});
  for (const [field, value] of [['name', '  '], ['name', 'x'.repeat(51)], ['email', 'bad'], ['password', '12345678'], ['password', 'abcabcabc'], ['password', 'abc12345'], ['password', 'A1'.repeat(65)], ['confirmPassword', 'wrong'], ['terms', false], ['privacy', false]]) {
    assert.ok(registrationErrors({ ...valid, [field]: value })[field], field);
  }
});

test('Nội dung dịch riêng cho hai form', () => {
  for (const mode of ['login','register']) {
    for (const locale of ['vi','en']) {
      const dictionary = JSON.parse(read(`web/assets/locales/${locale}.json`));
      for (const key of ['lineOne','lineTwo','description']) assert.ok(dictionary[`auth.showcase.${mode}.${key}`]);
    }
  }
});

test("Login và Register dùng card xác thực, tiêu đề riêng và điều hướng chung", () => {
  for (const route of ["login", "register"]) {
    const html = views().authPage(route);
    assert.match(html, new RegExp(`class="auth-page auth-page--${route}" aria-labelledby="auth-page-title"`));
    assert.match(html, /class="container auth-layout"/);
    assert.ok(html.includes('class="auth-showcase"'));
    assert.doesNotMatch(html, /class="auth-panel__brand"/);
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert.match(html, /<h1 id="auth-page-title">/);
    assert.ok(html.includes('href="/" data-link class="auth-back"'));
  }
});

test("Login đặt CTA Đăng ký ngay cạnh form; Register có liên kết quay về Đăng nhập", () => {
  const login = views().authPage("login");
  const register = views().authPage("register");
  assert.match(login, /href="\/register" data-link/);
  assert.match(login, /auth-switch auth-switch--signup/);
  assert.ok(login.indexOf("auth-switch--signup") > login.indexOf('id="email-login-form"'));
  assert.match(register, /href="\/login" data-link/);
  assert.match(register, /name="name" autocomplete="name"/);
  assert.match(register, /name="confirmPassword" type="password" autocomplete="new-password"/);
  assert.match(register, /minlength="8"/);
  assert.match(login, /name="email" type="email" autocomplete="username" inputmode="email"/);
  assert.match(login, /autocomplete="current-password"/);
  assert.match(register, /autocomplete="new-password"/);
});

test("Form đủ label, toggle password và báo lỗi truy cập được", () => {
  for (const route of ["login", "register"]) {
    const html = views().authPage(route);
    assert.match(html, /class="auth-field__label"/);
    assert.match(html, /class="auth-inline-error" hidden id="auth-form-error" tabindex="-1"/);
    assert.match(html, /role="status" data-auth-progress/);
    assert.match(html, /data-action="toggle-password"/);
    assert.match(html, /aria-pressed="false"/);
    assert.match(html, /class="app-button btn btn--dark btn--wide auth-submit" type="submit"/);
    assert.match(html, /href="\/policies\/privacy"/);
  }
});

test("Không thêm khóa dịch khác nhau giữa VI và EN, không hardcode bản dịch trong form", () => {
  const vi = JSON.parse(read("web/assets/locales/vi.json"));
  const en = JSON.parse(read("web/assets/locales/en.json"));
  assert.deepEqual(Object.keys(vi), Object.keys(en));
  for (const name of ["auth.login.title", "auth.register.title", "auth.register.switch", "auth.login.lead", "auth.register.lead"]) {
    assert.ok(vi[name] && en[name]);
    assert.notEqual(vi[name], en[name]);
  }
  const script = read("web/js/pages/auth.js");
  assert.doesNotMatch(script, /Bạn chưa có tài khoản|Đăng ký ngay|Đăng nhập ngay/);
});

test('Luồng Login/Register giữ form, quên mật khẩu, tối thiểu 8 ký tự và chuyển route', () => {
  const login = renderAuth('login', { google: true, zalo: true });
  const register = renderAuth('register', { google: true, zalo: true });
  assert.match(login, /id="email-login-form"/);
  assert.match(register, /id="register-form"/);
  assert.match(login, /name="password" type="password" autocomplete="current-password"/);
  assert.match(register, /name="confirmPassword" type="password" autocomplete="new-password"/);
  assert.match(register, /minlength="8"/);
  assert.match(login, /href="\/recover" data-link/);
  assert.match(login, /href="\/register" data-link/);
  assert.match(register, /href="\/login" data-link/);
  assert.equal((login.match(/<h1\b/g) || []).length, 1);
  assert.equal((register.match(/<h1\b/g) || []).length, 1);
  assert.ok(login.indexOf('class="auth-buttons"') > login.indexOf('id="email-login-form"'));
});

test('Login và Register dùng chung khung minh họa và form', () => {
  for (const mode of ['login', 'register']) {
    const page = renderAuth(mode, { google: false, zalo: false });
    assert.match(page, new RegExp(`auth-page auth-page--${mode}`));
    assert.match(page, /class="container auth-layout"/);
    assert.match(page, /class="auth-panel"/);
    assert.ok(page.includes('class="auth-showcase__story"'));
    assert.ok(page.includes('href="/explore" data-link'));
    assert.equal((page.match(/<h1\b/g) || []).length, 1);
  }
});

test('Login giữ email, password, recovery và CTA đăng ký', () => {
  const page = renderAuth('login', { google: false, zalo: false });
  for (const part of ['id="email-login-form"', 'autocomplete="username"', 'autocomplete="current-password"', 'href="/recover"', 'href="/register"', 'data-action="toggle-password"']) assert.ok(page.includes(part), part);
});

test('Register giữ tên, email, mật khẩu tối thiểu 8 ký tự, xác nhận và link login', () => {
  const page = renderAuth('register', { google: false, zalo: false });
  for (const part of ['id="register-form"', 'autocomplete="name"', 'autocomplete="email"', 'name="confirmPassword"', 'href="/login"', 'minlength="8"']) assert.ok(page.includes(part), part);
});

test('Đăng nhập và đăng ký dùng chung header và bộ chọn ngôn ngữ của trang chủ', () => {
  const script = read('web/js/app/main.js');
  const css = read('web/css/auth-pages.css');
  assert.match(script, /classList\.toggle\("is-auth-entry",\s*\/\^\\\/\(login\|register\)/);
  assert.doesNotMatch(css, /body\.is-auth-entry\s+(?:[.#]site-header|#announcement)/);
  assert.match(css, /body\.is-auth-entry #site-footer/);
  assert.doesNotMatch(read('web/js/pages/auth.js'), /localeControl\(/);
});

test('Giữ bảng dịch VI/EN tương ứng cho heading, CTA và lựa chọn OAuth', () => {
  const vi = JSON.parse(read('web/assets/locales/vi.json'));
  const en = JSON.parse(read('web/assets/locales/en.json'));
  assert.deepEqual(Object.keys(vi), Object.keys(en));
  for (const key of ['shell.nav.explore', 'auth.providers.orSocialLogin', 'auth.login.title', 'auth.register.title']) {
    assert.ok(vi[key] && en[key], key);
    assert.notEqual(vi[key], en[key]);
  }
});
