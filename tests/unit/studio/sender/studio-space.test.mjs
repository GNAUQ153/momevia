import test from 'node:test';
import assert from 'node:assert/strict';
import { pageStudioItems, sqlStudioPage, studioQuery, studioSearchSql } from '../../../../src/shared/studio-page.mjs';
import { GiftService } from '../../../../src/modules/gifts/gifts.service.mjs';
import { studioSpaceFilters } from '../../../../web/js/features/studio/studio-space.js';
import { translateUi, vi } from '../../../../web/js/shared/locale.js';
import en from '../../../../web/assets/locales/en.json' with { type: 'json' };

test('Trạng thái chờ và lỗi của từng mục Studio có bản dịch tiếng Việt và tiếng Anh', () => {
  for (const [locale, dictionary] of Object.entries({ vi, en })) {
    for (const { id, endpoint } of studioSpaceFilters) {
      if (!endpoint) continue;
      const key = 'studio.sections.' + id;
      assert.ok(dictionary[key], locale + ': ' + key);
      for (const status of ['studio.loading', 'studio.loadFailed']) {
        const copy = translateUi(dictionary, locale, status, { section: { format: 'message', key } });
        assert.ok(copy.includes(dictionary[key]), copy);
        assert.doesNotMatch(copy, /studio\.sections\./);
      }
    }
  }
});

test('Studio matches a single roster display name per gift, without exposing opening keys', async () => {
  const service = new GiftService({ giftsRepo: {}, config: { giftRenewalDays: 30 } });
  service.senderGifts = async () => [{
    id: 'demo', title: 'Mùa hè', createdAt: '2026-12-14', recipientName: '',
    recipients: [{ name: 'Bé Hà', openingNameHash: 'private' }, { name: 'Bé Hà' }, { name: 'Nam' }],
  }];
  const find = async q => (await service.studioPage({ sub: 'sender' },
    studioQuery(new URL('http://localhost/?q=' + encodeURIComponent(q))))).pagination.total;
  for (const q of ['Bé Hà', 'be ha', 'mua he be ha']) assert.equal(await find(q), 1);
  for (const q of ['private', 'Hà Nam']) assert.equal(await find(q), 0);
});

test('Mẫu đã sử dụng đếm bộ thiết kế khác nhau trên mọi trang, bỏ qua thiệp trắng', async () => {
  const service = new GiftService({ giftsRepo: {}, config: { giftRenewalDays: 30 } });
  const keys = [null, 'cherry-post', ...Array(10).fill('cherry-post'), 'catalog-set:spring:1', 'catalog-set:spring:2'];
  service.senderGifts = async () => keys.map((templateId, i) => ({
    id: String(i), createdAt: '2026-01-01', templateId: null, documentSnapshot: { cardStudio: { templateId } },
  }));
  const result = await service.studioPage({ sub: 'sender' }, { terms: [], page: 1 });
  assert.equal(result.items.length, 10);
  assert.deepEqual(result.stats, { gifts: keys.length, replies: 0, templates: 2 });
});

test('Studio chặn số trang sai, luôn trả tối đa 10 mục và quay về trang cuối hợp lệ', () => {
  const url = query => new URL('https://example.test/api/studio/drafts?' + query);
  for (const value of ['0', '-1', '1.5', '9007199254740999', '']) {
    assert.throws(() => studioQuery(url('page=' + value)), { status: 400 });
  }
  assert.throws(() => studioQuery(url('q=' + 'a'.repeat(101))), { status: 400 });
  const items = Array.from({ length: 20 }, (_, i) => i);
  const result = pageStudioItems(items, studioQuery(url('page=50')), item => item);
  assert.deepEqual(result.pagination, { page: 2, pageSize: 10, total: 20, totalPages: 2 });
  assert.deepEqual(result.items, items.slice(10));
  assert.deepEqual(pageStudioItems([], studioQuery(url('page=5')), item => item).pagination,
    { page: 1, pageSize: 10, total: 0, totalPages: 1 });
});

test('Tìm kiếm tiếng Việt trên toàn bộ danh sách trước khi chia trang', () => {
  const firstPage = Array(10).fill('Lời chúc Giáng sinh');
  const later = 'Thiệp Đám cưới tặng Bảo Trâm';
  const url = new URL('https://example.test/api/studio/gifts?page=2&q=dam+cuoi+bao++tram');
  const { items, pagination } = pageStudioItems([...firstPage, later], studioQuery(url), item => item);
  assert.deepEqual(items, [later]);
  assert.equal(pagination.page, 1);
  assert.equal(pagination.total, 1);
});

test('SQL bind từ khóa theo chữ thường, tổng số và trang cùng transaction', async () => {
  const search = studioSearchSql(['a%_!'], 'title');
  assert.match(search.clause, /LIKE \? ESCAPE '!'/);
  assert(!search.clause.includes('a%_'));
  assert.deepEqual(search.values, ['%a!%!_!!%']);
  const calls = [];
  const client = {
    withTransaction: fn => fn({
      async execute(sql, params) {
        calls.push({ sql, params });
        return calls.length === 1 ? [[{ total: '12' }]] : [[{ id: 11 }, { id: 12 }]];
      },
    }),
  };
  const result = await sqlStudioPage(client, {
    page: 5, select: 'id', scope: 'FROM drafts WHERE owner_id=?' + search.clause,
    values: ['owner-a', ...search.values], order: 'id DESC',
  });
  assert.equal(result.pagination.page, 2);
  assert.deepEqual(result.items, [{ id: 11 }, { id: 12 }]);
  assert.deepEqual(calls[0].params, ['owner-a', ...search.values]);
  assert.deepEqual(calls[1].params, ['owner-a', ...search.values, 10, 10]);
  assert.match(calls[1].sql, /ORDER BY id DESC LIMIT \? OFFSET \?/);
});
