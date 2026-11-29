import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomeViews } from '../../web/js/pages/home.js';
import { filterTemplates } from '../../web/js/features/catalog/filter.js';

const samples = ['Giáng sinh', 'Sinh nhật', 'Đám cưới'].map((category, index) => ({
  id: 'card-' + index, category, title: 'Mẫu ' + index, featured: true,
  price: 0, style: 'Tươi vui', personalization: { photoFrames: 0 },
}));

function view(templates = samples) {
  return createHomeViews({
    state: { templates },
    templateCard: item => `<article class="template-card">${item.id}</article>`,
    buttonLink: (url, label) => `<a href="${url}">${label}</a>`,
  });
}

test('Trang chủ dùng hai nút có nhãn trợ năng và vẫn giữ toàn bộ mẫu thật', () => {
  const html = view().featuredGifts('ready');
  assert.doesNotMatch(html, /mkt-occasion|occasion=/);
  assert.match(html, /<button[^>]*data-featured-previous[^>]*home\.featured\.previous/);
  assert.match(html, /<button[^>]*data-featured-next[^>]*home\.featured\.next/);
  assert.equal((html.match(/<article /g) || []).length, samples.length);
});

test('Danh mục trống hoặc đang tải không hiển thị nút chuyển mẫu', () => {
  for (const status of ['loading', 'error', 'ready']) {
    assert.doesNotMatch(view([]).featuredGifts(status), /data-featured-(previous|next)/);
  }
});

test('Kho mẫu vẫn lọc được theo dịp', () => {
  assert.deepEqual(filterTemplates(samples, { category: 'Sinh nhật' }).map(item => item.id), ['card-1']);
});
