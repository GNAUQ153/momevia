import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAuthViews } from '../../../../web/js/pages/auth.js';

const read = relative => readFileSync(new URL('../../../../' + relative, import.meta.url), 'utf8');
const buttonLink = (url, label) => '<a href="' + url + '">' + label + '</a>';
const authViews = providers => createAuthViews({ state: { user: null, providers }, buttonLink });
const views = (providers = {}) => authViews({ google: false, zalo: false, ...providers });
const renderAuth = (route, providers) => authViews(providers).authPage(route);

for (const mode of ['login', 'register']) {
  test(`${mode}: nhãn provider ngắn gọn, giữ logo và ngữ cảnh trợ năng`, () => {
    for (const enabled of [false, true]) {
      const views = createAuthViews({
        state: { user: null, providers: { google: enabled, zalo: enabled } },
        buttonLink: () => '',
      });
      const html = views.authPage(mode);
      for (const [id, label] of [['google', 'Google'], ['zalo', 'Zalo']]) {
        const pattern = new RegExp(`<(?<tag>a|button)\\b(?<attrs>[^>]*data-auth-provider="${id}"[^>]*)>(?<body>[\\s\\S]*?)<\\/\\k<tag>>`);
        const match = html.match(pattern);
        assert.ok(match, id);
        assert.match(match.groups.body, new RegExp(`auth-provider-logo--${id}`));
        assert.ok(match.groups.body.trim().endsWith(`<span>${label}</span>`));
        const key = !enabled ? 'notEnabled' : mode === 'register' ? 'registerWith' : 'signInWith';
        assert.ok(match.groups.attrs.includes(`auth.providers.${key}`));
        if (!enabled || mode === 'register') {
          assert.equal(match.groups.tag, 'button');
          if (enabled) assert.doesNotMatch(match.groups.attrs, /\bdisabled\b/);
          else assert.match(match.groups.attrs, /\bdisabled\b/);
          assert.doesNotMatch(match.groups.attrs, /\bhref=/);
        } else {
          assert.equal(match.groups.tag, 'a');
          assert.ok(match.groups.attrs.includes(`href="/api/auth/${id}"`));
        }
        if (enabled && mode === 'register') assert.ok(match.groups.attrs.includes(`data-auth-provider-url="/api/auth/${id}"`));
      }
    }
  });
}

test('Cả hai trang dùng nhãn OAuth tương ứng hành động, không mở quyền khi chưa đồng ý', () => {
  const login = views({ google: true, zalo: true }).authPage('login');
  const register = views({ google: true, zalo: true }).authPage('register');
  for (const [html, action] of [[login, 'signInWith'], [register, 'registerWith']]) {
    for (const id of ['google', 'zalo']) {
      const button = html.match(new RegExp(`<(?:(?:a)|(?:button))[^>]+data-auth-provider="${id}"[^>]*>[\\s\\S]*?</(?:a|button)>`))?.[0];
      assert.ok(button);
      assert.match(button, new RegExp(`auth\\.providers\\.${action}`));
    }
  }
  assert.equal((register.match(/required data-auth-consent/g) || []).length, 2);
  assert.doesNotMatch(login, /data-auth-consent/);
  assert.equal((register.match(/data-auth-provider-url="\/api\/auth\/(?:google|zalo)" aria-describedby="auth-form-error"/g) || []).length, 2);
  assert.match(register, /class="app-button btn btn--dark btn--wide auth-submit" type="submit">/);
  assert.match(login, /href="\/api\/auth\/google"/);
});

