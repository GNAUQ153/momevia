import { cardStickerUses, REMOVED_STICKER_IDS, STICKER_IDS, stickerById, studioStickerMedia, studioStickerRef, studioStickerReference } from '../../../web/js/shared/card-studio/index.js';
import { cardResourceUses } from '../../../web/js/shared/card-studio/managed-resources.js';
import { stripLayerNames } from '../../../web/js/shared/card-studio/model.js';
import { retiredReferenceStickers } from '../../../web/js/shared/card-studio/reference-stickers.js';
import { REMOVED_STYLE_STICKER_THEMES } from '../../../web/js/shared/card-studio/stickers/style-illustrations.js';
import { isRetiredPrint } from '../../../web/js/shared/card-studio/media/paper-prints.js';
import { dataPath } from '../../shared/paths.mjs';
import { pageStudioItems, studioMatches } from '../../shared/studio-page.mjs';
import { createAdminAudit, createAdminAuditEvent, requireAdminAuditReason, requireAdminPermission } from '../admin-audit/index.mjs';
import { seedVersion, studioCatalogDefaults } from './defaults.mjs';
import { createStudioCatalogMedia } from './media.mjs';
import { setLayoutFromDraft } from './set-layout.mjs';
import { authoredSetDefinition, importedSet, setEditorView } from './set-editor.mjs';
import { serverText } from '../../shared/locale.mjs';
import { randomUUID } from 'node:crypto';
import { createSetAssets } from './set-assets.mjs';
import { hash } from '../designs/document-hash.mjs';
import { uuid } from '../designs/errors.mjs';
import { JsonStudioCatalog, MySqlStudioCatalog, studioCatalogMigration } from './repositories.mjs';
import { CATALOG_KINDS, CATALOG_RESOURCE_TYPES, catalogError, catalogKey, catalogKindHasPrice, catalogHistoryOptions, catalogListOptions, draftContent, requireCatalogBulk, requireCatalogBulkCollection, requireCatalogCommand, requireCatalogRevert, requireCatalogRevision } from './validation.mjs';

const actions = Object.freeze({ publish: 'published', hide: 'hidden', restore: 'restored' });
// "Xem thay đổi" trong lịch sử: so từng trường với phiên bản liền trước. Trường ngắn gửi kèm giá trị cũ/mới;
// thiết kế, ảnh bìa, âm thanh, mô tả, bản quyền chỉ báo là đã đổi.
const historyFields = ['name', 'description', 'topics', 'mode', 'order', 'priceVnd', 'collections', 'placements', 'resourceType',
  'definition', 'cover', 'audioSample', 'rights'];
const historyValues = new Set(['name', 'topics', 'mode', 'order', 'priceVnd', 'collections', 'placements']);
const stableJson = value => JSON.stringify(value ?? null);
function contentChanges(before, after) {
  if (!before) return null;
  return historyFields.filter(field => stableJson(before[field]) !== stableJson(after?.[field])).map(field =>
    historyValues.has(field) ? { field, before: before[field] ?? null, after: after?.[field] ?? null } : { field });
}
const groupNames = { set: 'sets', sticker: 'stickers', topic: 'topics', resource: 'resources' };
const statusOf = item => item.publishedRevision == null ? 'draft' : item.visible ? 'published' : 'hidden';
const adminContent = (kind, content) => content && catalogKindHasPrice(kind)
  ? { ...content, priceVnd: content.priceVnd ?? null } : content;
const adminView = item => ({ ...item, status: statusOf(item),
  draft: adminContent(item.kind, item.draft), published: adminContent(item.kind, item.published) });
// Bản nháp khác bản đang công bố (cùng cách so với nhãn "Có chỉnh sửa chưa công bố" trên danh sách Admin).
const hasPendingEdits = item => item.publishedRevision != null && item.revision !== item.publishedRevision &&
  JSON.stringify(adminContent(item.kind, item.draft)) !== JSON.stringify(adminContent(item.kind, item.published));
// Bộ lọc nâng cao (trừ chủ đề, vì ô chọn chủ đề đếm số mục theo các bộ lọc còn lại).
const listFilter = query => item => (!query.mode || item.draft.mode === query.mode) &&
  (!query.collection || (query.collection === 'none' ? !item.draft.collections?.length : item.draft.collections?.includes(query.collection))) &&
  (!query.pending || hasPendingEdits(item));
function pricingStatus(item) {
  if (!catalogKindHasPrice(item.kind)) return null;
  const price = item.draft.priceVnd;
  if (price == null) return 'unset';
  return price === 0 ? 'free' : 'priced';
}

