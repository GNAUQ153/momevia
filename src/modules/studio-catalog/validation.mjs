import { localizedError } from '../../shared/http.mjs';

export const CATALOG_KINDS = Object.freeze(['set', 'sticker', 'topic', 'resource']);
export const CATALOG_PLACEMENTS = Object.freeze(['card', 'envelope', 'insert', 'decor']);
export const CATALOG_RESOURCE_TYPES = Object.freeze(['background', 'pattern', 'frame', 'font', 'music', 'sfx', 'effect']);
export const CATALOG_STATUSES = Object.freeze(['draft', 'published', 'hidden']);
// Bộ sưu tập theo mùa trên trang chủ mà admin đưa một Bộ thiết kế vào; chỉ Bộ thiết kế mới có.
export const CATALOG_SET_COLLECTIONS = Object.freeze(['tet']);
const maxPriceVnd = 999_999_999;
const pricingStates = new Set(['unset', 'free', 'priced']);
export const catalogKindHasPrice = kind => CATALOG_KINDS.includes(kind);
const idPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const allowedKeys = keys => value => value && Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).every(key => keys.includes(key));
const text = (value, max, min = 0) => typeof value === 'string' && value.trim().length >= min &&
  value.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);

// Lỗi chặn xuất bản có câu báo riêng để Admin biết phải sửa gì, không chỉ "Kiểm tra dữ liệu".
const codeMessages = Object.freeze({
  STUDIO_CATALOG_TOPIC_UNAVAILABLE: 'errors.catalog.topicUnavailable',
  STUDIO_CATALOG_STICKER_UNAVAILABLE: 'errors.catalog.stickerUnavailable',
  STUDIO_CATALOG_RESOURCE_UNAVAILABLE: 'errors.catalog.resourceUnavailable',
  STUDIO_CATALOG_RENDERER_REQUIRED: 'errors.catalog.rendererRequired',
  STUDIO_CATALOG_RIGHTS_REQUIRED: 'errors.catalog.rightsRequired',
  STUDIO_CATALOG_IMPORT_UNSUPPORTED: 'errors.catalog.importUnsupported',
  STUDIO_CATALOG_IMPORT_MEDIA_MISSING: 'errors.catalog.importMediaMissing',
});

/** @param {Record<string, string>} [params] Tham số cho câu báo riêng, ví dụ { items: 'leopard, wild' }. */
export function catalogError(status, code, params) {
  const specific = codeMessages[code];
  const key = specific ?? (({ 400: 'errors.invalidText', 404: 'errors.notFound', 409: 'adminLibrary.conflict',
    422: 'errors.validation', 503: 'errors.unavailable' })[status] || 'errors.server');
  return Object.assign(localizedError(status, key, specific ? { items: '', ...params } : undefined), { code });
}

const assertValid = (ok, code = 'STUDIO_CATALOG_INVALID_CONTENT') => {
  if (!ok) throw catalogError(422, code);
};

export function catalogKey(kind, id) {
  if (!CATALOG_KINDS.includes(kind) || typeof id !== 'string' || !idPattern.test(id))
    throw catalogError(404, 'STUDIO_CATALOG_NOT_FOUND');
  return kind + ':' + id;
}

function bilingual(value, max, min) {
  assertValid(allowedKeys(['vi', 'en'])(value) && text(value.vi, max, min) && text(value.en, max, min));
  return { vi: value.vi.trim(), en: value.en.trim() };
}

function uniqueList(value, max, valid) {
  assertValid(Array.isArray(value) && value.length <= max && value.every(valid) && new Set(value).size === value.length);
  return [...value];
}

const matchesIdPattern = value => typeof value === 'string' && idPattern.test(value);
const validRevision = value => Number.isSafeInteger(value) && value >= 0 && value < 0xFFFFFFFF;

export function requireCatalogRevision(value) {
  assertValid(validRevision(value), 'STUDIO_CATALOG_INVALID_REVISION');
  return value;
}

export function rightsSource(value) {
  if (value == null) return null;
  assertValid(allowedKeys(['author', 'license', 'sourceUrl'])(value) && text(value.author, 160, 1) &&
    text(value.license, 160, 1) && text(value.sourceUrl, 600));
  let url = null;
  if (value.sourceUrl) {
    try { url = new URL(value.sourceUrl); } catch { throw catalogError(422, 'STUDIO_CATALOG_INVALID_RIGHTS_SOURCE'); }
    assertValid(url.protocol === 'https:' && !url.username && !url.password, 'STUDIO_CATALOG_INVALID_RIGHTS_SOURCE');
  }
  return { author: value.author.trim(), license: value.license.trim(), sourceUrl: url?.href ?? '' };
}

