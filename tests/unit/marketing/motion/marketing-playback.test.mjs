import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeViews } from '../../../../web/js/pages/home.js';
import { createHref } from '../../../../web/js/ui/create-dialog.js';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const vi = JSON.parse(read('../../../../web/assets/locales/vi.json'));
const en = JSON.parse(read('../../../../web/assets/locales/en.json'));
const html = createHomeViews({ state: {}, buttonLink: (url, label) => `<a href="${url}">${label}</a>` }).home();

test('Hero là phong thư Card Studio, không còn xoay vòng mẫu từ kho mẫu cũ', () => {
  assert.equal((html.match(/data-hero-card/g) || []).length, 1);
  assert.doesNotMatch(html, /data-template-preview|data-hero-image=|data-hero-progress/);
});

test('Nút tạo thiệp ở Hero mở popup chọn loại dùng chung, dẫn tới trang trắng theo loại đã chọn', () => {
  assert.match(html, /data-home-create aria-haspopup="dialog"/);
  // Trang chủ không còn hộp thoại riêng: dùng popup "Bạn muốn trao gửi điều gì?" như mọi nút tạo thiệp.
  assert.doesNotMatch(html, /home-create-dialog|home-create-title/);
  assert.equal(createHref('invitation'), '/design/new?type=invitation');
  assert.equal(createHref('greeting'), '/design/new?type=greeting');
  for (const key of ['home.openMe.create', 'home.openMe.browse', 'home.openMe.choose', 'home.openMe.invitation', 'home.openMe.greeting', 'home.openMe.start']) {
    assert(vi[key]?.trim());
    assert(en[key]?.trim());
    assert.notEqual(vi[key], en[key]);
  }
});
