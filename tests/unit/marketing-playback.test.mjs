import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeViews } from '../../web/js/pages/home.js';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const vi = JSON.parse(read('../../web/assets/locales/vi.json'));
const en = JSON.parse(read('../../web/assets/locales/en.json'));
const html = createHomeViews({ state: {}, buttonLink: (url, label) => `<a href="${url}">${label}</a>` }).home();

test('Hero là phong thư Card Studio, không còn xoay vòng mẫu từ kho mẫu cũ', () => {
  assert.equal((html.match(/data-hero-card/g) || []).length, 1);
  assert.doesNotMatch(html, /data-template-preview|data-hero-image=|data-hero-progress/);
});

test('Hộp chọn loại thiệp mở Card Studio với trang trắng theo loại đã chọn', () => {
  assert.match(html, /data-home-create aria-haspopup="dialog"/);
  assert.match(html, /aria-labelledby="home-create-title"/);
  for (const path of ['/design/new?type=invitation', '/design/new?type=greeting']) assert(html.includes(`href="${path}"`), path);
  assert.match(html, /href="\/design\/new\?type=greeting" data-link class="home-create-dialog__blank"/);
  for (const key of ['home.openMe.create', 'home.openMe.browse', 'home.openMe.choose', 'home.openMe.invitation', 'home.openMe.greeting']) {
    assert(vi[key]?.trim());
    assert(en[key]?.trim());
    assert.notEqual(vi[key], en[key]);
  }
});
