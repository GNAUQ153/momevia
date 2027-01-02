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

function metadataFields(kind, item, { inUploadForm = false } = {}) {
  const current = item?.draft ?? {};
  return `
    ${!item ? field(label('id'), input('id', '', idRules)) : ''}
    ${field(text('adminLibrary.nameVi'), input('nameVi', current.name?.vi, { required: true, maxlength: 160 }))}
    ${field(text('adminLibrary.nameEn'), input('nameEn', current.name?.en, { required: true, maxlength: 160 }))}
    ${inUploadForm ? `<details><summary>${label('additionalDetails')}</summary>` : ''}
    ${field(label('descriptionVi'), textarea('descriptionVi', current.description?.vi))}
    ${field(label('descriptionEn'), textarea('descriptionEn', current.description?.en))}
    ${field(label('order'), input('order', current.order ?? 1000, { required: true, type: 'number', min: 0, max: 100000 }))}
    ${canPrice(kind) ? `<label class="field"><span>${label('price')}</span>
      ${input('priceVnd', current.priceVnd, { type: 'number', inputmode: 'numeric', min: 0, max: 999999999,
        step: 1, 'aria-describedby': 'catalog-price-help' })}
      <small id="catalog-price-help">${label('priceHelp')}</small></label>` : ''}
    ${kind !== 'topic' ? field(label('topics'), input('topics', current.topics?.join(', '), { maxlength: 500 })) : ''}
    ${kind === 'set' ? field(text('catalog.cardType.label'),
      selectMarkup({ name: 'mode' }, ['greeting', 'invitation'].map(mode => option(mode, text('shell.nav.exploreMenu.' + mode), current.mode)).join(''))) : ''}
    ${kind === 'set' ? `<fieldset class="catalog-collection-field"><legend>${text('admin.studioCatalog.collection.legend')}</legend>
      <label><input type="checkbox" name="collections" value="tet" aria-describedby="catalog-collection-help" ${current.collections?.includes('tet') ? 'checked' : ''}>${text('admin.studioCatalog.collection.tet')}</label>
      <small id="catalog-collection-help">${text('admin.studioCatalog.collection.help')}</small></fieldset>` : ''}
    ${kind === 'sticker' ? `<fieldset><legend>${label('placements')}</legend>${placements.map(place =>
      `<label><input type="checkbox" name="placements" value="${place}" ${(current.placements ?? placements).includes(place) ? 'checked' : ''}>${label('place.' + place)}</label>`).join(' ')}</fieldset>` : ''}
    ${inUploadForm ? '</details>' : ''}
    ${kind === 'resource' ? field(label('resourceType'), selectMarkup({ name: 'resourceType', disabled: Boolean(item) }, `
      ${choiceOptions(resources, 'resource', current.resourceType)}`)) : ''}
    ${!inUploadForm && (kind === 'resource' || kind === 'sticker') ? rightsFields(current.rights) : ''}`;
}

function setOperations(item) {
  return `${editDesign(item)}<details><summary>${label('importSet')}</summary>
      <form data-catalog-import class="admin-filter-bar">
        ${field(label('sourceDraft'), input('draftId', '', { required: true, list: 'admin-catalog-drafts', maxlength: 36 }))}
        <datalist id="admin-catalog-drafts"></datalist>
        ${btn('submit', 'btn--outline', label('importSet'))}
      </form></details>
    <details><summary>${text('adminLibrary.duplicate')}</summary>
      <form data-catalog-duplicate class="admin-filter-bar">
        ${field(label('id'), input('id', '', idRules))}
        ${btn('submit', 'btn--outline', text('adminLibrary.duplicate'))}
      </form></details>
    <details><summary>${label('cover')}</summary>
      <form data-catalog-cover class="admin-filter-bar">${imageField()}${rightsFields(item.draft.cover?.rights)}
        ${btn('submit', 'btn--outline', label('uploadCover'))}
      </form></details>`;
}

function stickerOperations(item) {
  const motion = item.draft.definition?.motion ?? 'none';
  return `<details><summary>${label('uploadSticker')}</summary>
    <form data-catalog-sticker-media class="admin-filter-bar">${imageField()}${rightsFields(item.draft.rights)}
      ${field(label('motion'), selectMarkup({ name: 'motion' }, choiceOptions(['none', 'bob'], 'motion', motion)))}
      ${btn('submit', 'btn--outline', label('uploadSticker'))}
    </form>
  </details>`;
}

