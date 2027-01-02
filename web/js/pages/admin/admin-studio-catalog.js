import { selectMarkup } from '../../ui/select.js';
import { buttonMarkup, fieldMarkup as field, inputMarkup, textareaMarkup } from '../../ui/controls.js';
import { errorCopy, escapeHtml as e } from '../../core/api.js';
import { editDesignSetUrl } from '../../core/design-set-url.js';
import { attr, currentLocale, isMessage, message, priceText, t, text } from '../../core/i18n.js';
import { renderSetPreview } from '../../features/card-studio/preview.js';
import { EnvelopeView } from '../../features/card-studio/render/envelope.js';
import { renderSticker } from '../../features/card-studio/render/sticker.js';
import { createCatalogCard } from '../../shared/card-studio/index.js';
import { openCatalogUpload } from './admin-resource-upload.js';
import { openCreateDialog } from '../../ui/create-dialog.js';
import { catalogPricingVisible } from '../admin-pricing.js';
import { icon } from '../../ui/icons.js';
import { tablePager } from './admin-pager.js';

const route = '/designs/admin/studio-catalog';
const kinds = ['set', 'sticker', 'topic', 'resource'];
const statuses = ['draft', 'published', 'hidden'];
const priceFilters = ['unset', 'free', 'priced'];
const placements = ['card', 'envelope', 'insert', 'decor'];
const resources = ['background', 'pattern', 'frame', 'font', 'music', 'sfx', 'effect'];
const uploadDestinations = { sticker: ['sticker-new', 'sticker-existing'], resource: ['resource-new', 'resource-existing', 'resource-audio'] };
const link = key => 'admin.studioCatalog.' + key;
const label = (key, params) => text(link(key), params);
const editDesign = item => `<a class="btn btn--outline" href="${editDesignSetUrl(item.id)}${globalThis.location?.search ?? ''}" data-link>${label('editDesign')}</a>`;
const localized = names => names?.[currentLocale()] ?? '';
const option = (value, name, selected) => `<option value="${e(value)}"${value === selected ? ' selected' : ''}>${name}</option>`;
const choiceOptions = (keys, group, selected) => keys.map(key => option(key, label(group + '.' + key), selected)).join('');
const btn = (type, className, copy) => buttonMarkup({ class: 'btn ' + className, type }, copy);
const idRules = { required: true, maxlength: 80, pattern: '[a-z0-9][a-z0-9_\\-]{0,79}' };
const idPattern = new RegExp('^' + idRules.pattern + '$');
// Mỗi mục gắn tối đa 25 chủ đề (giới hạn của máy chủ).
const topicLimit = 25;
const rightsFields = rights => `
  ${field(label('rightsAuthor'), input('rightsAuthor', rights?.author, { maxlength: 160 }))}
  ${field(label('rightsLicense'), input('rightsLicense', rights?.license, { maxlength: 160 }))}
  ${field(label('rightsSource'), input('rightsSource', rights?.sourceUrl, { type: 'url', maxlength: 600 }))}`;
const rightsFromForm = value => value.rightsAuthor || value.rightsLicense || value.rightsSource
  ? { author: value.rightsAuthor, license: value.rightsLicense, sourceUrl: value.rightsSource } : null;
const imageField = () => field(label('file'), '<input type="file" name="file" accept="image/png,image/jpeg,image/webp" required>');
const input = (name, value = '', properties) => inputMarkup({ name, value, ...properties });
const textarea = (name, value) => textareaMarkup({ name, rows: 2, maxlength: 1000 }, value);
const date = value => text('common.values.date', { date: { format: 'date', value, options: { dateStyle: 'medium', timeStyle: 'short' } } });
// Cột Cập nhật: chỉ ngày, giờ đầy đủ khi rê chuột. Mục mặc định chưa từng sửa mang mốc 1970 nên hiện "–".
const updated = value => Date.parse(value) > 0
  ? `<time datetime="${e(value)}" title="${e(date(value))}">${text('common.values.date', { date: { format: 'date', value, options: { dateStyle: 'medium' } } })}</time>` : '–';
// Ẩn mọi chỗ nhập/hiện giá khi chưa bán lẻ; không gửi trường giá nên giá đã lưu được giữ nguyên.
const canPrice = kind => catalogPricingVisible && kinds.includes(kind);
const catalogPrice = value => value == null ? label('priceUnset') : priceText(value);
const hasThumbnail = item => (item.kind === 'set' || item.kind === 'sticker') && (item.draft.definition || item.draft.cover);
// Sắp xếp theo cột Cập nhật: bấm lần lượt mới nhất → cũ nhất → thứ tự danh mục.
const sorts = ['', 'updated-desc', 'updated-asc'];
const nextSort = sort => sorts[(sorts.indexOf(sort) + 1) % sorts.length];
// Bộ sưu tập Tết trên trang chủ: đọc từ bản nháp; trang chủ chỉ đổi sau khi Xuất bản.
const inTetCollection = item => Boolean(item?.draft.collections?.includes('tet'));
const pageSizes = [10, 25, 50, 100];
const listModes = ['greeting', 'invitation'];
const listCollections = ['tet', 'none'];
// Bộ lọc ít dùng gom vào nút "Bộ lọc nâng cao" để thanh công cụ gọn.
const advancedKeys = ['topic', 'mode', 'collection', 'pending', 'pricing'];
const urlKeys = ['q', 'status', 'sort', 'size', ...advancedKeys];
// Mỗi lần gửi tối đa 100 mục (giới hạn thao tác hàng loạt của máy chủ).
const bulkChunk = 100;
const bulkActions = ['publish', 'hide', 'restore', 'collection-add', 'collection-remove'];
const bulkCollection = action => action.startsWith('collection-');
const bulkLabels = { publish: 'bulkPublish', hide: 'bulkHide', restore: 'bulkRestore', 'collection-add': 'bulkCollectionAdd', 'collection-remove': 'bulkCollectionRemove' };
// Mã UUID dài chỉ hiện 8 ký tự đầu; mã đặt tay (cherry-post) hiện nguyên. Rê chuột xem đủ, nút bên cạnh sao chép.
const uuidId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const idMarkup = id => `<span class="catalog-entry-id"><code title="${e(id)}">${e(uuidId.test(id) ? id.slice(0, 8) + '…' : id)}</code><button
  type="button" class="catalog-copy-id" data-catalog-copy="${e(id)}" ${attr('aria-label', link('copyId'), { id })} ${attr('title', link('copyId'), { id })}>${icon('copy', 14)}</button></span>`;

function commandsFor(item) {
  if (!item) return [];
  return [
    item.draft.definition || item.kind === 'topic' ? 'publish' : null,
    item.status === 'published' ? 'hide' : null,
    item.status === 'hidden' ? 'restore' : null,
  ].filter(Boolean);
}

function rowCommands(item) {
  return commandsFor(item).filter(action => action !== 'publish' || item.publishedRevision == null || hasNewDraft(item));
}

// Mục đã chọn có áp dụng được thao tác hàng loạt này không (mục không hợp được bỏ qua và báo số lượng).
function bulkFits(item, action) {
  if (action === 'publish') return rowCommands(item).includes('publish');
  if (action === 'hide') return item.status === 'published';
  if (action === 'restore') return item.status === 'hidden';
  return item.kind === 'set' && inTetCollection(item) === (action === 'collection-remove');
}

const hasNewDraft = item => item.publishedRevision != null && item.revision !== item.publishedRevision &&
  JSON.stringify(item.draft) !== JSON.stringify(item.published);

function catalogPrices(item, editable = false) {
  if (!canPrice(item.kind)) return '';
  const draft = item.draft.priceVnd ?? null;
  const published = item.published?.priceVnd ?? null;
  const changed = item.publishedRevision != null && draft !== published;
  if (editable) return `<form class="catalog-price-editor" data-catalog-price-form="${e(item.id)}">
    <label><span class="catalog-mobile-price-label">${label('price')}</span>${inputMarkup({
      'aria-label': message(link('priceFor'), { name: localized(item.draft.name) }), name: 'priceVnd', type: 'number',
      min: 0, max: 999999999, step: 1, inputmode: 'numeric', value: draft ?? '', placeholder: message(link('priceUnset'))
    })}</label>
    ${buttonMarkup({ class: 'btn btn--outline', type: 'submit', disabled: true }, text('admin.studioResources.savePrice'))}
    ${draft === 0 || changed ? `<small>${changed ? label('pricePublished') + ' · ' + catalogPrice(published) : catalogPrice(0)}</small>` : ''}
    <div role="alert"></div></form>`;
  return `<dl class="catalog-entry-prices">
    <div><dt>${label('price')}</dt><dd data-catalog-price-draft>${catalogPrice(draft)}</dd></div>
    ${changed ? `<div><dt>${label('pricePublished')}</dt><dd data-catalog-price-published>${catalogPrice(published)}</dd></div>` : ''}
  </dl>`;
}

function sortHeader(sort) {
  const state = { 'updated-desc': 'descending', 'updated-asc': 'ascending' }[sort] ?? 'none';
  const arrow = sort === 'updated-asc' ? '↑' : sort === 'updated-desc' ? '↓' : '↕';
  return `<span role="columnheader" aria-sort="${state}"><button type="button" class="catalog-sort" data-catalog-sort="${e(nextSort(sort))}"
    ${attr('title', link('sortHint.' + (nextSort(sort) || 'default')))}>${label('updatedColumn')}<span class="catalog-sort__arrow" aria-hidden="true">${arrow}</span></button></span>`;
}

// Mọi hàng cùng một bố cục: nút Chi tiết, các thao tác khác nằm trong menu ba chấm.
function rowActions(item, canPublish, canWrite) {
  const commands = canPublish ? rowCommands(item) : [];
  const more = [
    canWrite && item.kind === 'set' ? `<a href="${editDesignSetUrl(item.id)}${e(globalThis.location?.search ?? '')}" data-link>${label('editDesign')}</a>` : '',
    ...commands.map(action => `<button type="button" data-catalog-row-action="${action}">${label('action.' + action)}</button>`),
    // Đưa vào/bỏ khỏi bộ sưu tập Tết chỉ lưu bản nháp (quyền sửa), nên không cần lý do như Xuất bản/Ẩn.
    canWrite && item.kind === 'set' ? `<button type="button" data-catalog-collection="${inTetCollection(item) ? 'remove' : 'add'}">${
      text(inTetCollection(item) ? 'admin.studioCatalog.collection.remove' : 'admin.studioCatalog.collection.add')}</button>` : '',
  ].filter(Boolean);
  return `<button class="btn btn--outline" type="button" data-catalog-item="${e(item.id)}">${label('edit')}</button>` + (more.length ? `<details class="catalog-row-menu">
    <summary ${attr('aria-label', link('moreActions'))} ${attr('title', link('moreActions'))}>${icon('more', 18)}</summary>
    <div class="catalog-row-menu__list">${more.join('')}</div>
  </details>` : '');
}

function listMarkup(items, pagination, { canWrite, canPublish, sort = '', size = '', picked }) {
  const priced = items.length && canPrice(items[0].kind);
  // Ô tích chọn cho thao tác hàng loạt khi admin được sửa danh mục.
  const pickable = canWrite && items.length > 0;
  const allPicked = pickable && items.every(item => picked.has(item.id));
  const pageSize = `<label class="catalog-page-size"><span>${label('pageSize')}</span>${selectMarkup({ 'data-catalog-size': '' },
    pageSizes.map(value => option(String(value), String(value), size || '10')).join(''))}</label>`;
  // Đầu bảng: tổng số mục theo bộ lọc, kèm trang hiện tại khi có nhiều trang, và số dòng mỗi trang.
  const count = items.length ? `<div class="catalog-entry-toolbar"><p class="catalog-entry-count">${label('resultCount', { count: pagination.total ?? items.length })}${
    pagination.totalPages > 1 ? ' · ' + label('resultPage', { page: pagination.page, total: pagination.totalPages }) : ''}</p>${pageSize}</div>` : '';
  return `${count}${items.length ? `<div role="table" ${attr('aria-label', link('title'))} class="catalog-entry-list" data-priced="${Boolean(priced)}" data-pickable="${pickable}">
    <div role="row" class="catalog-entry-head">${pickable ? `<span role="columnheader" class="catalog-pick-cell"><input type="checkbox" data-catalog-pick-page
      ${attr('aria-label', link('bulkPickPage'))}${allPicked ? ' checked' : ''}></span>` : ''}<span role="columnheader">${label('nameColumn')}</span>
      <span role="columnheader">${text('admin.accounts.status')}</span>
      ${sortHeader(sort)}
      ${priced ? `<span role="columnheader">${label('price')}</span>` : ''}<span role="columnheader">${text('admin.accounts.action')}</span></div>${items.map(item =>
    `<div role="row" class="catalog-entry-row" data-catalog-row="${e(item.id)}">
      ${pickable ? `<div role="cell" class="catalog-pick-cell"><input type="checkbox" data-catalog-pick="${e(item.id)}"${picked.has(item.id) ? ' checked' : ''}
        ${attr('aria-label', link('bulkPick'), { name: localized(item.draft.name) || item.id })}></div>` : ''}
      <div role="rowheader" class="admin-catalog-entry">
        ${hasThumbnail(item) ? '<div class="admin-catalog-thumb" aria-hidden="true" inert></div>' : ''}
        <div class="admin-record__primary"><strong>${e(localized(item.draft.name))}</strong>${idMarkup(item.id)}
          ${inTetCollection(item) ? `<span class="catalog-collection-badge">${text('admin.studioCatalog.collection.badge')}</span>` : ''}</div>
      </div>
      <div role="cell" class="catalog-entry-state"><span class="admin-status" data-status="${e(item.status)}">${label('status.' + item.status)}</span>
        <small>${label('revision')} ${item.revision}</small>
        ${hasNewDraft(item) ? `<small class="catalog-entry-pending">${label('unpublishedEdits')}</small>` : ''}</div>
      <div role="cell" class="catalog-entry-updated">${updated(item.updatedAt)}</div>
      ${priced ? `<div role="cell" class="catalog-row-price">${catalogPrices(item, canWrite)}</div>` : ''}
      <div role="cell" class="catalog-entry-actions">${rowActions(item, canPublish, canWrite)}</div></div>`).join('')}</div>`
    : `<p role="status">${text('adminLibrary.empty')}</p>`}
    ${tablePager(pagination, { pageAttribute: 'data-catalog-page', jumpAttribute: 'data-catalog-jump' })}`;
}

