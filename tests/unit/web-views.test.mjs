import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomeViews } from '../../web/js/pages/home.js';
import { createGiftViews } from '../../web/js/pages/gifts.js';
import { createAdminViews } from '../../web/js/pages/admin.js';
import { createAuthViews } from '../../web/js/pages/auth.js';
import { createSystemViews } from '../../web/js/pages/system.js';
import { explorePage } from '../../web/js/pages/design-sets.js';
import { CARD_TEMPLATES } from '../../web/js/shared/card-studio/index.js';

// Kho mẫu, Yêu thích và Creator đã gỡ: trang còn lại là các bộ thiết kế của Card Studio.
function views(user = null) {
  const state = { user, providers: { google: false, zalo: false } };
  const context = { state, location: new URL('https://example.test'), buttonLink: (href, label) => `<a href="${href}">${label}</a>`, requireLogin: () => false };
  return { context, ...createHomeViews(context), ...createGiftViews(context),
    ...createAdminViews(context), ...createAuthViews(context), ...createSystemViews(context) };
}

test('Các trang tách module giữ nội dung, escape HTML và các form/action hiện hữu', () => {
  const v = views({ id: 'u', name: 'QA', role: 'sender' });
  assert.match(v.home(), /data-hero-card/);
  assert.match(v.aboutPage(), /Momevia/);
  assert.match(views().authPage('register'), /confirmPassword/);
  assert.match(views().authPage('login'), /email-login-form/);
  assert.match(v.authPage('login'), /Bạn đã đăng nhập/);
  assert.match(v.adminPage([]), /Yêu cầu hỗ trợ/);
  assert.match(v.dashboard([], []), /QA/);
  assert.match(v.successPage({ slug: 'safe-slug', url: 'https://example.test/g/safe-slug' }), /safe-slug/);
  assert.match(v.errorPage('Error <unsafe>'), /&lt;unsafe&gt;/);
  assert.match(v.loadingPage(), /loading/);
});

test('Trang Khám phá chỉ liệt kê bộ thiết kế Card Studio, mỗi bộ mở Studio với đúng bộ đó', () => {
  const html = explorePage();
  for (const template of CARD_TEMPLATES) {
    assert.match(html, new RegExp(`href="/design/new\\?selectedSet=${template.id}" data-link`));
  }
  assert.doesNotMatch(html, /catalog-grid|toggle-favorite|\/template\//);
});

test('Trang quản trị không còn hàng đợi duyệt mẫu hay thư viện mẫu', () => {
  const { adminPage } = views({ id: 'admin', name: 'QA', role: 'admin' });
  const html = adminPage([], { id: 'admin', name: 'QA', role: 'admin' });
  assert.doesNotMatch(html, /admin-moderation|\/admin\/library|\/admin\/music-library/);
  assert.match(html, /admin-support/);
});