// Mã sticker đã gỡ hẳn cũng không được dùng lại cho sticker mới.
const legacyStickerIds = new Set([...STICKER_IDS, ...REMOVED_STICKER_IDS]);
// Nền/hoa văn da đã gỡ: Admin không còn thấy hay quản lý, kể cả khi kho dữ liệu còn bản ghi cũ.
const retiredResource = item => item?.kind === 'resource' && ['pattern', 'background'].includes(item.draft?.resourceType) &&
  isRetiredPrint(item.draft?.definition?.token);
// Sticker Tết cũ và chủ đề Pixel art đã gỡ: bỏ qua cả khi kho dữ liệu còn bản ghi cũ.
const retiredStickerIds = new Set([...retiredReferenceStickers.map(sticker => sticker.id), ...REMOVED_STICKER_IDS]);
const retiredTopicIds = new Set(['cutout-lunar-new-year', ...REMOVED_STYLE_STICKER_THEMES]);
const retiredCatalogItem = item => retiredResource(item) ||
  (item?.kind === 'sticker' && retiredStickerIds.has(item.id)) ||
  (item?.kind === 'topic' && retiredTopicIds.has(item.id));
const compare = (a, b) => a.order - b.order || a.id.localeCompare(b.id);
const notFound = () => catalogError(404, 'STUDIO_CATALOG_NOT_FOUND');
const missingMigration = () => catalogError(503, 'STUDIO_CATALOG_MIGRATION_REQUIRED');

function publicView(item, revision = item.publishedRevision, content = item.published) {
  const { rights: _rights, priceVnd: _priceVnd, editorMutation: _mutation, cover, audioSample, definition, ...safe } = content;
  const { id, kind } = item;
  const art = kind === 'sticker' && definition?.type === 'image' ? {
    type: 'image', animated: definition.motion !== 'none',
    ref: studioStickerRef(id, revision, definition), thumbnail: studioStickerMedia(id, revision),
  } : definition;
  if (audioSample) safe.audioSample = { durationMs: audioSample.durationMs,
    src: '/api/designs/studio-catalog/resource-audio/' + encodeURIComponent(id) + '/' + revision };
  return { ...safe, definition: art, id, kind, revision, cover: cover ? {
    src: '/api/designs/studio-catalog/' + (kind === 'resource' ? 'resource-previews/' : 'set-covers/') + encodeURIComponent(item.id) + '/' + revision,
    width: cover.width, height: cover.height,
  } : null };
}

function auditState(item) {
  if (!item) return null;
  const state = { status: statusOf(item), revision: item.revision, publishedRevision: item.publishedRevision };
  if (catalogKindHasPrice(item.kind)) {
    state.priceVnd = item.draft.priceVnd ?? null;
    state.publishedPriceVnd = item.published?.priceVnd ?? null;
  }
  return state;
}

const copyName = name => ({ vi: name.vi.slice(0, 146) + ' (bản sao)', en: name.en.slice(0, 148) + ' (copy)' });

// Xếp theo lần cập nhật: mục mặc định chưa từng sửa (không có ngày) luôn nằm cuối.
function updatedOrder(sort, a, b) {
  if (!sort) return 0;
  const time = item => Date.parse(item.updatedAt) || 0;
  const [left, right] = [time(a), time(b)];
  if (!left || !right) return Number(!left) - Number(!right);
  return sort === 'updated-asc' ? left - right : right - left;
}

// Xếp theo tên hiển thị của ngôn ngữ admin đang dùng (so khớp kiểu từ điển, số theo giá trị).
function nameOrder(sort, locale) {
  if (!sort?.startsWith('name-')) return () => 0;
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  const name = item => item.draft.name?.[locale] || item.draft.name?.vi || item.id;
  return (a, b) => (sort === 'name-desc' ? -1 : 1) * collator.compare(name(a), name(b));
}