function itemThumbnail(host, item, signal) {
  const definition = item.draft.definition;
  const path = '/api' + route + '/' + item.kind + '/' + encodeURIComponent(item.id);
  const revision = '?revision=' + item.revision;
  const file = item.draft.cover ? path + '/cover' + revision
    : definition?.type === 'image' ? path + '/media' + revision : definition?.thumbnail;
  function art() {
    if (!definition) return;
    if (item.kind === 'set' && ['builtin', 'layout'].includes(definition.type)) {
      const envelope = new EnvelopeView({ signal });
      envelope.element.style.setProperty('--env-width', '2.75rem');
      envelope.render(createCatalogCard({ ...item.draft, id: item.id, revision: item.revision }), {
        assetUrl: id => path + '/editor/assets/' + encodeURIComponent(id),
      });
      host.append(envelope.element);
    } else if (definition.stickerId) {
      const sticker = renderSticker(definition.stickerId, { animate: false });
      if (!sticker) return;
      sticker.setAttribute('width', '44');
      sticker.setAttribute('height', '36');
      host.append(sticker);
    }
  }
  if (file) {
    const image = document.createElement('img');
    image.alt = '';
    image.width = 44;
    image.height = 36;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => {
      image.remove();
      if (item.kind === 'set') art();
    }, { once: true, signal });
    image.src = file;
    host.append(image);
  } else art();
}

// Tên (và mã khi tạo mới) – dùng chung cho hộp tải lên và tab Nội dung của trang chi tiết.
function nameFields(item) {
  const current = item?.draft ?? {};
  return `
    ${!item ? field(label('id'), input('id', '', idRules)) : ''}
    ${field(text('adminLibrary.nameVi'), input('nameVi', current.name?.vi, { required: true, maxlength: 160 }))}
    ${field(text('adminLibrary.nameEn'), input('nameEn', current.name?.en, { required: true, maxlength: 160 }))}`;
}

const descriptionFields = current => `
    ${field(label('descriptionVi'), textarea('descriptionVi', current.description?.vi))}
    ${field(label('descriptionEn'), textarea('descriptionEn', current.description?.en))}`;

// Chủ đề trên trang chi tiết: chọn từ danh sách gợi ý thay cho gõ mã cách nhau bằng dấu phẩy.
// Ô ẩn `topics` giữ danh sách mã (phân cách bằng dấu phẩy) để gửi lên máy chủ như cũ.
function topicPicker(topics) {
  return `<div class="field catalog-topic-picker" data-topic-picker>
    <span id="catalog-topic-label">${label('topicFilter')}</span>
    <input type="hidden" name="topics" value="${e(topics.join(','))}">
    <ul class="catalog-topic-chips" aria-labelledby="catalog-topic-label" data-topic-chips></ul>
    <div class="catalog-topic-add">
      ${inputMarkup({ type: 'text', list: 'catalog-topic-options', maxlength: 160, autocomplete: 'off', 'data-topic-input': '',
        'aria-label': message(link('topicInput')), 'aria-describedby': 'catalog-topic-hint', placeholder: message(link('topicPlaceholder')) })}
      <button class="btn btn--outline" type="button" data-topic-add>${label('topicAdd')}</button>
    </div>
    <datalist id="catalog-topic-options"></datalist>
    <small id="catalog-topic-hint" aria-live="polite" data-topic-hint>${label('topicHelp')}</small>
  </div>`;
}

function classifyFields(kind, item, { picker = false } = {}) {
  const current = item?.draft ?? {};
  const published = item?.published?.priceVnd ?? null;
  const priceChanged = item?.publishedRevision != null && (current.priceVnd ?? null) !== published;
  return `
    ${field(label('order'), input('order', current.order ?? 1000, { required: true, type: 'number', min: 0, max: 100000 }))}
    ${canPrice(kind) ? `<label class="field"><span>${label('price')}</span>
      ${input('priceVnd', current.priceVnd, { type: 'number', inputmode: 'numeric', min: 0, max: 999999999,
        step: 1, 'aria-describedby': 'catalog-price-help' })}
      <small id="catalog-price-help">${label('priceHelp')}${priceChanged ? ' ' + label('pricePublished') + ': ' + catalogPrice(published) + '.' : ''}</small></label>` : ''}
    ${kind !== 'topic' ? picker ? topicPicker(current.topics ?? []) : field(label('topics'), input('topics', current.topics?.join(', '), { maxlength: 500 })) : ''}
    ${kind === 'set' ? field(text('catalog.cardType.label'),
      selectMarkup({ name: 'mode' }, ['greeting', 'invitation'].map(mode => option(mode, text('shell.nav.exploreMenu.' + mode), current.mode)).join(''))) : ''}
    ${kind === 'set' ? `<fieldset class="catalog-collection-field"><legend>${text('admin.studioCatalog.collection.legend')}</legend>
      <label><input type="checkbox" name="collections" value="tet" aria-describedby="catalog-collection-help" ${current.collections?.includes('tet') ? 'checked' : ''}>${text('admin.studioCatalog.collection.tet')}</label>
      <small id="catalog-collection-help">${text('admin.studioCatalog.collection.help')}</small></fieldset>` : ''}
    ${kind === 'sticker' ? `<fieldset><legend>${label('placements')}</legend>${placements.map(place =>
      `<label><input type="checkbox" name="placements" value="${place}" ${(current.placements ?? placements).includes(place) ? 'checked' : ''}>${label('place.' + place)}</label>`).join(' ')}</fieldset>` : ''}`;
}

const resourceTypeField = (kind, item) => kind === 'resource' ? field(label('resourceType'), selectMarkup({ name: 'resourceType', disabled: Boolean(item) }, `
      ${choiceOptions(resources, 'resource', item?.draft.resourceType)}`)) : '';

// Trường của hộp tải lên mục mới (sticker, tài nguyên): phần ít dùng gom trong "Thông tin bổ sung".
function metadataFields(kind, item, { inUploadForm = false } = {}) {
  const current = item?.draft ?? {};
  return `${nameFields(item)}
    ${inUploadForm ? `<details><summary>${label('additionalDetails')}</summary>` : ''}
    ${descriptionFields(current)}
    ${classifyFields(kind, item)}
    ${inUploadForm ? '</details>' : ''}
    ${resourceTypeField(kind, item)}
    ${!inUploadForm && (kind === 'resource' || kind === 'sticker') ? rightsFields(current.rights) : ''}`;
}

const mediaSection = (title, body) => `<section class="catalog-media-op"><h3>${title}</h3>${body}</section>`;

function setOperations(item) {
  return `<div class="catalog-media-op catalog-media-op--lead"><p>${label('designLead')}</p>${editDesign(item).replace('btn btn--outline', 'btn btn--dark')}</div>
    ${mediaSection(label('importSet'), `<form data-catalog-import class="admin-filter-bar">
        ${field(label('sourceDraft'), input('draftId', '', { required: true, list: 'admin-catalog-drafts', maxlength: 36 }))}
        <datalist id="admin-catalog-drafts"></datalist>
        ${btn('submit', 'btn--outline', label('importSet'))}
      </form>`)}
    ${mediaSection(text('adminLibrary.duplicate'), `<form data-catalog-duplicate class="admin-filter-bar">
        ${field(label('id'), input('id', '', idRules))}
        ${btn('submit', 'btn--outline', text('adminLibrary.duplicate'))}
      </form>`)}
    ${mediaSection(label('cover'), `<form data-catalog-cover class="admin-filter-bar">${imageField()}${rightsFields(item.draft.cover?.rights)}
        ${btn('submit', 'btn--outline', label('uploadCover'))}
      </form>`)}`;
}

function stickerOperations(item) {
  const motion = item.draft.definition?.motion ?? 'none';
  return mediaSection(label('uploadSticker'), `<form data-catalog-sticker-media class="admin-filter-bar">${imageField()}${rightsFields(item.draft.rights)}
      ${field(label('motion'), selectMarkup({ name: 'motion' }, choiceOptions(['none', 'bob'], 'motion', motion)))}
      ${btn('submit', 'btn--outline', label('uploadSticker'))}
    </form>`);
}

const resourceOperations = item => mediaSection(label('tabResourceMedia'), `<div class="library-admin__inline-actions">
      <button type="button" class="btn btn--outline" data-catalog-upload="image">${text('admin.studioResources.upload.previewAction')}</button>
      ${['music', 'sfx'].includes(item.draft.resourceType) ? `<button type="button" class="btn btn--outline" data-catalog-upload="audio">${text('admin.studioResources.upload.audioTitle')}</button>` : ''}
    </div>`);

// Tab của trang chi tiết: Nội dung, Phân loại, tệp/thiết kế (theo loại mục, khi được sửa), Lịch sử.
const mediaTabs = { set: 'tabDesign', sticker: 'tabStickerMedia', resource: 'tabResourceMedia' };
function detailTabs(kind, item, canWrite) {
  return ['content', 'classify', item && canWrite && mediaTabs[kind] ? 'media' : null, item ? 'history' : null].filter(Boolean);
}
const tabLabel = (kind, tab) => label(tab === 'media' ? mediaTabs[kind] : { content: 'tabContent', classify: 'tabClassify', history: 'history' }[tab]);

// Khung xem trước bên phải: chỉ có khi mục có thiết kế, ảnh sticker hoặc ảnh bìa.
function previewable(kind, item) {
  const definition = item?.draft.definition;
  if (!item) return false;
  if (item.draft.cover && ['set', 'resource'].includes(kind)) return true;
  if (kind === 'set') return Boolean(definition);
  return kind === 'sticker' && Boolean(definition?.stickerId || definition?.type === 'image');
}

function previewMarkup(kind, item) {
  const coverPath = kind === 'resource' ? 'resource' : 'set';
  const coverAction = kind === 'resource' ? 'preview' : 'cover';
  const devices = kind === 'set' && item.draft.definition;
  return `<aside class="catalog-detail-preview" ${attr('aria-label', link('preview'))}><div class="catalog-detail-preview__inner">
    <div class="catalog-detail-preview__head"><h3>${label('preview')}</h3>
      ${devices ? `<div class="catalog-device-switch" role="radiogroup" ${attr('aria-label', link('previewDevice'))}>${['desktop', 'mobile'].map(mode =>
        `<label><input type="radio" name="catalog-preview-mode" value="${mode}" data-catalog-preview-mode="${mode}"${mode === 'desktop' ? ' checked' : ''}>${
          icon(mode === 'desktop' ? 'monitor' : 'smartphone', 16)}<span>${label(mode)}</span></label>`).join('')}</div>` : ''}
    </div>
    ${item.draft.cover && ['set', 'resource'].includes(kind) ? `<img class="admin-catalog-cover" src="/api${route}/${coverPath}/${encodeURIComponent(item.id)}/${coverAction}?revision=${item.revision}" alt="">` : ''}
    <div class="admin-catalog-preview" data-catalog-preview data-preview-mode="desktop"></div>
  </div></aside>`;
}