export function draftContent(kind, input, base, { definition, cover } = {}) {
  assertValid(allowedKeys(['expectedRevision', 'name', 'description', 'order', 'topics', 'placements', 'mode', 'resourceType', 'rights', 'reason', 'priceVnd', 'collections'])(input));
  assertValid(kind === 'set' || !Object.hasOwn(input, 'collections'));
  assertValid(catalogKindHasPrice(kind) || !Object.hasOwn(input, 'priceVnd'), 'STUDIO_CATALOG_PRICE_UNSUPPORTED');
  const choose = (key, defaultValue) => Object.hasOwn(input, key) ? input[key] : base?.[key] ?? defaultValue;
  const order = choose('order', 1000);
  assertValid(Number.isSafeInteger(order) && order >= 0 && order <= 100_000);
  const next = {
    name: bilingual(choose('name'), 160, 1),
    description: bilingual(choose('description', { vi: '', en: '' }), 1000, 0),
    order,
    topics: uniqueList(choose('topics', []), 25, matchesIdPattern),
    definition: definition === undefined ? base?.definition ?? null : definition,
    cover: cover === undefined ? base?.cover ?? null : cover,
    rights: Object.hasOwn(input, 'rights') ? rightsSource(input.rights) : base?.rights ?? null,
  };
  if (catalogKindHasPrice(kind)) {
    const price = choose('priceVnd', null);
    assertValid(price === null || Number.isSafeInteger(price) && price >= 0 && price <= maxPriceVnd,
      'STUDIO_CATALOG_INVALID_PRICE');
    next.priceVnd = price === 0 ? 0 : price;
  }
  if (kind === 'set') {
    next.mode = choose('mode', 'greeting');
    assertValid(['greeting', 'invitation'].includes(next.mode));
    // Chỉ lưu khi có bộ sưu tập, để bản nháp cũ (không có trường này) không bị coi là có thay đổi chưa xuất bản.
    const collections = uniqueList(choose('collections', []), CATALOG_SET_COLLECTIONS.length,
      value => CATALOG_SET_COLLECTIONS.includes(value));
    if (collections.length) next.collections = collections;
  }
  if (kind === 'sticker') {
    next.placements = uniqueList(choose('placements', CATALOG_PLACEMENTS), CATALOG_PLACEMENTS.length,
      value => CATALOG_PLACEMENTS.includes(value));
    assertValid(next.placements.length > 0);
  }
  if (kind === 'resource') {
    if (base?.audioSample) next.audioSample = base.audioSample;
    next.resourceType = choose('resourceType');
    assertValid(CATALOG_RESOURCE_TYPES.includes(next.resourceType) && (!base || base.resourceType === next.resourceType));
  }
  return next;
}

export function requireCatalogCommand(input) {
  assertValid(allowedKeys(['expectedRevision', 'reason'])(input));
  return requireCatalogRevision(input.expectedRevision);
}

// Tối đa số mục một lần thao tác hàng loạt, bằng cỡ trang lớn nhất admin chọn được.
export const CATALOG_BULK_LIMIT = 100;

const uniqueIds = ids => new Set(ids).size === ids.length;

// Danh sách mã tài nguyên cần kiểm tra phụ thuộc: 1..100 mã hợp lệ, không trùng.
export function requireCatalogIds(input) {
  assertValid(allowedKeys(['ids'])(input) && Array.isArray(input.ids) && input.ids.length >= 1 &&
    input.ids.length <= CATALOG_BULK_LIMIT && input.ids.every(matchesIdPattern) && uniqueIds(input.ids));
  return input.ids;
}

const bulkItems = items => Array.isArray(items) && items.length >= 1 && items.length <= CATALOG_BULK_LIMIT &&
  items.every(entry => allowedKeys(['id', 'expectedRevision'])(entry) && matchesIdPattern(entry.id) && validRevision(entry.expectedRevision)) &&
  uniqueIds(items.map(entry => entry.id));