export function createStudioCatalog({
  mode = 'json', mysqlClient, adminAudit = createAdminAudit({ mode, mysqlClient }),
  filepath = dataPath('designs', 'studio-catalog.json'), mediaRoot = dataPath('designs', 'studio-catalog-media'), now = Date.now,
  // Tên hiển thị của admin theo mã tài khoản (chỉ tên, không email) cho cột Người thực hiện.
  actorNames = async () => new Map(),
} = {}) {
  if (!['json', 'mysql'].includes(mode) || (mode === 'mysql' && !mysqlClient))
    throw new TypeError('Invalid Studio catalog storage');
  const media = createStudioCatalogMedia(mediaRoot);
  const setAssets = createSetAssets(mediaRoot);
  const defaults = studioCatalogDefaults();
  const baseline = new Map(defaults.map(item => [catalogKey(item.kind, item.id), item]));
  const repository = mode === 'mysql' ? new MySqlStudioCatalog(mysqlClient) : new JsonStudioCatalog(filepath);
  // Older seeds may contain untranslated keys. Replace only the exact missing
  // translation, preserving administrator-provided names in either language.
  function repairSeedCopy(item, content) {
    const seed = baseline.get(catalogKey(item.kind, item.id));
    if (!content || !seed) return content;
    let keys;
    if (item.kind === 'sticker') keys = { name: 'cardStudio.sticker.' + item.id };
    else if (item.kind === 'set') keys = {
      name: 'cardStudio.template.' + item.id + '.name', description: 'cardStudio.template.' + item.id + '.note',
    };
    else if (item.kind === 'resource' && seed.draft.resourceType === 'effect')
      keys = { name: 'cardStudio.option.effect.' + seed.draft.definition.token };
    else return content;
    let result = content;
    for (const [field, key] of Object.entries(keys)) {
      for (const locale of ['vi', 'en']) {
        const translated = seed.draft[field]?.[locale];
        if (content[field]?.[locale] === key && translated && translated !== key) {
          result = { ...result, [field]: { ...result[field], [locale]: translated } };
        }
      }
    }
    return result;
  }
  function repairSeedItem(item) {
    return item && { ...item, draft: repairSeedCopy(item, item.draft), published: repairSeedCopy(item, item.published) };
  }
  let available = mode === 'json';
  if (mode === 'json') adminAudit.addSource(() => repository.auditEvents());
  const storage = () => ({ mode, available, migrationRequired: available ? null : studioCatalogMigration });
  async function ready(connection) {
    if (!available) available = await repository.ready(connection);
    return storage();
  }

  async function get(kind, id, connection) {
    const seed = baseline.get(catalogKey(kind, id));
    await ready(connection);
    const item = repairSeedItem((available ? await repository.item(kind, id, connection) : null) ?? seed ?? null);
    return retiredCatalogItem(item) ? null : item;
  }

  async function all(kind) {
    await ready();
    const items = new Map((kind ? defaults.filter(item => item.kind === kind) : defaults)
      .map(item => [catalogKey(item.kind, item.id), item]));
    if (available) for (const item of await repository.items(kind)) items.set(catalogKey(item.kind, item.id), repairSeedItem(item));
    return [...items.values()].filter(item => !retiredCatalogItem(item));
  }

  async function mutate(actor, kind, id, expectedRevision, change) {
    const key = catalogKey(kind, id);
    if (!(await ready()).available) throw missingMigration();
    return repository.transact(async tx => {
      const saved = await tx.item(kind, id);
      const seed = baseline.get(key);
      const current = repairSeedItem(saved ?? seed);
      if (retiredCatalogItem(current)) throw notFound();
      if ((current?.revision ?? 0) !== expectedRevision) throw catalogError(409, 'STUDIO_CATALOG_REVISION_CONFLICT');
      const { patch, action, reason } = await change(current, tx);
      const updatedAt = new Date(now()).toISOString();
      const next = { ...current, ...patch, kind, id, revision: expectedRevision + 1, updatedAt };
      const content = action === 'published' ? next.published : next.draft;
      const version = { revision: next.revision, action, actorId: actor.sub, at: updatedAt, content };
      const versions = !saved && seed ? [seedVersion(seed), version] : [version];
      const input = { actor, action: 'catalog.' + action, targetType: 'studio_' + kind, targetId: id, reason,
        before: auditState(current), after: auditState(next) };
      const auditEvent = tx.connection ? null : createAdminAuditEvent(input, { now });
      await tx.save(next, versions, auditEvent);
      if (tx.connection) await adminAudit.record(input, { connection: tx.connection });
      return adminView(next);
    });
  }

  // Lý do của từng phiên bản nằm ở nhật ký quản trị (cùng mục, cùng số phiên bản sau thao tác).
  // Chỉ đọc khoảng thời gian của trang đang xem; nhật ký ghi sau phiên bản vài mili giây nên nới thêm một phút.
  async function versionReasons(kind, id, items) {
    const reasons = new Map();
    const stamps = items.map(entry => entry.at).filter(Boolean).sort();
    if (!stamps.length) return reasons;
    const to = new Date(Date.parse(stamps.at(-1)) + 60_000).toISOString();
    try {
      for (let page = 1; page <= 20; page += 1) {
        const result = await adminAudit.query({ targetType: 'studio_' + kind, targetId: id, from: stamps[0], to, page: String(page) });
        for (const event of result.items) {
          const revision = event.after?.revision;
          if (event.reason && Number.isSafeInteger(revision) && !reasons.has(revision)) reasons.set(revision, event.reason);
        }
        if (page >= result.pagination.totalPages) break;
      }
    } catch {
      // Nhật ký chưa sẵn sàng: lịch sử vẫn hiện, chỉ thiếu lý do.
    }
    return reasons;
  }

  async function publishedVersion(kind, id, revision) {
    const storageKey = catalogKey(kind, id);
    requireCatalogRevision(revision);
    await ready();
    const saved = available ? await repository.version(kind, id, revision) : null;
    if (saved) return ['published', 'seed'].includes(saved.action) ? repairSeedCopy({ kind, id }, saved.content) : null;
    return revision === 1 ? baseline.get(storageKey)?.published ?? null : null;
  }

  return {
    ready,
    setAssets,
    // Mẫu mới bắt đầu từ trang trắng theo loại thiệp đã chọn.
    // sourceId: bộ admin chọn ở Khám phá ("Dùng bộ này"); mẫu mới dựng sẵn từ nội dung của bộ đó, bộ gốc giữ nguyên.
    async openSetEditor(actor, id, locale, allowNew, mode = 'greeting', sourceId = null) {
      requireAdminPermission(actor, 'content');
      if (!(await ready()).available) throw missingMigration();
      let item = await get('set', id);
      if (!item) {
        if (!allowNew) throw notFound();
        uuid(id, 'setId');
        const draft = { mode: mode === 'invitation' ? 'invitation' : 'greeting' };
        if (sourceId) {
          const source = await get('set', sourceId);
          const content = source?.published ?? source?.draft;
          if (!content?.definition) throw notFound();
          Object.assign(draft, { name: copyName(content.name), definition: content.definition });
        } else draft.name = Object.fromEntries(['vi', 'en'].map(lang => [lang, serverText(lang, 'admin.studioCatalog.untitled')]));
        item = { id, revision: 0, draft };
      }
      // Mẫu chưa lưu lần nào thì chưa có nội dung trên máy chủ: trình duyệt phải lưu trước khi xuất bản.
      return { design: setEditorView(item, locale), hasDefinition: item.revision > 0 && Boolean(item.draft.definition) };
    },
    // imported: tên, mô tả, chủ đề lấy từ file JSON khi Admin nhập mẫu (không nhận qua HTTP của Studio).
    async saveSetDesign(actor, id, input, locale = 'vi', imported = null) {
      requireAdminPermission(actor, 'content');
      const revision = requireCatalogRevision(input.expectedRevision);
      const mutationId = uuid(input.mutationId);
      const definition = authoredSetDefinition(input.document);
      const documentHash = hash(input.document);
      const current = await get('set', id);
      if (!current && revision !== 0) throw notFound();
      if (!current) uuid(id, 'setId');
      if (current?.revision === revision + 1 && current.draft.editorMutation === mutationId &&
          current.draft.name[locale] === input.title && hash(current.draft.definition) === hash(definition))
        return { savedRevision: current.revision, mutationId, documentHash };
      for (const ref of definition.assets) {
        const { meta } = await setAssets.read(ref.assetId);
        if (meta.mediaKind !== ref.kind) throw catalogError(422, 'STUDIO_CATALOG_INVALID_CONTENT');
      }
      const item = await mutate(actor, 'set', id, revision, async (row, tx) => {
        const previous = row?.draft.definition?.document;
        await this.requireSelectableStickers(previous, definition.document, tx.connection);
        await this.requireSelectableResources(previous, definition.document, tx.connection);
        const name = row ? { ...row.draft.name, [locale]: input.title } : imported?.name ?? { vi: input.title, en: input.title };
        const details = { name, mode: definition.document.mode };
        if (!row && imported?.description) details.description = imported.description;
        if (!row && imported?.topics) details.topics = imported.topics;
        const draft = draftContent('set', details, row?.draft, { definition });
        return { patch: { draft: { ...draft, editorMutation: mutationId }, visible: row?.visible ?? false,
          published: row?.published ?? null, publishedRevision: row?.publishedRevision ?? null },
          action: row ? 'updated' : 'created', reason: null };
      });
      return { savedRevision: item.revision, mutationId, documentHash };
    },
    // Admin nhập mẫu từ file JSON. Giữ mã bộ gốc nếu máy chủ chưa có bộ đó (trang chủ có thể trỏ tới mã này), không thì
    // tạo mã mới để không ghi đè mẫu đang có. Mẫu vào dạng bản nháp đang ẩn: Admin mở Studio kiểm tra rồi mới xuất bản.
    async importSetFile(actor, input, locale = 'vi') {
      requireAdminPermission(actor, 'content');
      if (!(await ready()).available) throw missingMigration();
      if (!input || Object.keys(input).some(key => key !== 'source')) throw catalogError(422, 'STUDIO_CATALOG_IMPORT_UNSUPPORTED');
      const imported = importedSet(input.source, locale);
      // Ảnh, nhạc tự tải lên chỉ có trong kho của máy chủ gốc; file JSON không mang theo tệp.
      let missing = 0;
      for (const ref of authoredSetDefinition(imported.document).assets) {
        try {
          await setAssets.read(ref.assetId);
        } catch (error) {
          if (error.status !== 404) throw error;
          missing++;
        }
      }
      if (missing) throw catalogError(422, 'STUDIO_CATALOG_IMPORT_MEDIA_MISSING', { items: String(missing) });
      let keptId = false;
      try {
        keptId = !(await get('set', uuid(imported.id, 'setId')));
      } catch (error) {
        if (error.status !== 422 && error.status !== 404) throw error;
      }
      const id = keptId ? imported.id : randomUUID();
      const title = imported.name?.[locale] ?? serverText(locale, 'admin.studioCatalog.untitled');
      const saved = await this.saveSetDesign(actor, id, { expectedRevision: 0, mutationId: randomUUID(), title,
        document: imported.document }, locale, { ...imported, name: imported.name ?? { vi: title, en: title } });
      return { id, keptId, revision: saved.savedRevision };
    },
    async seed() {
      if (!(await ready()).available) throw missingMigration();
      return repository.transact(tx => tx.seed(defaults));
    },
    async publicList({ kind } = {}) {
      catalogListOptions({ kind });
      const groups = Object.fromEntries(Object.values(groupNames).map(name => [name, []]));
      for (const item of await all(kind)) {
        if (item.visible && item.publishedRevision != null) groups[groupNames[item.kind]].push(publicView(item));
      }
      for (const list of Object.values(groups)) list.sort(compare);
      return groups;
    },
    async getPublished(kind, id) {
      const item = await get(kind, id);
      return item?.visible && item.publishedRevision != null ? publicView(item) : null;
    },
    async getPublishedVersion(kind, id, revision) {
      const content = await publishedVersion(kind, id, revision);
      return content ? publicView({ kind, id }, revision, content) : null;
    },
    // Dùng nội bộ cho thống kê mục được dùng nhiều nhất (không qua HTTP): nơi gọi tự kiểm quyền.
    async usageItems() {
      return all();
    },
    async overview(actor) {
      requireAdminPermission(actor, 'content');
      if (!(await ready()).available) return null;
      const result = Object.fromEntries(CATALOG_KINDS.map(kind => [kind,
        { total: 0, draft: 0, published: 0, hidden: 0, unset: catalogKindHasPrice(kind) ? 0 : null }]));
      for (const item of await all()) {
        const group = result[item.kind];
        group.total++;
        group[statusOf(item)]++;
        if (group.unset !== null && item.draft.priceVnd == null) group.unset++;
      }
      return result;
    },
    async adminList(actor, filters) {
      requireAdminPermission(actor, 'content');
      const query = catalogListOptions(filters);
      const searchable = item => [item.id, item.draft.name.vi, item.draft.name.en].join(' ');
      const narrowed = studioMatches((await all(query.kind)).filter(item => (!query.status || query.status === statusOf(item)) &&
        (!query.pricing || query.pricing === pricingStatus(item)) && listFilter(query)(item)), query.terms, searchable);
      const matches = query.topic ? narrowed.filter(item => item.draft.topics?.includes(query.topic)) : narrowed;
      // Ô lọc chủ đề: các chủ đề đang gắn trên mục cùng loại, kèm tên và số mục theo các bộ lọc còn lại.
      let topics;
      if (query.kind && query.kind !== 'topic') {
        const counts = new Map();
        for (const item of narrowed) for (const topic of item.draft.topics ?? []) counts.set(topic, (counts.get(topic) ?? 0) + 1);
        if (query.topic && !counts.has(query.topic)) counts.set(query.topic, 0);
        const names = new Map((await all('topic')).map(item => [item.id, item.draft.name]));
        topics = [...counts].map(([id, count]) => ({ id, name: names.get(id) ?? null, count }))
          .sort((a, b) => (a.name?.[query.locale] ?? a.id).localeCompare(b.name?.[query.locale] ?? b.id, query.locale));
      }
      // Tab loại tài nguyên: số đếm theo từng loại với cùng bộ lọc trạng thái, giá và từ khóa (chưa lọc loại).
      let typeCounts;
      if (query.kind === 'resource') {
        typeCounts = Object.fromEntries([['all', matches.length], ...CATALOG_RESOURCE_TYPES.map(type => [type, 0])]);
        for (const item of matches) if (Object.hasOwn(typeCounts, item.draft.resourceType)) typeCounts[item.draft.resourceType]++;
      }
      const byName = nameOrder(query.sort, query.locale);
      const items = matches.filter(item => !query.resourceType || item.kind === 'resource' && item.draft.resourceType === query.resourceType)
        .sort((a, b) => byName(a, b) || updatedOrder(query.sort, a, b) || compare({ ...a.draft, id: a.id }, { ...b.draft, id: b.id })).map(adminView);
      return { ...pageStudioItems(items, { page: query.page, terms: [], pageSize: query.pageSize }, searchable),
        ...(typeCounts ? { typeCounts } : {}), ...(topics ? { topics } : {}), storage: storage() };
    },
    // Nhiều mục theo mã trong một lần đọc danh mục (kiểm tra phụ thuộc hàng loạt); mã không tồn tại bị bỏ qua.
    async adminItems(actor, kind, ids) {
      requireAdminPermission(actor, 'content');
      const wanted = new Set(ids);
      return (await all(kind)).filter(item => wanted.has(item.id)).map(adminView);
    },
    async detail(actor, kind, id) {
      requireAdminPermission(actor, 'content');
      const item = await get(kind, id);
      if (!item) throw notFound();
      return { item: adminView(item), storage: storage() };
    },
    // Lịch sử phiên bản: mới nhất trước, kèm tên người thực hiện, lý do (từ nhật ký quản trị) và các trường đã đổi.
    async history(actor, kind, id, filters) {
      requireAdminPermission(actor, 'content');
      const query = catalogHistoryOptions(filters);
      const key = catalogKey(kind, id);
      if (!(await get(kind, id))) throw notFound();
      const saved = available ? await repository.versions(kind, id) : [];
      const seed = baseline.get(key);
      const versions = (!saved.length && seed ? [seedVersion(seed)] : saved)
        .map(entry => ({ ...entry, content: adminContent(kind, repairSeedCopy({ kind, id }, entry.content)) }));
      // So với phiên bản liền trước trên toàn bộ lịch sử, không theo bộ lọc.
      const changed = versions.map((entry, index) => ({ ...entry, changes: contentChanges(versions[index + 1]?.content, entry.content) }));
      const matches = changed.filter(entry => (!query.action || entry.action === query.action) && (!query.actor || entry.actorId === query.actor));
      const page = pageStudioItems(matches, { page: query.page, terms: [] });
      const actorIds = [...new Set(versions.map(entry => entry.actorId).filter(Boolean))];
      const names = await actorNames(actorIds).catch(() => new Map());
      const reasons = await versionReasons(kind, id, page.items);
      return {
        items: page.items.map(entry => ({ ...entry, actorName: names.get(entry.actorId) ?? null, reason: reasons.get(entry.revision) ?? null })),
        pagination: page.pagination,
        actors: actorIds.map(actorId => ({ id: actorId, name: names.get(actorId) ?? null })),
        actions: [...new Set(versions.map(entry => entry.action))],
      };
    },
    // Khôi phục một phiên bản cũ: nội dung phiên bản đó thành bản nháp mới; bản đang công bố giữ nguyên tới khi Xuất bản.
    async revert(actor, kind, id, revisionParam, input) {
      requireAdminPermission(actor, 'content');
      const { expectedRevision, revision } = requireCatalogRevert(input, revisionParam);
      const key = catalogKey(kind, id);
      const saved = available ? await repository.version(kind, id, revision) : null;
      const seed = baseline.get(key);
      const source = saved ?? (revision === 1 && seed ? seedVersion(seed) : null);
      if (!source?.content) throw notFound();
      return mutate(actor, kind, id, expectedRevision, current => {
        if (!current) throw notFound();
        if (revision >= current.revision) throw catalogError(409, 'STUDIO_CATALOG_REVISION_CONFLICT');
        const { editorMutation: _mutation, ...content } = repairSeedCopy({ kind, id }, source.content);
        // Loại tài nguyên không đổi được sau khi tạo.
        const draft = kind === 'resource' ? { ...content, resourceType: current.draft.resourceType } : content;
        return { patch: { draft }, action: 'reverted', reason: null };
      });
    },
    async save(actor, kind, id, input, internal = {}) {
      requireAdminPermission(actor, 'content');
      const expectedRevision = requireCatalogRevision(input.expectedRevision);
      if (kind === 'sticker' && expectedRevision === 0 && legacyStickerIds.has(id) && !baseline.has(catalogKey(kind, id)))
        throw catalogError(409, 'STUDIO_CATALOG_ID_RETIRED');
      return mutate(actor, kind, id, expectedRevision, current => ({
        patch: { draft: draftContent(kind, input, current?.draft, internal),
          visible: current?.visible ?? false, publishedRevision: current?.publishedRevision ?? null, published: current?.published ?? null },
        action: current ? 'updated' : 'created',
        reason: input.reason == null ? null : requireAdminAuditReason(input.reason),
      }));
    },
    async importSet(actor, id, expectedRevision, source) {
      requireAdminPermission(actor, 'content');
      const selected = new Set((await this.publicList({ kind: 'sticker' })).stickers.map(sticker => sticker.definition?.ref ?? sticker.id));
      const document = setLayoutFromDraft(source, selected);
      return mutate(actor, 'set', id, requireCatalogRevision(expectedRevision), current => {
        if (!current) throw notFound();
        return { patch: { draft: { ...current.draft, definition: { type: 'layout', document } } },
          action: 'updated', reason: null };
      });
    },
    async duplicateSet(actor, id, input) {
      requireAdminPermission(actor, 'content');
      const source = await get('set', input.sourceId);
      if (!source) throw notFound();
      const { definition, cover, rights, name, description, order, topics, mode, priceVnd = null } = source.draft;
      return this.save(actor, 'set', id, {
        expectedRevision: 0, rights, description, order, topics, mode, priceVnd,
        name: copyName(name),
      }, { definition, cover });
    },
    async uploadSetCover(actor, id, input, kind = 'set') {
      requireAdminPermission(actor, 'content');
      const revision = requireCatalogRevision(input.expectedRevision);
      const item = await get(kind, id);
      if (!item) throw notFound();
      if (item.revision !== revision) throw catalogError(409, 'STUDIO_CATALOG_REVISION_CONFLICT');
      const cover = await media.image(input.data, input.rights, 1200);
      return mutate(actor, kind, id, revision, current => {
        if (!current) throw notFound();
        return { patch: { draft: { ...current.draft, cover } }, action: 'updated', reason: null };
      });
    },
    async setCover(actor, id, revision, kind = 'set') {
      requireAdminPermission(actor, 'content');
      const item = await get(kind, id);
      if (!item || item.revision !== revision || !item.draft.cover) throw notFound();
      return media.read(item.draft.cover.hash);
    },
    async publicSetCover(id, revision, kind = 'set') {
      const content = await publishedVersion(kind, id, revision);
      if (!content?.cover) throw notFound();
      return media.read(content.cover.hash);
    },
    async uploadResourceAudio(actor, id, input) {
      requireAdminPermission(actor, 'content');
      const revision = requireCatalogRevision(input.expectedRevision);
      const item = await get('resource', id);
      if (!item) throw notFound();
      if (item.revision !== revision) throw catalogError(409, 'STUDIO_CATALOG_REVISION_CONFLICT');
      if (!['music', 'sfx'].includes(item.draft.resourceType)) throw catalogError(422, 'STUDIO_CATALOG_AUDIO_REQUIRED');
      const audioSample = await media.audio(input.data, input.rights);
      return mutate(actor, 'resource', id, revision, current => ({
        patch: { draft: { ...current.draft, audioSample } }, action: 'updated', reason: null,
      }));
    },
    async resourceAudio(actor, id, revision) {
      requireAdminPermission(actor, 'content');
      const item = await get('resource', id);
      if (item?.revision !== revision || !item.draft.audioSample) throw notFound();
      return media.read(item.draft.audioSample.hash, '.wav');
    },
    async publicResourceAudio(id, revision) {
      const content = await publishedVersion('resource', id, revision);
      if (!content?.audioSample) throw notFound();
      return media.read(content.audioSample.hash, '.wav');
    },
    async uploadSticker(actor, id, input) {
      requireAdminPermission(actor, 'content');
      const revision = requireCatalogRevision(input.expectedRevision);
      if (!['none', 'bob'].includes(input.motion)) throw catalogError(422, 'STUDIO_CATALOG_STICKER_MOTION');
      const { rights, ...image } = await media.image(input.data, input.rights, 512);
      const definition = { type: 'image', ...image, motion: input.motion };
      return mutate(actor, 'sticker', id, revision, current => {
        if (!current) throw notFound();
        return { patch: { draft: { ...current.draft, definition, rights } }, action: 'updated', reason: null };
      });
    },
    async stickerMedia(actor, id, revision) {
      requireAdminPermission(actor, 'content');
      const item = await get('sticker', id);
      if (!item || item.revision !== revision || item.draft.definition?.type !== 'image') throw notFound();
      return media.read(item.draft.definition.hash);
    },
    async publicStickerMedia(id, revision) {
      const content = await publishedVersion('sticker', id, revision);
      if (content?.definition?.type !== 'image') throw notFound();
      return media.read(content.definition.hash);
    },
    async requireSelectableStickers(previous, current, connection) {
      const existing = new Set(cardStickerUses(previous).map(({ key, ref }) => key + ':' + ref));
      const seen = new Map();
      for (const { key, ref, placement } of cardStickerUses(current)) {
        if (existing.has(key + ':' + ref)) continue;
        const id = studioStickerReference(ref)?.id ?? stickerById(ref)?.id;
        if (!id) throw catalogError(422, 'STUDIO_CATALOG_STICKER_UNAVAILABLE', { items: String(ref) });
        if (!seen.has(id)) seen.set(id, await get('sticker', id, connection));
        const row = seen.get(id);
        const variant = row?.published?.definition;
        if (!row?.visible || !row.published?.placements?.includes(placement) ||
            (variant?.type === 'image' && studioStickerRef(id, row.publishedRevision, variant) !== ref))
          throw catalogError(422, 'STUDIO_CATALOG_STICKER_UNAVAILABLE', { items: id });
        if (variant?.type !== 'image' && studioStickerReference(ref))
          throw catalogError(422, 'STUDIO_CATALOG_STICKER_UNAVAILABLE', { items: id });
      }
    },
    async requireSelectableResources(previous, current, connection) {
      const existing = new Map(cardResourceUses(previous).map(({ key, token }) => [key, token]));
      const seen = new Map();
      for (const { key, token, id } of cardResourceUses(current)) {
        if (!id || existing.get(key) === token) continue;
        if (!seen.has(id)) seen.set(id, await get('resource', id, connection));
        const resource = seen.get(id);
        if (resource && !resource.visible) throw catalogError(422, 'STUDIO_CATALOG_RESOURCE_UNAVAILABLE', { items: id });
      }
    },
    async command(actor, kind, id, command, input) {
      requireAdminPermission(actor, 'publish');
      if (!CATALOG_KINDS.includes(kind) || !Object.hasOwn(actions, command)) throw notFound();
      const expectedRevision = requireCatalogCommand(input);
      const reason = requireAdminAuditReason(input.reason);
      return mutate(actor, kind, id, expectedRevision, async (current, tx) => {
        if (!current) throw notFound();
        if (command === 'publish') {
          if (kind !== 'topic' && !current.draft.definition)
            throw catalogError(422, 'STUDIO_CATALOG_RENDERER_REQUIRED');
          if (kind === 'sticker' && current.draft.definition?.type === 'image' && !current.draft.rights)
            throw catalogError(422, 'STUDIO_CATALOG_RIGHTS_REQUIRED');
          // Gom đủ mọi chủ đề thiếu/ẩn để Admin sửa một lần.
          const missing = [];
          for (const topicId of current.draft.topics) {
            const topic = await tx.item('topic', topicId) ?? baseline.get(catalogKey('topic', topicId));
            if (!topic?.visible) missing.push(topicId);
          }
          if (missing.length) throw catalogError(422, 'STUDIO_CATALOG_TOPIC_UNAVAILABLE', { items: missing.join(', ') });
          const published = structuredClone(current.draft);
          if (kind === 'set' && published.definition?.document) stripLayerNames(published.definition.document);
          return { patch: { published, publishedRevision: expectedRevision + 1, visible: true }, action: actions[command], reason };
        }
        if (current.publishedRevision == null || current.visible === (command === 'restore'))
          throw catalogError(409, 'STUDIO_CATALOG_TRANSITION_CONFLICT');
        return { patch: { visible: command === 'restore' }, action: actions[command], reason };
      });
    },
    // Thao tác hàng loạt: chạy lần lượt đúng lệnh từng mục (kiểm tra phiên bản, ghi audit riêng từng mục).
    // Mục nào lỗi (đã bị người khác sửa, không đủ điều kiện...) thì ghi lại và chạy tiếp mục sau, không hoàn tác mục đã xong.
    async bulkCommand(actor, kind, command, input) {
      requireAdminPermission(actor, 'publish');
      if (!CATALOG_KINDS.includes(kind) || !Object.hasOwn(actions, command)) throw notFound();
      const { items, reason } = requireCatalogBulk(input);
      requireAdminAuditReason(reason);
      const results = [];
      for (const { id, expectedRevision } of items) {
        try {
          results.push({ id, ok: true, item: await this.command(actor, kind, id, command, { expectedRevision, reason }) });
        } catch (error) {
          if (!error?.status || error.status >= 500) console.error('[studio-catalog] bulk command failed', kind, id, command, error?.message);
          results.push({ id, ok: false, status: error?.status && error.status < 500 ? error.status : 500,
            code: error?.code ?? null, messageKey: error?.status && error.status < 500 ? error.messageKey ?? null : 'errors.server' });
        }
      }
      return { results };
    },
    // Đưa nhiều Bộ thiết kế vào hoặc bỏ khỏi bộ sưu tập: lưu bản nháp từng mẫu; mẫu đã đúng trạng thái thì bỏ qua.
    async bulkCollection(actor, kind, input) {
      requireAdminPermission(actor, 'content');
      if (kind !== 'set') throw notFound();
      const { items, collection, add } = requireCatalogBulkCollection(input);
      const results = [];
      for (const { id, expectedRevision } of items) {
        try {
          const current = await get(kind, id);
          if (!current) throw notFound();
          const collections = current.draft.collections ?? [];
          if (collections.includes(collection) === add) {
            results.push({ id, ok: true, unchanged: true, item: adminView(current) });
            continue;
          }
          const next = add ? [...collections, collection] : collections.filter(entry => entry !== collection);
          results.push({ id, ok: true, item: await this.save(actor, kind, id, { expectedRevision, collections: next }) });
        } catch (error) {
          if (!error?.status || error.status >= 500) console.error('[studio-catalog] bulk collection failed', kind, id, error?.message);
          results.push({ id, ok: false, status: error?.status && error.status < 500 ? error.status : 500,
            code: error?.code ?? null, messageKey: error?.status && error.status < 500 ? error.messageKey ?? null : 'errors.server' });
        }
      }
      return { results };
    },
  };
}