function detailHead(item) {
  if (!item) return `<header class="catalog-detail-head"><h2 tabindex="-1" data-catalog-detail-heading>${label('new')}</h2></header>`;
  return `<header class="catalog-detail-head">
    <h2 tabindex="-1" data-catalog-detail-heading>${e(localized(item.draft.name))}</h2>
    <div class="catalog-detail-meta">${idMarkup(item.id)}
      <span class="admin-status" data-status="${e(item.status)}">${label('status.' + item.status)}</span>
      <span>${label('revision')} ${item.revision}</span>
      ${item.publishedRevision == null ? '' : `<span>${label('effectiveRevision', { revision: item.publishedRevision })}</span>`}
      ${hasNewDraft(item) ? `<span class="catalog-entry-pending">${label('unpublishedEdits')}</span>` : ''}
      ${inTetCollection(item) ? `<span class="catalog-collection-badge">${text('admin.studioCatalog.collection.badge')}</span>` : ''}
    </div>
    ${item.kind === 'set' ? `<p class="catalog-detail-link"><a href="/admin/featured?q=${encodeURIComponent(item.id)}" data-link>${label('seeFeaturedSchedules')}</a></p>` : ''}
  </header>`;
}

// Thanh thao tác luôn ở đáy trang: trạng thái thay đổi, Hủy thay đổi, Ẩn/Khôi phục, Lưu bản nháp, Xuất bản.
function detailBar(item, canWrite, canPublish) {
  if (!canWrite) return '';
  const commands = canPublish ? commandsFor(item) : [];
  const secondary = commands.filter(action => action !== 'publish');
  const commandButton = (action, style) => `<button class="btn ${style}" type="button" data-catalog-detail-command="${action}">${label('action.' + action)}</button>`;
  return `<div class="catalog-detail-bar" role="region" ${attr('aria-label', link('detailBar'))} data-catalog-detail-bar>
    <div class="catalog-detail-bar__state"><strong data-catalog-dirty-state>${label(item ? 'noChanges' : 'newItemState')}</strong>
      <div role="status" data-catalog-edit-status></div></div>
    <div class="catalog-detail-bar__actions">
      <button class="btn btn--outline" type="button" data-catalog-discard disabled>${label('discardChanges')}</button>
      ${secondary.map(action => commandButton(action, 'btn--outline')).join('')}
      <button class="btn ${commands.includes('publish') ? 'btn--outline' : 'btn--dark'}" type="submit" form="catalog-edit-form" data-catalog-save${item ? ' disabled' : ''}>${
        item ? label('saveDraft') : text('adminLibrary.save')}</button>
      ${commands.includes('publish') ? commandButton('publish', 'btn--dark') : ''}
    </div>
  </div>`;
}

function editMarkup(kind, item, { canWrite, canPublish, tab }) {
  const tabs = detailTabs(kind, item, canWrite);
  const active = tabs.includes(tab) ? tab : tabs[0];
  const tabButton = name => `<button type="button" role="tab" id="catalog-detail-tab-${name}" aria-controls="catalog-detail-panel-${name}"
    aria-selected="${name === active}" tabindex="${name === active ? 0 : -1}" data-catalog-detail-tab="${name}">${tabLabel(kind, name)}${
    name === 'content' || name === 'classify' ? `<span class="catalog-detail-tabs__dot" data-tab-dirty hidden><span class="visually-hidden">${label('unsavedChanges')}</span></span>` : ''}</button>`;
  const panel = (name, body) => `<div role="tabpanel" id="catalog-detail-panel-${name}" aria-labelledby="catalog-detail-tab-${name}"
    class="catalog-detail-panel" data-catalog-detail-panel="${name}"${name === active ? '' : ' hidden'}>${body}</div>`;
  const current = item?.draft ?? {};
  const rights = kind === 'resource' || kind === 'sticker' ? `<fieldset class="catalog-rights-field"><legend>${label('rights')}</legend>${rightsFields(current.rights)}</fieldset>` : '';
  const media = kind === 'set' ? setOperations : kind === 'sticker' ? stickerOperations : resourceOperations;
  return `<section class="finance-panel admin-detail-panel catalog-detail">${detailHead(item)}
    <div class="catalog-detail-layout" data-has-preview="${previewable(kind, item)}" data-tab="${active}">
      <div class="catalog-detail-main">
        <div class="catalog-detail-tabs" role="tablist" ${attr('aria-label', link('detailSections'))}>${tabs.map(tabButton).join('')}</div>
        <form id="catalog-edit-form" data-catalog-edit novalidate>
          <fieldset class="catalog-detail-fields" ${canWrite ? '' : 'disabled'}>
            ${panel('content', `<div class="admin-filter-grid">${nameFields(item)}${descriptionFields(current)}</div>${rights}`)}
            ${panel('classify', `<div class="admin-filter-grid">${classifyFields(kind, item, { picker: true })}${resourceTypeField(kind, item)}</div>`)}
          </fieldset>
        </form>
        ${tabs.includes('media') ? panel('media', media(item)) : ''}
        ${tabs.includes('history') ? panel('history', `<form class="catalog-history-filter" data-catalog-history-filter>
          <label class="field"><span>${label('historyAction')}</span>${selectMarkup({ name: 'action' }, option('', text('admin.accounts.all'), ''))}</label>
          <label class="field"><span>${label('historyActor')}</span>${selectMarkup({ name: 'actor' }, option('', text('admin.accounts.all'), ''))}</label>
        </form>
        <div class="catalog-history" data-catalog-history aria-live="polite"></div>`) : ''}
      </div>
      ${previewable(kind, item) ? previewMarkup(kind, item) : ''}
    </div>
    ${canWrite ? detailBar(item, canWrite, canPublish) : '<p role="status" data-catalog-edit-status></p>'}
  </section>`;
}

function formInput(form, kind, item) {
  const source = new FormData(form);
  const value = Object.fromEntries(source);
  const input = {
    expectedRevision: item?.revision ?? 0,
    name: { vi: value.nameVi, en: value.nameEn },
    description: { vi: value.descriptionVi, en: value.descriptionEn },
    order: Number(value.order),
    topics: value.topics?.split(',').map(item => item.trim()).filter(Boolean) || [],
  };
  if (kind === 'set') {
    input.mode = value.mode;
    input.collections = source.getAll('collections');
  }
  if (kind === 'sticker') input.placements = source.getAll('placements');
  if (canPrice(kind)) input.priceVnd = value.priceVnd === '' ? null : Number(value.priceVnd);
  if (kind === 'resource') input.resourceType = value.resourceType ?? item.draft.resourceType;
  if (kind === 'sticker' || kind === 'resource') {
    input.rights = rightsFromForm(value);
  }
  return { id: item?.id ?? value.id, input };
}

function asDataUrl(file) {
  if (!file?.size || file.size > 2 * 1024 * 1024) throw new Error(t('editor.upload.invalid'));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result), { once: true });
    reader.addEventListener('error', () => reject(reader.error), { once: true });
    reader.readAsDataURL(file);
  });
}

// Lịch sử phiên bản: bảng phiên bản, hành động (nhãn màu), người thực hiện, thời gian, lý do; mỗi hàng xem được
// các trường đã đổi so với phiên bản trước và khôi phục thành bản nháp mới.
const historyFieldLabels = {
  name: () => label('historyFieldName'), description: () => label('historyFieldDescription'), topics: () => label('topicFilter'),
  mode: () => text('catalog.cardType.label'), order: () => label('order'), priceVnd: () => label('price'),
  collections: () => text('admin.studioCatalog.collection.legend'), placements: () => label('placements'),
  resourceType: () => label('resourceType'), definition: () => label('historyFieldDesign'), cover: () => label('cover'),
  audioSample: () => label('historyFieldAudio'), rights: () => label('rights'),
};
const actorLabel = version => version.actorName ? e(version.actorName)
  : version.actorId ? `<code title="${e(version.actorId)}">${e(uuidId.test(version.actorId) ? version.actorId.slice(0, 8) + '…' : version.actorId)}</code>`
    : label('builtIn');

function historyValue(field, value, topicName) {
  const empty = () => label('historyNone');
  if (field === 'name') return localized(value) ? e(localized(value)) : empty();
  if (field === 'topics') return value?.length ? value.map(id => e(topicName(id))).join(', ') : empty();
  if (field === 'mode') return value ? text('shell.nav.exploreMenu.' + value) : empty();
  if (field === 'priceVnd') return catalogPrice(value);
  if (field === 'collections') return value?.includes('tet') ? text('admin.studioCatalog.collection.tet') : empty();
  if (field === 'placements') return value?.length ? value.map(place => label('place.' + place)).join(', ') : empty();
  return value == null ? empty() : e(String(value));
}

function changesMarkup(version, topicName) {
  if (version.changes == null) return `<p>${label('historyFirst')}</p>`;
  if (!version.changes.length) return `<p>${label('historyNoChanges')}</p>`;
  return `<ul class="catalog-history-changes">${version.changes.map(change => `<li><strong>${historyFieldLabels[change.field]?.() ?? e(change.field)}</strong>${
    Object.hasOwn(change, 'after') ? `<span>${historyValue(change.field, change.before, topicName)}</span><span aria-hidden="true">→</span><span>${
      historyValue(change.field, change.after, topicName)}</span>` : `<span>${label('historyChanged')}</span>`}</li>`).join('')}</ul>`;
}

function historyMarkup(result, { item, canWrite, topicName }) {
  if (!result.items.length) return `<p role="status">${label('historyEmpty')}</p>`;
  const cell = (key, body, className = '') => `<td data-label="${e(t(link(key)))}"${className ? ` class="${className}"` : ''}>${body}</td>`;
  const rows = result.items.map(version => {
    const badges = [version.revision === item.revision ? `<span class="catalog-history-badge">${label('historyCurrent')}</span>` : '',
      version.revision === item.publishedRevision ? `<span class="catalog-history-badge catalog-history-badge--live">${label('historyLive')}</span>` : ''].join('');
    const diff = 'catalog-history-diff-' + version.revision;
    return `<tr data-history-row="${version.revision}">
      ${cell('historyRevision', `<strong>${version.revision}</strong>${badges}`)}
      ${cell('historyAction', `<span class="catalog-history-action" data-action="${e(version.action)}">${label('event.' + version.action)}</span>`)}
      ${cell('historyActor', actorLabel(version))}
      ${cell('historyTime', version.action === 'seed' ? '–' : `<time datetime="${e(version.at)}">${date(version.at)}</time>`, 'catalog-history-time')}
      ${cell('historyReason', version.reason ? label('reason.' + version.reason) : '–')}
      <td class="catalog-history-actions"><button class="btn btn--outline" type="button" data-history-diff="${version.revision}"
        aria-expanded="false" aria-controls="${diff}">${label('historyShowChanges')}</button>${canWrite && version.revision < item.revision
        ? `<button class="btn btn--outline" type="button" data-history-revert="${version.revision}">${label('historyRevert')}</button>` : ''}</td>
    </tr>
    <tr class="catalog-history-diff" id="${diff}" hidden><td colspan="6">${changesMarkup(version, topicName)}</td></tr>`;
  }).join('');
  return `<table class="catalog-history-table">
    <caption class="visually-hidden">${label('history')}</caption>
    <thead><tr>${['historyRevision', 'historyAction', 'historyActor', 'historyTime', 'historyReason'].map(key => `<th scope="col">${label(key)}</th>`).join('')}
      <th scope="col"><span class="visually-hidden">${text('admin.accounts.action')}</span></th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${tablePager(result.pagination, { pageAttribute: 'data-history-page', jumpAttribute: 'data-history-jump' })}`;
}

// Bộ lọc lịch sử: hành động và người thực hiện có trong lịch sử của mục.
function historyFilterOptions(form, result) {
  const { action, actor } = form.elements;
  const keep = { action: action.value, actor: actor.value };
  action.innerHTML = option('', text('admin.accounts.all'), keep.action) +
    result.actions.map(value => option(value, label('event.' + value), keep.action)).join('');
  actor.innerHTML = option('', text('admin.accounts.all'), keep.actor) +
    result.actors.map(person => option(person.id, person.name ? e(person.name) : e(uuidId.test(person.id) ? person.id.slice(0, 8) + '…' : person.id), keep.actor)).join('');
}