function editMarkup(kind, item, canWrite, reasons) {
  const commands = commandsFor(item);
  const coverPath = kind === 'resource' ? 'resource' : 'set';
  const coverAction = kind === 'resource' ? 'preview' : 'cover';
  return `<section class="finance-panel admin-detail-panel"><h2 tabindex="-1" data-catalog-detail-heading>${item ? e(localized(item.draft.name)) : label('new')}</h2>
    ${item ? `<p>${e(item.id)} · ${label('status.' + item.status)} · ${label('revision')} ${item.revision}
      ${item.publishedRevision == null ? '' : ` · ${label('effectiveRevision', { revision: item.publishedRevision })}`}
      ${hasNewDraft(item) ? ` · ${label('unpublishedEdits')}` : ''}</p>` : ''}
    ${item ? catalogPrices(item) : ''}
    ${item?.kind === 'set' ? `<p><a href="/admin/featured?q=${encodeURIComponent(item.id)}" data-link>${label('seeFeaturedSchedules')}</a></p>` : ''}
    ${item?.draft.cover && ['set', 'resource'].includes(kind) ? `<img class="admin-catalog-cover" src="/api${route}/${coverPath}/${encodeURIComponent(item.id)}/${coverAction}?revision=${item.revision}" alt="">` : ''}
    ${item?.kind === 'set' && item?.draft.definition ? `
      <div class="library-admin__inline-actions" role="group" ${attr('aria-label', 'adminLibrary.preview.title')}>
        <button class="btn btn--outline" type="button" data-catalog-preview-mode="desktop" aria-pressed="true">${label('desktop')}</button>
        <button class="btn btn--outline" type="button" data-catalog-preview-mode="mobile" aria-pressed="false">${label('mobile')}</button>
      </div>` : ''}
    <div class="admin-catalog-preview" data-catalog-preview data-preview-mode="desktop"></div>
    ${canWrite && item?.kind === 'resource' ? `<div class="library-admin__inline-actions">
      <button type="button" class="btn btn--outline" data-catalog-upload="image">${text('admin.studioResources.upload.previewAction')}</button>
      ${['music', 'sfx'].includes(item.draft.resourceType) ? `<button type="button" class="btn btn--outline" data-catalog-upload="audio">${text('admin.studioResources.upload.audioTitle')}</button>` : ''}
    </div>` : ''}
    <form data-catalog-edit>
      <fieldset class="admin-filter-grid" ${canWrite ? '' : 'disabled'}>${metadataFields(kind, item)}</fieldset>
      ${canWrite ? btn('submit', 'btn--dark', text('adminLibrary.save')) : ''}
    </form>
    ${canWrite && item?.kind === 'set' ? setOperations(item) : ''}
    ${canWrite && item?.kind === 'sticker' ? stickerOperations(item) : ''}
    ${canWrite && commands.length ? `<form data-catalog-action class="admin-filter-bar">
      ${field(label('reason'), selectMarkup({ required: true, name: 'reason' }, `<option value=""></option>${choiceOptions(reasons, 'reason', '')}`))}
      <div class="library-admin__inline-actions">${commands.map(action =>
        `<button class="btn btn--outline" type="submit" name="action" value="${action}">${label('action.' + action)}</button>`).join('')}</div>
    </form>` : ''}
    <p role="status" data-catalog-edit-status></p>
    ${item ? `<section><h3>${label('history')}</h3><div data-catalog-history aria-live="polite"></div></section>` : ''}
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

function historyMarkup(result, page, kind) {
  return `<ol>${result.items.map(version =>
    `<li>${label('revision')} ${version.revision} · ${label('event.' + version.action)} ·
      ${version.action === 'seed' ? label('builtIn') : date(version.at)}${version.actorId ? ' · ' + e(version.actorId) : ''}
      ${canPrice(kind) && version.content ? ` · ${catalogPrice(version.content.priceVnd)}` : ''}</li>`).join('')}</ol>
    ${result.pagination.totalPages > 1 ? `<nav class="pagination" ${attr('aria-label', 'designSets.pagination.label')}>
    <button class="btn btn--outline" type="button" data-history-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>${text('catalog.pagination.prev')}</button>
    <button class="btn btn--outline" type="button" data-history-page="${page + 1}" ${page === result.pagination.totalPages ? 'disabled' : ''}>${text('catalog.pagination.next')}</button>
    </nav>` : ''}`;
}

export function mountAdminStudioCatalog(main, { api, navigate, initialKind = 'set' }) {
  const life = new AbortController();
  let request, selection, reasons = [], canWrite = false, selectedItem = null;
  let rows = new Map(), currentPage = 1, rowAction = null, actionPending = false, browseOrigin = null;
  // Mục đã tích chọn (giữ qua các trang của cùng bộ lọc), và thao tác hàng loạt đang chờ xác nhận.
  const picked = new Map();
  let bulkState = null;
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
        ${field(label('reason'), selectMarkup({ name: 'reason', required: true }))}
        <div class="catalog-entry-actions">
          <button class="btn btn--outline" type="button" data-catalog-command-cancel>${text('common.actions.close')}</button>
          <button class="btn btn--dark" type="submit"></button>
        </div>
        <div data-catalog-command-error aria-live="polite"></div>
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
  if (new RegExp('^' + idRules.pattern + '$').test(initialTopic)) {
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

  async function show(kind, item) {
    selection?.abort();
    const active = selection = new AbortController();
    selectedItem = item;
    detail.innerHTML = editMarkup(kind, item, canWrite, reasons);
    const preview = detail.querySelector('[data-catalog-preview]');
    const asset = item?.draft.definition;
    if (item?.kind === 'set' && asset) {
      preview.classList.add('design-set__art');
      renderSetPreview(preview, { ...item.draft, id: item.id, revision: item.revision }, active.signal, asset.authored
        ? id => '/api' + itemPath(kind, item.id) + '/editor/assets/' + encodeURIComponent(id) : undefined);
    }
    if (asset?.stickerId) preview.append(renderSticker(asset.stickerId));
    else if (item?.kind === 'sticker' && asset?.type === 'image') {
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
    async function loadHistory(page = 1) {
      history.setAttribute('aria-busy', 'true');
      try {
        const result = await api.get(itemPath(kind, item.id) + '/history?page=' + page, { signal: active.signal });
        if (!active.signal.aborted) history.innerHTML = historyMarkup(result, result.pagination.page, kind);
      } catch (error) {
        if (!active.signal.aborted) history.innerHTML = failure(error);
      } finally {
        if (!active.signal.aborted) history.removeAttribute('aria-busy');
      }
    }
    history.addEventListener('click', event => {
      const button = event.target.closest('[data-history-page]');
      if (button) void loadHistory(Number(button.dataset.historyPage));
    }, { signal: active.signal });
    await loadHistory();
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
    rowAction = { item, action, trigger: menu?.querySelector('summary') ?? button };
    const title = label('action.' + action);
    dialog.querySelector('h2').innerHTML = title;
    dialog.querySelector('[data-catalog-command-item]').textContent = localized(item.draft.name) || item.id;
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

  back.addEventListener('click', () => returnToBrowse(true), { signal: life.signal });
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
    const { item, action } = rowAction;
    const reason = command.elements.reason.value;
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
  async function copyId(id) {
    try {
      await globalThis.navigator.clipboard.writeText(id);
      notice.innerHTML = `<p role="status">${label('copiedId', { id })}</p>`;
    } catch {
      notice.innerHTML = `<p role="status">${label('copyIdManual', { id })}</p>`;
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
    if (kind === activeKind) return;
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
      tabs[target].focus();
      if (kindValue() !== tabs[target].dataset.catalogKind) activateKind(tabs[target].dataset.catalogKind);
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
    if (!trigger || !canWrite) return;
    const kind = kindValue();
    const item = selectedItem;
    if (!item) return;
    const asset = trigger.dataset.catalogUpload;
    const destinations = [asset === 'audio' ? 'resource-audio' : kind + '-existing'];
    openCatalogUpload({ api, signal: life.signal, destinations, item, asset, getReasons: () => reasons,
      onSaved(saved) {
        void load(currentPage);
        if (item && selectedItem?.id === saved.id) void show(kind, saved);
      } });
  }, { signal: life.signal });

  detail.addEventListener('click', event => {
    const button = event.target.closest('[data-catalog-preview-mode]');
    if (!button) return;
    const preview = detail.querySelector('[data-catalog-preview]');
    preview.dataset.previewMode = button.dataset.catalogPreviewMode;
    for (const other of detail.querySelectorAll('[data-catalog-preview-mode]'))
      other.setAttribute('aria-pressed', String(other === button));
  }, { signal: life.signal });

  detail.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('[data-catalog-edit], [data-catalog-action], [data-catalog-import], [data-catalog-duplicate], [data-catalog-cover], [data-catalog-sticker-media]')) return;
    event.preventDefault();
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
      } else if (form.matches('[data-catalog-action]')) {
        action = event.submitter.value;
        id = selectedItem.id;
        input = { expectedRevision, reason: formValues.reason };
      } else ({ id, input } = formInput(form, kind, selectedItem));
      if (active.signal.aborted) return;
      const { item } = await api.post(itemPath(kind, id) + (action ? '/' + action : ''), input, { signal: active.signal });
      if (active.signal.aborted) return;
      const focused = detail.contains(document.activeElement) ? document.activeElement
        : startedInDetail && document.activeElement === document.body ? submitter : null;
      const page = selectedItem ? currentPage : 1;
      const renderDetail = show(kind, item);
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
  return { ready, dispose() { life.abort(); request?.abort(); selection?.abort(); } };
}