test("OAuth Google/Zalo chỉ có URL khi backend sẵn sàng", () => {
  const disabled = views().authPage("login");
  assert.equal((disabled.match(/class="auth-social auth-social--disabled"/g) || []).length, 2);
  assert.match(disabled, /data-auth-provider="google" disabled/);
  assert.match(disabled, /data-auth-provider="zalo" disabled/);
  assert.doesNotMatch(disabled, /href="\/api\/auth\/(google|zalo)"/);
  assert.match(disabled, /auth-provider-note" role="status"/);

  const one = views({ google: true }).authPage("login");
  assert.equal((one.match(/class="auth-social" href="\/api\/auth\/google"/g) || []).length, 1);
  assert.match(one, /data-auth-provider="zalo" disabled/);
  assert.doesNotMatch(one, /href="\/api\/auth\/zalo"/);

  const two = views({ google: true, zalo: true }).authPage("login");
  assert.match(two, /href="\/api\/auth\/google"/);
  assert.match(two, /href="\/api\/auth\/zalo"/);
  assert.equal((two.match(/class="auth-social" href=/g) || []).length, 2);
  assert.doesNotMatch(two, /auth-provider-note" role="status"/);

  const register = views({ google: true, zalo: true }).authPage("register");
  assert.equal((register.match(/data-auth-provider-url="\/api\/auth\/(google|zalo)" aria-describedby="auth-form-error"/g) || []).length, 2);
});

test('Login và Register hiển thị hai lựa chọn Google/Zalo', () => {
  const login = renderAuth('login', { google: false, zalo: false });
  assert.equal((login.match(/data-auth-provider="google"/g) || []).length, 1);
  assert.equal((login.match(/data-auth-provider="zalo"/g) || []).length, 1);
  assert.equal((login.match(/class="auth-social auth-social--disabled"/g) || []).length, 2);
  assert.match(login, /role="status"/);
  assert.match(login, /class="auth-divider auth-divider--social"/);

  const register = renderAuth('register', { google: true, zalo: true });
  assert.match(register, /data-auth-provider="google"/);
  assert.match(register, /data-auth-provider="zalo"/);
  assert.match(register, /class="auth-divider auth-divider--social"/);
});

test('OAuth chưa kích hoạt ở Login không có href hay sự kiện đăng nhập giả', () => {
  const html = renderAuth('login', { google: false, zalo: false });
  assert.doesNotMatch(html, /href="\/api\/auth\/(google|zalo)"/);
  assert.match(html, /type="button" class="auth-social auth-social--disabled"/);
  assert.equal((html.match(/ disabled aria-label=/g) || []).length, 2);
});

test('Google/Zalo đã cấu hình dùng đúng OAuth server endpoint, không qua SPA', () => {
  const html = renderAuth('login', { google: true, zalo: true });
  assert.match(html, /href="\/api\/auth\/google" data-auth-provider="google"/);
  assert.match(html, /href="\/api\/auth\/zalo" data-auth-provider="zalo"/);
  assert.equal((html.match(/class="auth-social" href=/g) || []).length, 2);
  assert.doesNotMatch(html, /auth-provider-note/);
});

test('Chỉ bật một phương thức thì chỉ có một liên kết thật', () => {
  const html = renderAuth('login', { google: false, zalo: true });
  assert.match(html, /href="\/api\/auth\/zalo"/);
  assert.doesNotMatch(html, /href="\/api\/auth\/google"/);
  assert.match(html, /data-auth-provider="google" disabled/);
  assert.match(html, /auth-provider-note/);
});

test('Khi chưa tải được trạng thái provider, Login không điều hướng sai', () => {
  const html = renderAuth('login', undefined);
  assert.equal((html.match(/auth-social--disabled/g) || []).length, 2);
  assert.doesNotMatch(html, /href="\/api\/auth\//);
});

test('Logo Google inline SVG và Zalo dùng asset vector cục bộ, không gọi CDN', () => {
  const source = read('web/js/pages/auth.js');
  assert.doesNotMatch(source, /upload\.wikimedia\.org|gstatic\.com\/firebasejs/);
  assert.match(source, /auth-provider-logo--google/);
  assert.match(source, /auth-provider-logo--zalo/);
  assert.match(source, /src=\"\/assets\/brand\/zalo\.svg\"/);
  assert.doesNotMatch(source, /onclick=/);
});

test('VI/EN đồng nhất khóa, mô tả rõ phương thức chưa cấu hình', () => {
  const vi = JSON.parse(read('web/assets/locales/vi.json'));
  const en = JSON.parse(read('web/assets/locales/en.json'));
  assert.deepEqual(Object.keys(vi), Object.keys(en));
  for (const key of ['auth.providers.title', 'auth.providers.unavailableHint', 'auth.providers.signInWith', 'auth.providers.orSocialLogin']) {
    assert.ok(vi[key]?.trim());
    assert.ok(en[key]?.trim());
    assert.notEqual(vi[key], en[key]);
  }
});

test('Backend provider flags dựa vào App ID/Secret, không trả secret cho frontend', () => {
  const routes = read('src/modules/identity/routes.mjs');
  const area = routes.slice(routes.indexOf("router.on('GET', '/providers'"), routes.indexOf("router.on('GET', '/me'"));
  assert.match(area, /google: Boolean\(config\.googleId && config\.googleSecret\)/);
  assert.match(area, /zalo: Boolean\(config\.zaloId && config\.zaloSecret\)/);
  assert.doesNotMatch(area, /clientSecret:|zaloSecret:/);
});

test('Login và Register đặt Google/Zalo sau nút gửi form', () => {
  const login = renderAuth('login', { google: true, zalo: true });
  assert.ok(login.indexOf('class="auth-form"') < login.indexOf('class="auth-buttons"'));
  assert.ok(login.indexOf('class="auth-buttons"') < login.indexOf('class="auth-switch'));
  assert.match(login, /href="\/api\/auth\/google" data-auth-provider="google"/);
  assert.match(login, /href="\/api\/auth\/zalo" data-auth-provider="zalo"/);
  assert.match(login, /class="auth-divider auth-divider--social"/);

  const register = renderAuth('register', { google: true, zalo: true });
  assert.ok(register.indexOf('class="auth-form"') < register.indexOf('class="auth-buttons"'));
  assert.match(register, /data-auth-provider="google" data-auth-provider-url="\/api\/auth\/google" aria-describedby="auth-form-error"/);
  assert.match(register, /data-auth-provider="zalo" data-auth-provider-url="\/api\/auth\/zalo" aria-describedby="auth-form-error"/);
  assert.doesNotMatch(register, /data-auth-provider-url="[^"]+" disabled/);
});

test('OAuth chưa cấu hình có trạng thái vô hiệu hóa trên cả hai trang', () => {
  const page = renderAuth('login', { google: false, zalo: false });
  assert.equal((page.match(/auth-social--disabled/g) || []).length, 2);
  assert.doesNotMatch(page, /href="\/api\/auth\//);
  assert.match(page, /auth-provider-note/);
  assert.match(page, /role="status"/);
  assert.match(page, /auth.providers.orSocialLogin|Hoặc tiếp tục với|Or continue with/);
  const register = renderAuth('register', { google: false, zalo: false });
  assert.match(register, /auth-provider-note/);
  assert.equal((register.match(/auth-social--disabled/g) || []).length, 2);
  assert.doesNotMatch(register, /data-auth-provider-url/);
});

test('Logo Zalo là asset thật trên site, không phải chữ Z đơn giản', () => {
  const svg = read('web/assets/brand/zalo.svg');
  assert.match(svg, /viewBox="0 0 50 50"/);
  assert.match(svg, /#0068FF/);
  assert.match(svg, /<path /);
  assert.equal((svg.match(/<path /g) || []).length, 5);
  assert.doesNotMatch(svg, /<script|onload=|foreignObject|(?:href|src)=\"https?:/i);
});

test('Login dùng logo Zalo nội bộ cho cả hai trạng thái OAuth', () => {
  for (const enabled of [true, false]) {
    const login = renderAuth('login', { zalo: enabled, google: true });
    assert.match(login, /src="\/assets\/brand\/zalo\.svg"/);
    assert.match(login, /data-auth-provider="zalo"/);
    if (enabled) assert.match(login, /href="\/api\/auth\/zalo"/);
    else assert.doesNotMatch(login, /href="\/api\/auth\/zalo"/);
  }
});

test('Register dùng logo Zalo nội bộ và chờ xác nhận trước khi cho phép chuyển trang', () => {
  const register = renderAuth('register', { google: true, zalo: true });
  assert.match(register, /data-auth-provider="zalo" data-auth-provider-url="\/api\/auth\/zalo" aria-describedby="auth-form-error"/);
  assert.match(register, /src="\/assets\/brand\/zalo\.svg"/);
});

test('Kích thước logo tối thiểu vừa ô xã hội, không đè lên nội dung', () => {
  const css = read('web/css/auth-pages.css');
  assert.match(css, /\.auth-provider-logo img\s*\{[^}]*object-fit: contain;/s);
  assert.match(css, /\.auth-provider-logo--zalo\s*\{[^}]*width: 28px;[^}]*height: 28px;/s);
});