export function mountAdminStudioCatalog(main, { api, navigate, initialKind = 'set' }) {
  const life = new AbortController();
  let request, selection, reasons = [], canWrite = false, selectedItem = null;
  let rows = new Map(), currentPage = 1, rowAction = null, actionPending = false, browseOrigin = null;
  // Mục đã tích chọn (giữ qua các trang của cùng bộ lọc), và thao tác hàng loạt đang chờ xác nhận.
  const picked = new Map();
  let bulkState = null;
  // Trang chi tiết: tab đang mở, giá trị ban đầu của từng ô (để biết có thay đổi chưa lưu),
  // danh sách chủ đề cho ô gợi ý (nạp một lần, nạp lại khi sửa tab Chủ đề).
  let detailTab = 'content', historyLoader = null, topicChoices = null, topicList = null;
  const initialValues = new WeakMap();
  const initial = new URLSearchParams(globalThis.location?.search);
  const urlKind = initial.get('kind');
  const firstKind = kinds.includes(urlKind) ? urlKind : kinds.includes(initialKind) ? initialKind : 'set';
  const kindStates = new Map();
  let activeKind = firstKind;
  main.innerHTML = `<section class="section role-workspace role-workspace--admin admin-module-ui admin-catalog-compact"><div class="container">
    <h1>${label('title')}</h1>
    <div class="catalog-kind-tabs" role="tablist" ${attr('aria-label', link('kind'))}>
      ${kinds.map(kind => `<button type="button" role="tab" id="catalog-tab-${kind}" aria-controls="admin-catalog-panel"
        aria-selected="${kind === firstKind}" tabindex="${kind === firstKind ? 0 : -1}" data-catalog-kind="${kind}">${label('kind.' + kind)}</button>`).join('')}
    </div>
    <div role="tabpanel" id="admin-catalog-panel" aria-labelledby="catalog-tab-${firstKind}">
    <div data-catalog-browse>
    <form data-catalog-filter class="admin-filter-bar">
      <label class="field catalog-kind-native"><span>${label('kind')}</span>
        ${selectMarkup({ name: 'kind' }, choiceOptions(kinds, 'kind', firstKind))}</label>
      ${field(text('adminLibrary.filterStatus'), selectMarkup({ name: 'status' }, `${option('', text('admin.accounts.all'), '')}${choiceOptions(statuses, 'status')}`))}
      ${field(text('adminLibrary.search'), input('q', '', { type: 'search', maxlength: 120, placeholder: message(link('searchPlaceholder')) }))}
      <input type="hidden" name="sort" value="">
      <input type="hidden" name="size" value="">
      <details class="catalog-advanced-filter" data-catalog-advanced>
        <summary>${icon('filter', 16)}<span>${label('advancedFilter')}</span><span class="catalog-advanced-filter__count" data-catalog-advanced-count hidden></span></summary>
        <div class="catalog-advanced-filter__fields">
          <label class="field" data-filter-field="topic"><span>${label('topicFilter')}</span>
            ${selectMarkup({ name: 'topic' }, option('', label('topicAll'), ''))}</label>
          <label class="field" data-filter-field="mode"><span>${text('catalog.cardType.label')}</span>
            ${selectMarkup({ name: 'mode' }, option('', text('admin.accounts.all'), '') + listModes.map(mode => option(mode, text('shell.nav.exploreMenu.' + mode))).join(''))}</label>
          <label class="field" data-filter-field="collection"><span>${label('collectionFilter')}</span>
            ${selectMarkup({ name: 'collection' }, option('', text('admin.accounts.all'), '') + listCollections.map(value => option(value, label({ tet: 'collectionTetFilter', none: 'collectionNoneFilter' }[value]))).join(''))}</label>
          <label class="field" data-filter-field="pricing"><span>${label('price')}</span>
            ${selectMarkup({ name: 'pricing' }, `${option('', text('admin.accounts.all'), '')}${option('unset', label('priceUnset'))}
              ${option('free', text('common.price.free'))}${option('priced', label('pricePositive'))}`)}</label>
          <label class="catalog-advanced-filter__check" data-filter-field="pending"><input type="checkbox" name="pending" value="1"><span>${label('unpublishedEdits')}</span></label>
          <button class="btn btn--outline" type="button" data-catalog-filter-clear>${label('clearFilters')}</button>
        </div>
      </details>
      ${btn('submit', 'btn--outline', label('search'))}
      <button class="btn btn--dark" type="button" data-catalog-new hidden>${label('new')}</button>
      <button class="btn btn--outline" type="button" data-catalog-import hidden>${label('importFile')}</button>
      <input type="file" accept="application/json,.json" data-catalog-import-file hidden>
    </form>
    <p role="status" data-catalog-storage></p>
    <div aria-live="polite" data-catalog-notice></div>
    <div data-catalog-list aria-live="polite"></div>
    <div class="catalog-bulk" role="region" ${attr('aria-label', link('bulkRegion'))} data-catalog-bulk hidden>
      <p class="catalog-bulk__count" data-catalog-bulk-count></p>
      <div class="catalog-bulk__actions" data-catalog-bulk-actions></div>
      <button class="btn btn--outline" type="button" data-catalog-bulk-clear>${label('bulkClear')}</button>
    </div>
    </div>
    <div data-catalog-detail-screen hidden>
      <div class="admin-module__toolbar"><button type="button" class="btn btn--outline" data-catalog-back>${label('backToList')}</button></div>
      <div data-catalog-detail></div>
    </div>
    </div>
    <dialog class="catalog-command-dialog" aria-labelledby="catalog-command-title">
      <form data-catalog-command>
        <h2 id="catalog-command-title"></h2>
        <p data-catalog-command-item></p>
        <p class="catalog-command-dialog__note" data-catalog-command-note hidden></p>
        ${field(label('reason'), selectMarkup({ name: 'reason', required: true }))}
        <div class="catalog-entry-actions">
          <button class="btn btn--outline" type="button" data-catalog-command-cancel>${text('common.actions.close')}</button>
          <button class="btn btn--dark" type="submit"></button>
        </div>
        <div data-catalog-command-error aria-live="polite"></div>
      </form>
    </dialog>
    <dialog class="catalog-command-dialog" aria-labelledby="catalog-revert-title" data-catalog-revert-dialog>
      <form data-catalog-revert-form>
        <h2 id="catalog-revert-title"></h2>
        <p data-catalog-revert-lead></p>
        <p class="catalog-command-dialog__note" data-catalog-revert-note hidden>${label('revertDiscard')}</p>
        <div class="catalog-entry-actions">
          <button class="btn btn--outline" type="button" data-catalog-revert-cancel>${text('common.actions.close')}</button>
          <button class="btn btn--dark" type="submit">${label('historyRevert')}</button>
        </div>
        <div data-catalog-revert-error aria-live="polite"></div>
      </form>
    </dialog>
    <dialog class="catalog-command-dialog catalog-bulk-dialog" aria-labelledby="catalog-bulk-title" data-catalog-bulk-dialog>
      <form data-catalog-bulk-form>
        <h2 id="catalog-bulk-title"></h2>
        <p data-catalog-bulk-lead></p>
        <ul class="catalog-bulk-dialog__names" data-catalog-bulk-names></ul>
        <p class="catalog-bulk-dialog__skipped" data-catalog-bulk-skipped></p>
        <label class="field" data-catalog-bulk-reason><span>${label('reason')}</span>${selectMarkup({ name: 'reason' })}</label>
        <div class="catalog-entry-actions">
          <button class="btn btn--outline" type="button" data-catalog-bulk-cancel>${text('common.actions.close')}</button>
          <button class="btn btn--dark" type="submit"></button>
        </div>
      </form>
    </dialog>
    <dialog class="catalog-command-dialog" aria-labelledby="catalog-import-title" data-catalog-import-dialog>
      <form method="dialog" data-catalog-import-choose>
        <h2 id="catalog-import-title">${label('importChoose')}</h2>
        <p data-catalog-import-lead></p>
        ${selectMarkup({ name: 'set', required: true, 'aria-labelledby': 'catalog-import-title' })}
        <div class="catalog-entry-actions">
          <button class="btn btn--outline" type="button" data-catalog-import-cancel>${text('common.actions.close')}</button>
          <button class="btn btn--dark" type="submit" value="add">${label('importAction')}</button>
        </div>
      </form>
    </dialog>
  </div></section>`;
  const filters = main.querySelector('[data-catalog-filter]');
  const list = main.querySelector('[data-catalog-list]');
  const storage = main.querySelector('[data-catalog-storage]');
  const browse = main.querySelector('[data-catalog-browse]');
  const detailScreen = main.querySelector('[data-catalog-detail-screen]');
  const back = main.querySelector('[data-catalog-back]');
  const detail = main.querySelector('[data-catalog-detail]');
  const creation = main.querySelector('[data-catalog-new]');
  const importButton = main.querySelector('[data-catalog-import]');
  const importFile = main.querySelector('[data-catalog-import-file]');
  const importDialog = main.querySelector('[data-catalog-import-dialog]');
  const advanced = main.querySelector('[data-catalog-advanced]');
  const advancedCount = advanced.querySelector('[data-catalog-advanced-count]');
  const bulkBar = main.querySelector('[data-catalog-bulk]');
  const bulkDialog = main.querySelector('[data-catalog-bulk-dialog]');
  const bulkForm = bulkDialog.querySelector('form');
  const bulkConfirm = bulkForm.querySelector('[type=submit]');
  const bulkCancel = bulkForm.querySelector('[data-catalog-bulk-cancel]');
  const notice = main.querySelector('[data-catalog-notice]');
  const panel = main.querySelector('[role=tabpanel]');
  const tabs = [...main.querySelectorAll('[data-catalog-kind]')];
  const dialog = main.querySelector('.catalog-command-dialog');
  const command = dialog.querySelector('form');
  const confirm = command.querySelector('[type=submit]');
  const cancel = command.querySelector('[data-catalog-command-cancel]');
  const commandError = command.querySelector('[data-catalog-command-error]');
  const revertDialog = main.querySelector('[data-catalog-revert-dialog]');
  const revertForm = revertDialog.querySelector('form');
  const revertConfirm = revertForm.querySelector('[type=submit]');
  const revertCancel = revertForm.querySelector('[data-catalog-revert-cancel]');
  const revertError = revertForm.querySelector('[data-catalog-revert-error]');
  let revertState = null, revertPending = false;
  const kindValue = () => filters.elements.kind.value;
  // Lỗi từ máy chủ mang khóa câu báo (để đổi ngôn ngữ tại chỗ); lỗi tại trình duyệt là chuỗi thường.
  const failure = error => {
    const copy = errorCopy(error, '');
    return `<p role="alert">${isMessage(copy) ? text(copy.key, copy.params) : e(copy)}</p>`;
  };
  const itemPath = (kind, id) => route + '/' + kind + '/' + encodeURIComponent(id);
  const initialStatus = initial.get('status');
  const initialPricing = initial.get('pricing');
  const initialTopic = initial.get('topic') ?? '';
  filters.elements.status.value = statuses.includes(initialStatus) ? initialStatus : '';
  filters.elements.pricing.value = canPrice(firstKind) && priceFilters.includes(initialPricing) ? initialPricing : '';
  filters.elements.q.value = (initial.get('q') || '').slice(0, 120);
  filters.elements.sort.value = sorts.includes(initial.get('sort')) ? initial.get('sort') : '';
  filters.elements.size.value = pageSizes.slice(1).map(String).includes(initial.get('size')) ? initial.get('size') : '';
  // Chủ đề từ liên kết: giữ tạm làm một lựa chọn cho tới khi máy chủ trả danh sách chủ đề.
  if (idPattern.test(initialTopic)) {
    filters.elements.topic.insertAdjacentHTML('beforeend', option(initialTopic, e(initialTopic), initialTopic));
  }
  filters.elements.mode.value = listModes.includes(initial.get('mode')) ? initial.get('mode') : '';
  filters.elements.collection.value = listCollections.includes(initial.get('collection')) ? initial.get('collection') : '';
  filters.elements.pending.checked = initial.get('pending') === '1';

  // Ô lọc theo loại: chủ đề (trừ tab Chủ đề), loại thiệp và bộ sưu tập (chỉ Bộ thiết kế), giá khi đang bán lẻ.
  // Ô ẩn bị tắt để không gửi lên máy chủ.
  function syncFilterFields(kind) {
    const shown = { topic: kind !== 'topic', mode: kind === 'set', collection: kind === 'set', pricing: canPrice(kind), pending: true };
    for (const node of advanced.querySelectorAll('[data-filter-field]')) {
      const visible = shown[node.dataset.filterField];
      const control = node.querySelector('select, input');
      node.hidden = !visible;
      control.disabled = !visible;
      if (visible) continue;
      if (control.type === 'checkbox') control.checked = false;
      else control.value = '';
    }
    syncAdvancedCount();
  }
  function activeAdvanced() {
    return advancedKeys.filter(key => {
      const control = filters.elements[key];
      return !control.disabled && (control.type === 'checkbox' ? control.checked : control.value !== '');
    }).length;
  }
  function syncAdvancedCount() {
    const count = activeAdvanced();
    advancedCount.hidden = !count;
    advancedCount.textContent = count ? String(count) : '';
  }
  syncFilterFields(firstKind);
  advanced.open = activeAdvanced() > 0;

  // Thanh thao tác hàng loạt: số mục đã chọn và số mục mỗi lệnh áp dụng được.
  const canPublishNow = () => canWrite && reasons.length > 0;
  function renderBulk() {
    const chosen = [...picked.values()];
    bulkBar.hidden = !chosen.length;
    if (!chosen.length) return;
    bulkBar.querySelector('[data-catalog-bulk-count]').innerHTML = label('bulkSelected', { count: chosen.length });
    const actions = bulkActions.filter(action => bulkCollection(action) ? canWrite && activeKind === 'set' : canPublishNow());
    bulkBar.querySelector('[data-catalog-bulk-actions]').innerHTML = actions.map(action => {
      const count = chosen.filter(item => bulkFits(item, action)).length;
      return `<button class="btn btn--outline" type="button" data-catalog-bulk-action="${action}"${count ? '' : ' disabled'}>${label(bulkLabels[action], { count })}</button>`;
    }).join('');
  }
  function syncPickPage() {
    const all = list.querySelector('[data-catalog-pick-page]');
    if (!all) return;
    const chosen = [...rows.keys()].filter(id => picked.has(id)).length;
    all.checked = chosen > 0 && chosen === rows.size;
    all.indeterminate = chosen > 0 && chosen < rows.size;
  }

  async function load(page = 1, pending = new Map()) {
    request?.abort();
    const active = request = new AbortController();
    list.setAttribute('aria-busy', 'true');
    const params = new URLSearchParams(new FormData(filters));
    for (const key of [...params.keys()]) if (!params.get(key)) params.delete(key);
    params.set('page', page);
    try {
      const result = await api.get(route + '?' + params, { signal: active.signal });
      if (active.signal.aborted) return;
      canWrite = result.storage.available;
      currentPage = result.pagination.page;
      if (globalThis.location?.pathname === '/admin/studio-catalog') {
        const url = new URL(location.href);
        if (currentPage > 1) url.searchParams.set('page', currentPage);
        else url.searchParams.delete('page');
        history.replaceState(history.state, '', url);
      }
      rows = new Map(result.items.map(item => [item.id, item]));
      // Mục đã chọn lấy số phiên bản mới nhất khi hiện lại trên trang.
      for (const item of result.items) if (picked.has(item.id)) picked.set(item.id, item);
      if (result.topics) {
        const select = filters.elements.topic;
        const current = select.value;
        select.innerHTML = option('', label('topicAll'), current) + result.topics.map(topic =>
          option(topic.id, label('topicOption', { name: localized(topic.name) || topic.id, count: topic.count }), current)).join('');
      }
      creation.hidden = !canWrite;
      importButton.hidden = !canWrite || kindValue() !== 'set';
      creation.innerHTML = label({ set: 'createTemplate', sticker: 'addSticker', resource: 'addResource', topic: 'addTopic' }[kindValue()]);
      storage.innerHTML = canWrite ? '' : label('unavailable');
      list.innerHTML = listMarkup(result.items, result.pagination, { canWrite, canPublish: canPublishNow(),
        sort: filters.elements.sort.value, size: filters.elements.size.value, picked });
      syncPickPage();
      renderBulk();
      for (const form of list.querySelectorAll('[data-catalog-price-form]')) {
        const edit = pending.get(form.dataset.catalogPriceForm);
        if (edit && rows.get(form.dataset.catalogPriceForm)?.revision === edit.revision) {
          form.elements.priceVnd.value = edit.value;
          form.querySelector('button').disabled = false;
        }
      }
      const thumbnails = list.querySelectorAll('.admin-catalog-thumb');
      const withArt = result.items.filter(hasThumbnail);
      thumbnails.forEach((host, index) => itemThumbnail(host, withArt[index], active.signal));
    } catch (error) {
      if (!active.signal.aborted) {
        rows.clear();
        list.innerHTML = failure(error) + `<button type="button" class="btn btn--outline" data-catalog-page="${page}">${text('common.actions.retry')}</button>`;
      }
    } finally {
      if (!active.signal.aborted) list.removeAttribute('aria-busy');
    }
  }

  const editForm = () => detail.querySelector('[data-catalog-edit]');
  const fieldValue = control => control.type === 'checkbox' || control.type === 'radio' ? control.checked : control.value;
  const trackedFields = form => [...form.elements].filter(control => control.name && !['FIELDSET', 'BUTTON'].includes(control.tagName));
  const changed = control => initialValues.has(control) && initialValues.get(control) !== fieldValue(control);
  const isDirty = () => {
    const form = editForm();
    return Boolean(form && canWrite && trackedFields(form).some(changed));
  };
  // Hỏi lại trước khi bỏ thay đổi chưa lưu (về danh sách, đổi loại, rời trang, thao tác làm tải lại mục).
  const confirmDiscard = () => !isDirty() || globalThis.confirm(t(link('discardConfirm')));

  function updateDirty() {
    const form = editForm();
    const bar = detail.querySelector('[data-catalog-detail-bar]');
    if (!form || !bar) return;
    const dirty = isDirty();
    // Bắt đầu sửa lại: bỏ câu báo của lần lưu trước.
    if (dirty && !bar.classList.contains('is-dirty')) bar.querySelector('[data-catalog-edit-status]').replaceChildren();
    bar.classList.toggle('is-dirty', dirty);
    bar.querySelector('[data-catalog-dirty-state]').innerHTML = label(dirty ? 'unsavedChanges' : selectedItem ? 'noChanges' : 'newItemState');
    bar.querySelector('[data-catalog-discard]').disabled = !dirty;
    if (selectedItem) bar.querySelector('[data-catalog-save]').disabled = !dirty;
    // Xuất bản khi có bản nháp mới, hoặc khi có thay đổi (lưu rồi xuất bản).
    const publish = bar.querySelector('[data-catalog-detail-command="publish"]');
    if (publish) publish.disabled = !dirty && !rowCommands(selectedItem).includes('publish');
    const fields = trackedFields(form);
    for (const panelNode of form.querySelectorAll('[data-catalog-detail-panel]')) {
      const dot = detail.querySelector(`#catalog-detail-tab-${panelNode.dataset.catalogDetailPanel} [data-tab-dirty]`);
      if (dot) dot.hidden = !fields.some(control => panelNode.contains(control) && changed(control));
    }
  }

  function discardChanges() {
    const form = editForm();
    if (!form) return;
    for (const control of trackedFields(form)) {
      if (!initialValues.has(control)) continue;
      if (control.type === 'checkbox' || control.type === 'radio') control.checked = initialValues.get(control);
      else control.value = initialValues.get(control);
    }
    const picker = detail.querySelector('[data-topic-picker]');
    if (picker) {
      picker.querySelector('[data-topic-input]').value = '';
      topicHint(picker, 'topicHelp');
      renderTopics(picker);
    }
    detail.querySelector('[data-catalog-edit-status]')?.replaceChildren();
    updateDirty();
  }

  function activateDetailTab(name, { focus = false } = {}) {
    const tab = detail.querySelector(`[data-catalog-detail-tab="${name}"]`);
    if (!tab) return;
    detailTab = name;
    for (const other of detail.querySelectorAll('[data-catalog-detail-tab]')) {
      const selected = other === tab;
      other.setAttribute('aria-selected', String(selected));
      other.tabIndex = selected ? 0 : -1;
    }
    for (const node of detail.querySelectorAll('[data-catalog-detail-panel]')) node.hidden = node.dataset.catalogDetailPanel !== name;
    // Tab Lịch sử dùng cả bề ngang (bảng nhiều cột), không cần khung xem trước.
    const layout = detail.querySelector('.catalog-detail-layout');
    if (layout) layout.dataset.tab = name;
    if (focus) tab.focus();
    if (name === 'history') historyLoader?.();
  }

  // Ô bắt buộc nằm ở tab đang ẩn: mở tab đó rồi mới báo lỗi, để admin thấy ô cần sửa.
  function validEdit(form) {
    if (form.checkValidity()) return true;
    const invalid = [...form.elements].find(control => control.willValidate && !control.checkValidity());
    const panelNode = invalid?.closest('[data-catalog-detail-panel]');
    if (panelNode) activateDetailTab(panelNode.dataset.catalogDetailPanel);
    invalid?.reportValidity();
    return false;
  }

  // Danh sách chủ đề cho ô gợi ý: đọc tab Chủ đề (100 mục mỗi trang) một lần cho cả phiên.
  function loadTopicChoices() {
    topicChoices ??= (async () => {
      const found = [];
      for (let page = 1; page <= 20; page += 1) {
        const result = await api.get(route + '?kind=topic&size=100&page=' + page, { signal: life.signal });
        found.push(...result.items.map(item => ({ id: item.id, name: item.draft.name })));
        if (page >= result.pagination.totalPages) break;
      }
      return found;
    })();
    topicChoices.catch(() => { topicChoices = null; });
    return topicChoices;
  }
  const topicName = id => {
    const found = topicList?.find(topic => topic.id === id);
    return (found && localized(found.name)) || id;
  };
  const pickedTopics = picker => {
    const value = picker.querySelector('[name=topics]').value;
    return value ? value.split(',') : [];
  };
  function topicHint(picker, key, warn = false) {
    const hint = picker.querySelector('[data-topic-hint]');
    hint.innerHTML = label(key);
    hint.dataset.warn = String(warn);
  }
  function renderTopics(picker) {
    const ids = pickedTopics(picker);
    picker.querySelector('[data-topic-chips]').innerHTML = ids.length ? ids.map(id => `<li class="catalog-topic-chip"><span title="${e(id)}">${
      e(topicName(id))}</span><button type="button" data-topic-remove="${e(id)}" ${attr('aria-label', link('topicRemove'), { name: topicName(id) })}>${
      icon('close', 14)}</button></li>`).join('') : `<li class="catalog-topic-chips__empty">${label('topicNone')}</li>`;
    const full = ids.length >= topicLimit;
    picker.querySelector('[data-topic-input]').disabled = full;
    picker.querySelector('[data-topic-add]').disabled = full;
    if (full) topicHint(picker, 'topicLimit');
    // Gợi ý chỉ gồm chủ đề chưa gắn.
    picker.querySelector('datalist').innerHTML = (topicList ?? []).filter(topic => !ids.includes(topic.id))
      .map(topic => `<option value="${e(topic.id)}">${e(localized(topic.name) || topic.id)}</option>`).join('');
  }
  // Nhận mã hoặc tên chủ đề (tiếng Việt/Anh). Chưa đọc được danh sách chủ đề thì nhận mã đúng định dạng.
  function addTopic(picker) {
    const field = picker.querySelector('[data-topic-input]');
    const raw = field.value.trim();
    if (!raw) return;
    const lower = raw.toLocaleLowerCase();
    const match = topicList?.find(topic => topic.id === raw ||
      Object.values(topic.name ?? {}).some(name => typeof name === 'string' && name.toLocaleLowerCase() === lower));
    const id = match?.id ?? (!topicList && idPattern.test(raw) ? raw : null);
    const ids = pickedTopics(picker);
    if (!id) return topicHint(picker, 'topicUnknown', true);
    if (ids.includes(id)) return topicHint(picker, 'topicExists', true);
    if (ids.length >= topicLimit) return topicHint(picker, 'topicLimit', true);
    picker.querySelector('[name=topics]').value = [...ids, id].join(',');
    field.value = '';
    topicHint(picker, 'topicHelp');
    renderTopics(picker);
    updateDirty();
    if (!field.disabled) field.focus();
  }
  function removeTopic(picker, id) {
    const ids = pickedTopics(picker);
    const index = ids.indexOf(id);
    if (index < 0) return;
    ids.splice(index, 1);
    picker.querySelector('[name=topics]').value = ids.join(',');
    topicHint(picker, 'topicHelp');
    renderTopics(picker);
    updateDirty();
    const chips = picker.querySelectorAll('[data-topic-remove]');
    (chips[Math.min(index, chips.length - 1)] ?? picker.querySelector('[data-topic-input]')).focus();
  }

  async function show(kind, item, tab = 'content') {
    selection?.abort();
    const active = selection = new AbortController();
    selectedItem = item;
    detailTab = tab;
    historyLoader = null;
    detail.innerHTML = editMarkup(kind, item, { canWrite, canPublish: canPublishNow(), tab });
    detailTab = detail.querySelector('[data-catalog-detail-tab][aria-selected=true]')?.dataset.catalogDetailTab ?? 'content';
    const form = editForm();
    for (const control of trackedFields(form)) initialValues.set(control, fieldValue(control));
    updateDirty();
    const picker = detail.querySelector('[data-topic-picker]');
    if (picker) {
      renderTopics(picker);
      void loadTopicChoices().then(found => {
        if (active.signal.aborted) return;
        topicList = found;
        renderTopics(picker);
      }, () => {});
    }
    const preview = detail.querySelector('[data-catalog-preview]');
    const asset = item?.draft.definition;
    // Khung xem trước chỉ có khi mục có thiết kế, ảnh sticker hoặc ảnh bìa.
    if (preview && item?.kind === 'set' && asset) {
      preview.classList.add('design-set__art');
      renderSetPreview(preview, { ...item.draft, id: item.id, revision: item.revision }, active.signal, asset.authored
        ? id => '/api' + itemPath(kind, item.id) + '/editor/assets/' + encodeURIComponent(id) : undefined);
    } else if (preview && asset?.stickerId) {
      // Sticker đã gỡ khỏi bộ có sẵn: không có gì để vẽ.
      const sticker = renderSticker(asset.stickerId);
      if (sticker) preview.append(sticker);
    } else if (preview && item?.kind === 'sticker' && asset?.type === 'image') {
      const src = '/api' + itemPath(kind, item.id) + '/media?revision=' + item.revision;
      preview.append(renderSticker(null, { previewDefinition: {
        ...asset, src, motion: asset.motion === 'none' ? null : asset.motion, defaultLoops: 'infinite',
      } }));
    }
    const draftOptions = detail.querySelector('#admin-catalog-drafts');
    if (draftOptions) {
      void api.get('/designs/designs?limit=100', { signal: active.signal }).then(result => {
        if (!active.signal.aborted) draftOptions.innerHTML = result.designs.map(draft => option(draft.id, e(draft.title))).join('');
      }).catch(() => {});
    }
    const history = detail.querySelector('[data-catalog-history]');
    if (!history) return;
    const historyFilter = detail.querySelector('[data-catalog-history-filter]');
    let historyRequest = null;
    async function loadHistory(page = 1) {
      historyRequest?.abort();
      const request = historyRequest = new AbortController();
      const signal = AbortSignal.any([active.signal, request.signal]);
      const params = new URLSearchParams({ page });
      for (const [key, value] of new FormData(historyFilter)) if (value) params.set(key, value);
      history.setAttribute('aria-busy', 'true');
      try {
        const result = await api.get(itemPath(kind, item.id) + '/history?' + params, { signal });
        if (signal.aborted) return;
        historyFilterOptions(historyFilter, result);
        history.innerHTML = historyMarkup(result, { item, canWrite, topicName });
      } catch (error) {
        if (!signal.aborted) history.innerHTML = failure(error);
      } finally {
        if (!signal.aborted) history.removeAttribute('aria-busy');
      }
    }
    historyFilter.addEventListener('change', () => void loadHistory(1), { signal: active.signal });
    history.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button?.dataset.historyPage) void loadHistory(Number(button.dataset.historyPage));
      else if (button?.dataset.historyDiff) {
        // Xem thay đổi: mở hàng chi tiết ngay dưới phiên bản.
        const open = button.getAttribute('aria-expanded') !== 'true';
        button.setAttribute('aria-expanded', String(open));
        history.querySelector('#' + button.getAttribute('aria-controls')).hidden = !open;
      } else if (button?.dataset.historyRevert) openRevert(item, Number(button.dataset.historyRevert), button);
    }, { signal: active.signal });
    history.addEventListener('submit', event => {
      const form = event.target.closest('[data-history-jump]');
      if (!form) return;
      event.preventDefault();
      const target = Number(form.elements.page.value);
      if (Number.isInteger(target) && target >= 1) void loadHistory(Math.min(target, Number(form.elements.page.max) || target));
    }, { signal: active.signal });
    // Lịch sử chỉ nạp khi mở tab Lịch sử.
    historyLoader = () => {
      if (history.dataset.loaded) return;
      history.dataset.loaded = 'true';
      void loadHistory();
    };
    if (detailTab === 'history') historyLoader();
  }

  function restoreDetailFocus(previous) {
    if (!previous) return;
    const previousForm = previous.closest('form');
    const formKey = previousForm?.getAttributeNames().find(name => name.startsWith('data-catalog-'));
    const replacement = formKey ? detail.querySelector(`form[${formKey}]`) : null;
    const equivalent = replacement && [...replacement.elements].find(field =>
      field.tagName === previous.tagName && field.name === previous.name &&
      (field.tagName !== 'BUTTON' || field.value === previous.value));
    const next = equivalent ?? detail.querySelector('[data-catalog-detail-heading]');
    const disclosure = next?.closest('details');
    if (disclosure) disclosure.open = true;
    next?.focus({ preventScroll: true });
  }

  function openRowCommand(button) {
    const item = rows.get(button.closest('[data-catalog-row]')?.dataset.catalogRow);
    const action = button.dataset.catalogRowAction;
    if (!canWrite || !item || !rowCommands(item).includes(action)) return;
    // Lệnh trong menu ba chấm: đóng menu, trả focus về nút ba chấm khi hộp thoại đóng.
    const menu = button.closest('.catalog-row-menu');
    if (menu) menu.open = false;
    openCommand(item, action, menu?.querySelector('summary') ?? button);
  }

  // Hộp xác nhận Xuất bản/Ẩn/Khôi phục (hỏi lý do), dùng cho menu ba chấm và thanh thao tác trang chi tiết.
  function openCommand(item, action, trigger, fromDetail = false) {
    rowAction = { item, action, trigger, fromDetail };
    const title = label('action.' + action);
    dialog.querySelector('h2').innerHTML = title;
    dialog.querySelector('[data-catalog-command-item]').textContent = localized(item.draft.name) || item.id;
    const note = dialog.querySelector('[data-catalog-command-note]');
    const saveFirst = fromDetail && isDirty();
    note.innerHTML = saveFirst ? label('saveBeforeCommand') : '';
    note.hidden = !saveFirst;
    command.elements.reason.innerHTML = option('', label('reason'), '') + choiceOptions(reasons, 'reason', '');
    commandError.replaceChildren();
    confirm.innerHTML = title;
    dialog.showModal();
    command.elements.reason.focus();
  }

  // Lệnh nhanh trong menu ba chấm: lưu bản nháp ngay, nhắc admin Xuất bản để trang chủ đổi theo.
  async function toggleCollection(button) {
    const item = rows.get(button.closest('[data-catalog-row]')?.dataset.catalogRow);
    if (!canWrite || !item || list.inert) return;
    const adding = button.dataset.catalogCollection === 'add';
    const menu = button.closest('.catalog-row-menu');
    if (menu) menu.open = false;
    const active = request;
    list.inert = true;
    notice.replaceChildren();
    try {
      await api.post(itemPath(item.kind, item.id), { expectedRevision: item.revision,
        collections: adding ? ['tet'] : [] }, { signal: life.signal });
      if (active.signal.aborted) return;
      // Báo sau khi danh sách tải lại, để nhãn trên hàng khớp với câu báo.
      await load(currentPage);
      if (life.signal.aborted) return;
      notice.innerHTML = `<p role="status">${text(adding ? 'admin.studioCatalog.collection.added' : 'admin.studioCatalog.collection.removed', { name: localized(item.draft.name) || item.id })}</p>`;
    } catch (error) {
      if (!active.signal.aborted) {
        notice.innerHTML = failure(error);
        if (error.status === 409) await load(currentPage);
      }
    } finally {
      list.inert = false;
      if (!life.signal.aborted) focusVisibleRow(item.id);
    }
  }

  function focusVisibleRow(id) {
    const row = [...list.querySelectorAll('[data-catalog-row]')].find(node => node.dataset.catalogRow === id);
    (row?.querySelector('[data-catalog-item]') ?? filters.elements.q).focus({ preventScroll: true });
  }

  function enterDetail(trigger, id) {
    browseOrigin = { trigger, id, scroll: globalThis.scrollY };
    browse.hidden = true;
    detailScreen.hidden = false;
  }

  function returnToBrowse(restoreFocus = false) {
    const origin = browseOrigin;
    browseOrigin = null;
    selection?.abort();
    selectedItem = null;
    detail.replaceChildren();
    detailScreen.hidden = true;
    browse.hidden = false;
    if (!restoreFocus || !origin) return;
    if (origin.trigger.isConnected) origin.trigger.focus({ preventScroll: true });
    else focusVisibleRow(origin.id);
    globalThis.scrollTo({ top: origin.scroll, behavior: 'instant' });
  }

  back.addEventListener('click', () => {
    if (confirmDiscard()) returnToBrowse(true);
  }, { signal: life.signal });
  globalThis.addEventListener('beforeunload', event => {
    if (!isDirty()) return;
    event.preventDefault();
    event.returnValue = true;
  }, { signal: life.signal });
  cancel.addEventListener('click', () => dialog.close(), { signal: life.signal });
  dialog.addEventListener('cancel', event => {
    if (actionPending) event.preventDefault();
  }, { signal: life.signal });
  dialog.addEventListener('close', () => {
    const trigger = rowAction?.trigger;
    rowAction = null;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, { signal: life.signal });
  command.addEventListener('submit', async event => {
    event.preventDefault();
    if (!rowAction || actionPending) return;
    const { item, action, fromDetail } = rowAction;
    const reason = command.elements.reason.value;
    if (fromDetail) return detailCommand(item, action, reason);
    actionPending = confirm.disabled = cancel.disabled = true;
    commandError.replaceChildren();
    notice.replaceChildren();
    try {
      await api.post(itemPath(item.kind, item.id) + '/' + action,
        { expectedRevision: item.revision, reason }, { signal: life.signal });
      if (life.signal.aborted) return;
      dialog.close();
      notice.innerHTML = `<p role="status">${text('adminLibrary.saved')}</p>`;
      if (selectedItem?.kind === item.kind && selectedItem.id === item.id)
        detail.querySelector('[data-catalog-edit-status]').innerHTML = label('rowRevisionChanged');
      await load(currentPage);
      if (!life.signal.aborted) focusVisibleRow(item.id);
    } catch (error) {
      if (life.signal.aborted) return;
      if (error.status === 409) {
        dialog.close();
        notice.innerHTML = failure(error);
        await load(currentPage);
        if (!life.signal.aborted) focusVisibleRow(item.id);
      } else commandError.innerHTML = failure(error);
    } finally {
      actionPending = confirm.disabled = cancel.disabled = false;
    }
  }, { signal: life.signal });

  // Khôi phục một phiên bản cũ thành bản nháp mới (không xuất bản). Thay đổi chưa lưu trên trang sẽ bị bỏ.
  function openRevert(item, revision, trigger) {
    if (!canWrite || revertDialog.open) return;
    revertState = { item, revision, trigger };
    revertForm.querySelector('h2').innerHTML = label('revertTitle', { revision });
    revertForm.querySelector('[data-catalog-revert-lead]').innerHTML = label('revertLead', { revision });
    revertForm.querySelector('[data-catalog-revert-note]').hidden = !isDirty();
    revertError.replaceChildren();
    revertDialog.showModal();
    revertConfirm.focus();
  }
  revertCancel.addEventListener('click', () => revertDialog.close(), { signal: life.signal });
  revertDialog.addEventListener('cancel', event => {
    if (revertPending) event.preventDefault();
  }, { signal: life.signal });
  revertDialog.addEventListener('close', () => {
    const trigger = revertState?.trigger;
    revertState = null;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, { signal: life.signal });
  revertForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!revertState || revertPending) return;
    const { item, revision } = revertState;
    const active = selection;
    revertPending = revertConfirm.disabled = revertCancel.disabled = true;
    revertError.replaceChildren();
    try {
      const { item: updated } = await api.post(itemPath(item.kind, item.id) + '/history/' + revision + '/revert',
        { expectedRevision: item.revision }, { signal: active.signal });
      if (active.signal.aborted) return;
      revertPending = false;
      revertState.trigger = null;
      revertDialog.close();
      await Promise.all([show(updated.kind, updated, 'history'), load(currentPage)]);
      if (selectedItem !== updated) return;
      detail.querySelector('[data-catalog-edit-status]').innerHTML = label('revertDone', { revision });
      detail.querySelector('[data-catalog-detail-tab="history"]')?.focus({ preventScroll: true });
    } catch (error) {
      if (active.signal.aborted) return;
      if (error.status === 409) {
        revertPending = false;
        revertDialog.close();
        detail.querySelector('[data-catalog-edit-status]').innerHTML = failure(error);
      } else revertError.innerHTML = failure(error);
    } finally {
      revertPending = revertConfirm.disabled = revertCancel.disabled = false;
    }
  }, { signal: life.signal });

  // Lệnh từ thanh thao tác trang chi tiết. Có thay đổi chưa lưu thì lưu bản nháp trước rồi mới chạy lệnh.
  async function detailCommand(item, action, reason) {
    const form = editForm();
    const output = () => detail.querySelector('[data-catalog-edit-status]');
    const active = selection;
    let current = item;
    if (isDirty() && !form.checkValidity()) {
      // Focus về ô cần sửa, không trả về nút đã mở hộp thoại.
      rowAction.trigger = null;
      dialog.close();
      validEdit(form);
      return;
    }
    actionPending = confirm.disabled = cancel.disabled = true;
    commandError.replaceChildren();
    try {
      if (isDirty()) ({ item: current } = await api.post(itemPath(item.kind, item.id), formInput(form, item.kind, item).input, { signal: active.signal }));
      if (active.signal.aborted) return;
      const { item: updated } = await api.post(itemPath(current.kind, current.id) + '/' + action,
        { expectedRevision: current.revision, reason }, { signal: active.signal });
      if (active.signal.aborted) return;
      actionPending = false;
      dialog.close();
      await Promise.all([show(updated.kind, updated, detailTab), load(currentPage)]);
      if (selectedItem !== updated) return;
      output().innerHTML = text('adminLibrary.saved');
      (detail.querySelector(`[data-catalog-detail-command="${action}"]:not(:disabled)`) ?? detail.querySelector('[data-catalog-detail-heading]')).focus({ preventScroll: true });
    } catch (error) {
      if (active.signal.aborted) return;
      // Đã lưu bản nháp nhưng lệnh không chạy được: hiện lại mục theo phiên bản vừa lưu rồi báo lỗi.
      if (current !== item) {
        actionPending = false;
        dialog.close();
        await show(current.kind, current, detailTab);
        output().innerHTML = failure(error);
      } else if (error.status === 409) {
        actionPending = false;
        dialog.close();
        output().innerHTML = failure(error);
      } else commandError.innerHTML = failure(error);
    } finally {
      actionPending = confirm.disabled = cancel.disabled = false;
    }
  }

  list.addEventListener('input', event => {
    const form = event.target.closest('[data-catalog-price-form]');
    if (form) form.querySelector('button').disabled = event.target.value === event.target.defaultValue;
  }, { signal: life.signal });
  list.addEventListener('submit', async event => {
    const form = event.target;
    if (form.matches('[data-catalog-jump]')) {
      event.preventDefault();
      const target = Number(form.elements.page.value);
      if (Number.isInteger(target) && target >= 1) void load(Math.min(target, Number(form.elements.page.max) || target));
      return;
    }
    if (!form.matches('[data-catalog-price-form]')) return;
    event.preventDefault();
    const item = rows.get(form.dataset.catalogPriceForm);
    if (!item || list.inert || !form.reportValidity()) return;
    const raw = form.elements.priceVnd.value;
    const pending = new Map();
    for (const other of list.querySelectorAll('[data-catalog-price-form]')) {
      if (other !== form && other.elements.priceVnd.value !== other.elements.priceVnd.defaultValue)
        pending.set(other.dataset.catalogPriceForm, { revision: rows.get(other.dataset.catalogPriceForm).revision, value: other.elements.priceVnd.value });
    }
    const active = request;
    list.inert = true;
    try {
      await api.post(itemPath(item.kind, item.id), { expectedRevision: item.revision, priceVnd: raw === '' ? null : Number(raw) }, { signal: life.signal });
      if (active.signal.aborted) return;
      notice.innerHTML = text('admin.studioResources.priceSaved', { name: localized(item.draft.name) });
      await load(currentPage, pending);
      list.inert = false;
      list.querySelector(`[data-catalog-price-form="${CSS.escape(item.id)}"] input`)?.focus({ preventScroll: true });
    } catch (error) {
      if (!active.signal.aborted) form.querySelector('[role=alert]').innerHTML = failure(error) + (error.status === 409 ?
        `<button type="button" class="btn btn--outline" data-catalog-page="${currentPage}">${text('common.actions.retry')}</button>` : '');
    } finally { list.inert = false; }
  }, { signal: life.signal });
  list.addEventListener('change', event => {
    const control = event.target;
    if (control.matches('[data-catalog-size]')) {
      filters.elements.size.value = control.value === '10' ? '' : control.value;
      applyFilters(1, { keepPicked: true });
      return;
    }
    if (control.matches('[data-catalog-pick-page]')) {
      for (const item of rows.values()) {
        if (control.checked) picked.set(item.id, item);
        else picked.delete(item.id);
      }
      for (const box of list.querySelectorAll('[data-catalog-pick]')) box.checked = control.checked;
    } else if (control.matches('[data-catalog-pick]')) {
      const item = rows.get(control.dataset.catalogPick);
      if (control.checked && item) picked.set(item.id, item);
      else picked.delete(control.dataset.catalogPick);
      syncPickPage();
    } else return;
    renderBulk();
  }, { signal: life.signal });

  // Sao chép mã mục; trình duyệt không cho dùng bộ nhớ tạm thì hiện mã để admin tự chọn.
  async function copyId(id, output = notice) {
    try {
      await globalThis.navigator.clipboard.writeText(id);
      output.innerHTML = `<p role="status">${label('copiedId', { id })}</p>`;
    } catch {
      output.innerHTML = `<p role="status">${label('copyIdManual', { id })}</p>`;
    }
  }

  function openBulk(action) {
    const chosen = [...picked.values()];
    const targets = chosen.filter(item => bulkFits(item, action));
    if (!targets.length || bulkDialog.open) return;
    bulkState = { action, targets, trigger: bulkBar.querySelector(`[data-catalog-bulk-action="${action}"]`) };
    const collection = bulkCollection(action);
    const title = collection ? text(action === 'collection-add' ? 'admin.studioCatalog.collection.add' : 'admin.studioCatalog.collection.remove')
      : label('action.' + action);
    bulkForm.querySelector('h2').innerHTML = title;
    bulkConfirm.innerHTML = title;
    bulkForm.querySelector('[data-catalog-bulk-lead]').innerHTML = label('bulkLead', { count: targets.length });
    const shown = targets.slice(0, 10).map(item => `<li>${e(localized(item.draft.name) || item.id)}</li>`).join('');
    bulkForm.querySelector('[data-catalog-bulk-names]').innerHTML = shown +
      (targets.length > 10 ? `<li>${label('bulkMore', { count: targets.length - 10 })}</li>` : '');
    const skipped = chosen.length - targets.length;
    const skippedNote = bulkForm.querySelector('[data-catalog-bulk-skipped]');
    skippedNote.innerHTML = skipped ? label('bulkSkipped', { count: skipped }) : '';
    skippedNote.hidden = !skipped;
    // Xuất bản, Ẩn, Khôi phục cần lý do như khi làm từng mục; bộ sưu tập chỉ đổi bản nháp.
    const reason = bulkForm.elements.reason;
    bulkForm.querySelector('[data-catalog-bulk-reason]').hidden = collection;
    reason.disabled = collection;
    reason.required = !collection;
    reason.innerHTML = option('', label('reason'), '') + choiceOptions(reasons, 'reason', '');
    bulkDialog.showModal();
    (collection ? bulkConfirm : reason).focus();
  }

  function bulkFailure(result) {
    return result.status === 409 ? label('bulkConflict') : text(result.messageKey ?? 'errors.server');
  }

  bulkCancel.addEventListener('click', () => bulkDialog.close(), { signal: life.signal });
  bulkDialog.addEventListener('cancel', event => {
    if (actionPending) event.preventDefault();
  }, { signal: life.signal });
  bulkDialog.addEventListener('close', () => {
    const trigger = bulkState?.trigger;
    if (!actionPending) bulkState = null;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, { signal: life.signal });
  bulkForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!bulkState || actionPending || !bulkForm.reportValidity()) return;
    const { action, targets } = bulkState;
    const reason = bulkForm.elements.reason.value;
    const kind = activeKind;
    actionPending = bulkConfirm.disabled = bulkCancel.disabled = true;
    notice.replaceChildren();
    const results = [];
    for (let start = 0; start < targets.length; start += bulkChunk) {
      const items = targets.slice(start, start + bulkChunk).map(item => ({ id: item.id, expectedRevision: item.revision }));
      try {
        const response = bulkCollection(action)
          ? await api.post(route + '/bulk-collection/' + kind, { items, collection: 'tet', add: action === 'collection-add' }, { signal: life.signal })
          : await api.post(route + '/bulk/' + kind + '/' + action, { items, reason }, { signal: life.signal });
        results.push(...response.results);
      } catch (error) {
        if (life.signal.aborted) return;
        // Lỗi cả lượt gửi: tính mọi mục trong lượt đó là chưa xử lý được.
        results.push(...items.map(({ id }) => ({ id, ok: false, status: error.status, messageKey: error.messageKey ?? null })));
      }
    }
    if (life.signal.aborted) return;
    actionPending = bulkConfirm.disabled = bulkCancel.disabled = false;
    bulkState = null;
    bulkDialog.close();
    const names = new Map(targets.map(item => [item.id, localized(item.draft.name) || item.id]));
    const done = results.filter(result => result.ok);
    const failed = results.filter(result => !result.ok);
    // Mục làm xong bỏ chọn; mục lỗi vẫn được chọn để admin thử lại sau khi tải lại danh sách.
    for (const result of done) picked.delete(result.id);
    notice.innerHTML = `${done.length ? `<p role="status">${label('bulkDone', { count: done.length })}</p>` : ''}${failed.length
      ? `<div role="alert"><p>${label('bulkFailed', { count: failed.length })}</p><ul>${failed.map(result =>
        `<li>${e(names.get(result.id) ?? result.id)}: ${bulkFailure(result)}</li>`).join('')}</ul></div>` : ''}`;
    await load(currentPage);
    if (!life.signal.aborted) (list.querySelector('[data-catalog-pick-page]') ?? filters.elements.q).focus({ preventScroll: true });
  }, { signal: life.signal });

  bulkBar.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.dataset.catalogBulkAction) openBulk(button.dataset.catalogBulkAction);
    else if (button?.hasAttribute('data-catalog-bulk-clear')) {
      picked.clear();
      for (const box of list.querySelectorAll('[data-catalog-pick], [data-catalog-pick-page]')) {
        box.checked = false;
        box.indeterminate = false;
      }
      renderBulk();
      (list.querySelector('[data-catalog-pick-page]') ?? filters.elements.q).focus({ preventScroll: true });
    }
  }, { signal: life.signal });

  // Menu ba chấm: chỉ mở một menu, đóng khi bấm ra ngoài hoặc nhấn Esc.
  const closeRowMenus = except => {
    for (const menu of list.querySelectorAll('.catalog-row-menu[open]')) if (menu !== except) menu.open = false;
  };
  list.addEventListener('toggle', event => {
    if (event.target.matches?.('.catalog-row-menu') && event.target.open) closeRowMenus(event.target);
  }, { capture: true, signal: life.signal });
  globalThis.document.addEventListener('click', event => {
    if (!event.target.closest?.('.catalog-row-menu')) closeRowMenus();
  }, { signal: life.signal });
  list.addEventListener('keydown', event => {
    const menu = event.target.closest?.('.catalog-row-menu[open]');
    if (event.key !== 'Escape' || !menu) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary').focus();
  }, { signal: life.signal });
  list.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (button?.dataset.catalogPage) return load(Number(button.dataset.catalogPage));
    if (button?.hasAttribute('data-catalog-sort')) {
      filters.elements.sort.value = button.dataset.catalogSort;
      applyFilters();
      return;
    }
    if (button?.dataset.catalogCopy) return copyId(button.dataset.catalogCopy);
    if (button?.dataset.catalogRowAction) return openRowCommand(button);
    if (button?.dataset.catalogCollection) return toggleCollection(button);
    if (!button?.dataset.catalogItem) return;
    const id = button.dataset.catalogItem;
    enterDetail(button, id);
    selection?.abort();
    const active = selection = new AbortController();
    const kind = kindValue();
    detail.setAttribute('aria-busy', 'true');
    detail.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    try {
      const { item } = await api.get(itemPath(kind, id), { signal: active.signal });
      if (!active.signal.aborted) {
        const rendered = show(kind, item);
        detail.querySelector('[data-catalog-detail-heading]')?.focus();
        await rendered;
      }
    } catch (error) {
      if (!active.signal.aborted) detail.innerHTML = failure(error);
    } finally {
      if (!life.signal.aborted) detail.removeAttribute('aria-busy');
    }
  }, { signal: life.signal });

  // Đổi bộ lọc thì bỏ các mục đã chọn; đổi cách xếp hay số dòng mỗi trang thì giữ.
  function applyFilters(page = 1, { keepPicked = false } = {}) {
    returnToBrowse();
    notice.replaceChildren();
    if (!keepPicked) picked.clear();
    syncAdvancedCount();
    if (globalThis.location?.pathname.replace(/\/+$/, '') === '/admin/studio-catalog') {
      const url = new URL(globalThis.location.href);
      url.searchParams.set('kind', activeKind);
      for (const key of urlKeys) {
        const control = filters.elements[key];
        const value = control.disabled ? '' : control.type === 'checkbox' ? (control.checked ? control.value : '') : control.value;
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      globalThis.history.replaceState(globalThis.history.state, '', url);
    }
    void load(page);
  }
  function activateKind(kind) {
    if (kind === activeKind) return true;
    if (!confirmDiscard()) {
      filters.elements.kind.value = activeKind;
      return false;
    }
    const values = { page: currentPage };
    for (const key of ['q', 'status', ...advancedKeys]) {
      const control = filters.elements[key];
      values[key] = control.type === 'checkbox' ? control.checked : control.value;
    }
    kindStates.set(activeKind, values);
    const state = kindStates.get(kind);
    activeKind = kind;
    creation.hidden = importButton.hidden = true;
    filters.elements.kind.value = kind;
    // Chủ đề mỗi loại khác nhau: danh sách chủ đề nạp lại theo tab.
    filters.elements.topic.innerHTML = option('', label('topicAll'), '') +
      (state?.topic ? option(state.topic, e(state.topic), state.topic) : '');
    for (const key of ['q', 'status', ...advancedKeys]) {
      const control = filters.elements[key];
      if (control.type === 'checkbox') control.checked = Boolean(state?.[key]);
      else control.value = state?.[key] ?? '';
    }
    syncFilterFields(kind);
    currentPage = state?.page ?? 1;
    panel.setAttribute('aria-labelledby', 'catalog-tab-' + kind);
    for (const tab of tabs) {
      const selected = tab.dataset.catalogKind === kind;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute('aria-selected', String(selected));
    }
    rows.clear();
    list.innerHTML = `<p role="status">${text('system.loading')}</p>`;
    applyFilters(currentPage);
    return true;
  }
  filters.addEventListener('submit', event => {
    event.preventDefault();
    applyFilters();
  }, { signal: life.signal });
  filters.elements.kind.addEventListener('change', () => activateKind(kindValue()), { signal: life.signal });
  filters.elements.status.addEventListener('change', () => filters.requestSubmit(), { signal: life.signal });
  for (const key of advancedKeys) filters.elements[key].addEventListener('change', () => filters.requestSubmit(), { signal: life.signal });
  advanced.querySelector('[data-catalog-filter-clear]').addEventListener('click', () => {
    for (const key of advancedKeys) {
      const control = filters.elements[key];
      if (control.type === 'checkbox') control.checked = false;
      else control.value = '';
    }
    filters.requestSubmit();
  }, { signal: life.signal });
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => {
      if (kindValue() !== tab.dataset.catalogKind) activateKind(tab.dataset.catalogKind);
    }, { signal: life.signal });
    tab.addEventListener('keydown', event => {
      const target = { ArrowLeft: (index - 1 + tabs.length) % tabs.length, ArrowRight: (index + 1) % tabs.length,
        Home: 0, End: tabs.length - 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      if (activateKind(tabs[target].dataset.catalogKind)) tabs[target].focus();
    }, { signal: life.signal });
  }
  // Nhập mẫu từ file JSON: file danh mục mẫu (nhiều bộ trong `sets`) thì hỏi bộ nào; máy chủ kiểm tra nội dung.
  function chooseImportSet(parsed) {
    if (!Array.isArray(parsed?.sets)) return Promise.resolve(parsed);
    const candidates = parsed.sets.filter(set => set?.definition?.authored === true);
    if (!candidates.length) return Promise.reject(new Error(t(link('importNoSet'))));
    if (candidates.length === 1) return Promise.resolve(candidates[0]);
    const form = importDialog.querySelector('form');
    importDialog.querySelector('[data-catalog-import-lead]').textContent = t(link('importChooseLead'), { count: candidates.length });
    form.elements.set.innerHTML = candidates.map((set, index) =>
      option(String(index), e(localized(set.name) || set.id || t(link('untitled'))) + (set.id ? ' · ' + e(set.id) : ''), '0')).join('');
    importDialog.returnValue = '';
    importDialog.showModal();
    form.elements.set.focus();
    return new Promise(resolve => importDialog.addEventListener('close', () =>
      resolve(importDialog.returnValue === 'add' ? candidates[Number(form.elements.set.value)] : null), { once: true }));
  }
  importDialog.querySelector('[data-catalog-import-cancel]').addEventListener('click', () => importDialog.close(), { signal: life.signal });
  importButton.addEventListener('click', () => importFile.click(), { signal: life.signal });
  importFile.addEventListener('change', async () => {
    const file = importFile.files[0];
    importFile.value = '';
    if (!file) return;
    notice.replaceChildren();
    try {
      if (file.size > 600_000) throw new Error(t(link('importTooLarge')));
      let parsed;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error(t(link('importInvalid')));
      }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(t('errors.catalog.importUnsupported'));
      const source = await chooseImportSet(parsed);
      if (!source || life.signal.aborted) return;
      importButton.disabled = true;
      const result = await api.post(route + '/import-set', { source }, { signal: life.signal });
      const entry = source.item ?? source;
      const name = localized(entry.draft?.name ?? entry.name) || entry.title || t(link('untitled'));
      // Báo mã khi file có mã bộ gốc: giữ được mã đó, hoặc máy chủ đã có nên cấp mã khác.
      const sourceId = typeof entry.id === 'string' ? entry.id : '';
      const idNote = result.keptId ? label('importKeptId', { id: result.id }) : sourceId ? label('importNewId', { id: sourceId }) : '';
      notice.innerHTML = `<p role="status">${label('importDone', { name })} ${idNote}
        <a href="${editDesignSetUrl(result.id)}" data-link>${label('editDesign')}</a></p>`;
      await load(1);
    } catch (error) {
      if (!life.signal.aborted) notice.innerHTML = failure(error);
    } finally {
      importButton.disabled = false;
      importButton.focus({ preventScroll: true });
    }
  }, { signal: life.signal });
  creation.addEventListener('click', () => {
    const kind = kindValue();
    if (kind === 'set') {
      // Hỏi thiệp chúc hay thiệp mời trước (cùng popup với phía người dùng), rồi mở Studio mẫu đúng loại.
      openCreateDialog(creation, null, { template: true });
      return;
    }
    if (uploadDestinations[kind]) {
      openCatalogUpload({ api, signal: life.signal, destinations: uploadDestinations[kind], getReasons: () => reasons,
        newItem: { fields: metadataFields(kind, null, { inUploadForm: true }), read: form => formInput(form, kind, null) },
        onSaved: () => { void load(currentPage); } });
      return;
    }
    enterDetail(creation);
    void show(kindValue(), null);
    detail.querySelector('input')?.focus();
  }, { signal: life.signal });

  main.addEventListener('click', event => {
    const trigger = event.target.closest('[data-catalog-upload]');
    if (!trigger || !canWrite || !confirmDiscard()) return;
    const kind = kindValue();
    const item = selectedItem;
    if (!item) return;
    const asset = trigger.dataset.catalogUpload;
    const destinations = [asset === 'audio' ? 'resource-audio' : kind + '-existing'];
    openCatalogUpload({ api, signal: life.signal, destinations, item, asset, getReasons: () => reasons,
      onSaved(saved) {
        void load(currentPage);
        if (item && selectedItem?.id === saved.id) void show(kind, saved, detailTab);
      } });
  }, { signal: life.signal });

  detail.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const picker = button.closest('[data-topic-picker]');
    if (button.dataset.catalogDetailTab) activateDetailTab(button.dataset.catalogDetailTab);
    else if (button.dataset.catalogCopy) void copyId(button.dataset.catalogCopy, detail.querySelector('[data-catalog-edit-status]') ?? notice);
    else if (picker && button.hasAttribute('data-topic-add')) addTopic(picker);
    else if (picker && button.dataset.topicRemove) removeTopic(picker, button.dataset.topicRemove);
    else if (button.hasAttribute('data-catalog-discard')) {
      discardChanges();
      detail.querySelector('[data-catalog-detail-heading]')?.focus({ preventScroll: true });
    } else if (button.dataset.catalogDetailCommand && selectedItem && commandsFor(selectedItem).includes(button.dataset.catalogDetailCommand))
      openCommand(selectedItem, button.dataset.catalogDetailCommand, button, true);
  }, { signal: life.signal });
  detail.addEventListener('keydown', event => {
    const tab = event.target.closest?.('[data-catalog-detail-tab]');
    if (tab) {
      const all = [...detail.querySelectorAll('[data-catalog-detail-tab]')];
      const index = all.indexOf(tab);
      const target = { ArrowLeft: (index - 1 + all.length) % all.length, ArrowRight: (index + 1) % all.length, Home: 0, End: all.length - 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      activateDetailTab(all[target].dataset.catalogDetailTab, { focus: true });
      return;
    }
    // Enter trong ô chủ đề thêm chủ đề, không gửi biểu mẫu.
    if (event.key === 'Enter' && event.target.matches?.('[data-topic-input]')) {
      event.preventDefault();
      addTopic(event.target.closest('[data-topic-picker]'));
    }
  }, { signal: life.signal });
  detail.addEventListener('input', event => {
    // Chọn một gợi ý trong danh sách chủ đề thì thêm ngay.
    if (event.target.matches?.('[data-topic-input]')) {
      if (event.inputType === 'insertReplacementText' || event.inputType === undefined) {
        const picker = event.target.closest('[data-topic-picker]');
        if (topicList?.some(topic => topic.id === event.target.value)) addTopic(picker);
      }
      return;
    }
    if (event.target.closest?.('[data-catalog-edit]')) updateDirty();
  }, { signal: life.signal });
  detail.addEventListener('change', event => {
    const mode = event.target.closest?.('[data-catalog-preview-mode]');
    if (mode) {
      const preview = detail.querySelector('[data-catalog-preview]');
      if (preview) preview.dataset.previewMode = mode.value;
      return;
    }
    if (event.target.closest?.('[data-catalog-edit]')) updateDirty();
  }, { signal: life.signal });

  detail.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('[data-catalog-edit], [data-catalog-import], [data-catalog-duplicate], [data-catalog-cover], [data-catalog-sticker-media]')) return;
    event.preventDefault();
    const editing = form.matches('[data-catalog-edit]');
    // Biểu mẫu chính kiểm tra tại đây để mở đúng tab có ô lỗi; thao tác tệp/thiết kế làm tải lại mục nên hỏi trước khi bỏ thay đổi.
    if (editing ? !validEdit(form) : !confirmDiscard()) return;
    const kind = kindValue();
    const output = detail.querySelector('[data-catalog-edit-status]');
    const formValues = Object.fromEntries(new FormData(form));
    const expectedRevision = selectedItem?.revision ?? 0;
    const active = selection;
    const submitter = event.submitter;
    const startedInDetail = detail.contains(document.activeElement);
    if (submitter) submitter.disabled = true;
    try {
      let id, input, action;
      if (form.matches('[data-catalog-import]')) {
        action = 'import';
        id = selectedItem.id;
        input = { expectedRevision, draftId: formValues.draftId };
      } else if (form.matches('[data-catalog-duplicate]')) {
        action = 'duplicate';
        id = formValues.id;
        input = { sourceId: selectedItem.id };
      } else if (form.matches('[data-catalog-cover]')) {
        action = 'cover';
        id = selectedItem.id;
        input = { expectedRevision, data: await asDataUrl(formValues.file), rights: rightsFromForm(formValues) };
      } else if (form.matches('[data-catalog-sticker-media]')) {
        action = 'media';
        id = selectedItem.id;
        input = { expectedRevision, motion: formValues.motion, data: await asDataUrl(formValues.file), rights: rightsFromForm(formValues) };
      } else ({ id, input } = formInput(form, kind, selectedItem));
      if (active.signal.aborted) return;
      const { item } = await api.post(itemPath(kind, id) + (action ? '/' + action : ''), input, { signal: active.signal });
      if (active.signal.aborted) return;
      const focused = detail.contains(document.activeElement) ? document.activeElement
        : startedInDetail && document.activeElement === document.body ? submitter : null;
      const page = selectedItem ? currentPage : 1;
      // Tên chủ đề vừa đổi hoặc chủ đề mới: nạp lại danh sách gợi ý ở lần mở sau.
      if (kind === 'topic') topicChoices = topicList = null;
      const renderDetail = show(kind, item, action === 'duplicate' ? 'content' : detailTab);
      restoreDetailFocus(focused);
      await Promise.all([renderDetail, load(page)]);
      if (selectedItem === item) detail.querySelector('[data-catalog-edit-status]').innerHTML = text('adminLibrary.saved');
    } catch (error) {
      if (!active.signal.aborted) output.innerHTML = failure(error);
    } finally {
      if (submitter && !active.signal.aborted) submitter.disabled = false;
    }
  }, { signal: life.signal });

  const ready = api.get('/auth/admin/capabilities', { signal: life.signal })
    .then(capabilities => { reasons = Array.isArray(capabilities.auditReasonCodes) ? capabilities.auditReasonCodes : []; })
    .catch(error => { if (!life.signal.aborted) storage.innerHTML = failure(error); })
    .then(() => { if (!life.signal.aborted) return load(Math.max(1, Number.parseInt(initial.get('page'), 10) || 1)); });
  return { ready, beforeLeave: confirmDiscard, dispose() { life.abort(); request?.abort(); selection?.abort(); } };
}
