import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSeason, seasonCampaign, tetHomeActive } from '../../../../web/js/features/marketing/season-theme.js';

test('chiến dịch chuyển mùa theo ngày Việt Nam và không thay đổi quyền của thiệp', () => {
  for (const [date, expected] of [
    ['2026-11-09T16:59:59Z', 'everyday'],
    ['2026-11-09T17:00:00Z', 'christmas'],
    ['2026-12-26T16:59:59Z', 'christmas'],
    ['2026-12-26T17:00:00Z', 'newYear'],
    ['2027-01-07T17:00:00Z', 'everyday'],
    ['2027-01-14T17:00:00Z', 'tet'],
    // Nền Tết đến hết 21/2/2027, ngày 22/2 quay về màu thường.
    ['2027-02-21T16:59:59Z', 'tet'],
    ['2027-02-21T17:00:00Z', 'everyday'],
  ]) assert.equal(seasonCampaign(new Date(date)), expected, date);
});

test('lịch Tết theo năm và Valentine có ưu tiên trong ngày giao mùa', () => {
  assert.equal(seasonCampaign(new Date('2027-02-14T02:00:00Z')), 'valentine');
  assert.equal(seasonCampaign(new Date('2027-02-16T02:00:00Z')), 'tet');
  // Tết 2028 rơi vào 26/1; cửa sổ truyền thông bắt đầu 8/1 sau mùa Năm mới.
  assert.equal(seasonCampaign(new Date('2028-01-07T02:00:00Z')), 'newYear');
  assert.equal(seasonCampaign(new Date('2028-01-16T02:00:00Z')), 'tet');
  assert.equal(seasonCampaign(new Date('2028-02-11T02:00:00Z')), 'everyday');
});

test('ngày phụ nữ, Trung thu (âm lịch) và 20/11 có mùa riêng, ưu tiên hơn mùa Giáng sinh', () => {
  for (const [date, expected] of [
    ['2027-03-02T17:00:00Z', 'womensDay'],
    ['2027-03-08T16:59:59Z', 'womensDay'],
    ['2027-03-08T17:00:00Z', 'everyday'],
    ['2026-10-17T02:00:00Z', 'womensDay'],
    ['2026-09-13T02:00:00Z', 'midAutumn'],
    ['2026-09-27T02:00:00Z', 'everyday'],
    ['2027-09-15T02:00:00Z', 'midAutumn'],
    ['2026-11-13T02:00:00Z', 'christmas'],
    ['2026-11-14T02:00:00Z', 'teachersDay'],
    ['2026-11-20T16:59:59Z', 'teachersDay'],
    ['2026-11-20T17:00:00Z', 'christmas'],
  ]) assert.equal(seasonCampaign(new Date(date)), expected, date);
});

test('xem trước mùa chỉ có hiệu lực trên máy phát triển', () => {
  const date = new Date('2026-12-02T02:00:00Z');
  const view = hostname => ({ location: { hostname, search: '?seasonPreview=tet' } });
  assert.equal(activeSeason(date, view('localhost')), 'tet');
  assert.equal(activeSeason(date, view('momevia.io.vn')), 'christmas');
  assert.equal(activeSeason(date, { location: { hostname: 'localhost', search: '?seasonPreview=nope' } }), 'christmas');
});

test('màu Tết của header và thanh thông báo chỉ bật trong khung Tết rồi tự tắt', () => {
  for (const [date, expected] of [
    ['2026-11-30T16:59:59Z', false],
    ['2026-11-30T17:00:00Z', true],
    ['2026-12-30T02:00:00Z', true],
    ['2027-02-21T16:59:59Z', true],
    ['2027-02-21T17:00:00Z', false],
  ]) assert.equal(tetHomeActive(new Date(date), {}), expected, date);
  const view = (hostname, season) => ({ location: { hostname, search: '?seasonPreview=' + season } });
  assert.equal(tetHomeActive(new Date('2027-03-10T02:00:00Z'), view('localhost', 'tet')), true);
  assert.equal(tetHomeActive(new Date('2026-12-30T02:00:00Z'), view('localhost', 'everyday')), false);
  assert.equal(tetHomeActive(new Date('2026-12-30T02:00:00Z'), view('momevia.io.vn', 'everyday')), true);
});