// Thao tác hàng loạt: một lý do cho cả nhóm, mỗi mục kèm số phiên bản admin đang thấy để không ghi đè thay đổi khác.
export function requireCatalogBulk(input) {
  assertValid(allowedKeys(['items', 'reason'])(input) && bulkItems(input.items));
  return { items: input.items.map(({ id, expectedRevision }) => ({ id, expectedRevision })), reason: input.reason };
}

// Đưa nhiều Bộ thiết kế vào hoặc bỏ khỏi một bộ sưu tập: chỉ đổi bản nháp, nên không cần lý do như Xuất bản/Ẩn.
export function requireCatalogBulkCollection(input) {
  assertValid(allowedKeys(['items', 'collection', 'add'])(input) && bulkItems(input.items) &&
    CATALOG_SET_COLLECTIONS.includes(input.collection) && typeof input.add === 'boolean');
  return { items: input.items.map(({ id, expectedRevision }) => ({ id, expectedRevision })), collection: input.collection, add: input.add };
}

// sort: '' giữ thứ tự danh mục; updated-desc/updated-asc xếp theo lần cập nhật gần nhất; name-asc/name-desc theo tên.
const listSorts = new Set(['', 'updated-desc', 'updated-asc', 'name-asc', 'name-desc']);
// Số dòng mỗi trang admin chọn được; bỏ trống giữ mặc định 10 của các trang quản trị khác.
export const CATALOG_PAGE_SIZES = Object.freeze([10, 25, 50, 100]);

// Bộ lọc nâng cao của danh sách: chủ đề, loại thiệp, bộ sưu tập (tet hoặc none = chưa vào bộ nào) và có chỉnh sửa chưa công bố.
const listModes = new Set(['', 'greeting', 'invitation']);
const listCollections = new Set(['', 'none', ...CATALOG_SET_COLLECTIONS]);

export function catalogListOptions({ kind, status, resourceType, pricing = '', page = 1, q = '', sort = '', size = '', locale = 'vi',
  topic = '', mode = '', collection = '', pending = '' } = {}) {
  if ((kind && !CATALOG_KINDS.includes(kind)) || (status && !CATALOG_STATUSES.includes(status)) ||
      (topic !== '' && !matchesIdPattern(topic)) || !listModes.has(mode) || !listCollections.has(collection) ||
      (pending !== '' && pending !== '1') ||
      (resourceType && !CATALOG_RESOURCE_TYPES.includes(resourceType)) || (pricing !== '' && !pricingStates.has(pricing)) ||
      !listSorts.has(sort) || (size !== '' && !CATALOG_PAGE_SIZES.includes(Number(size))) ||
      !/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page)) || !text(q, 120))
    throw catalogError(400, 'STUDIO_CATALOG_INVALID_FILTER');
  return { kind, status, resourceType, pricing, sort, page: Number(page), terms: folded(q).split(/\s+/).filter(Boolean),
    pageSize: size === '' ? undefined : Number(size), locale: locale === 'en' ? 'en' : 'vi',
    topic, mode, collection, pending: pending === '1' };
}

// Lịch sử phiên bản: lọc theo hành động và người thực hiện (mã tài khoản như trong nhật ký quản trị).
export const CATALOG_HISTORY_ACTIONS = Object.freeze(['seed', 'created', 'updated', 'published', 'hidden', 'restored', 'reverted']);
const actorPattern = /^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,99}$/;

export function catalogHistoryOptions({ page = 1, action = '', actor = '' } = {}) {
  if (!/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page)) ||
      (action !== '' && !CATALOG_HISTORY_ACTIONS.includes(action)) || (actor !== '' && !actorPattern.test(actor)))
    throw catalogError(400, 'STUDIO_CATALOG_INVALID_FILTER');
  return { page: Number(page), action, actor };
}

// Khôi phục một phiên bản cũ thành bản nháp mới: chỉ cần số phiên bản hiện tại (chống ghi đè) và phiên bản muốn lấy lại.
export function requireCatalogRevert(input, revision) {
  const target = Number(revision);
  assertValid(allowedKeys(['expectedRevision'])(input) && /^[1-9]\d*$/.test(String(revision)) && validRevision(target),
    'STUDIO_CATALOG_INVALID_REVISION');
  return { expectedRevision: requireCatalogRevision(input.expectedRevision), revision: target };
}

export function folded(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLocaleLowerCase('vi-VN').trim();
}
