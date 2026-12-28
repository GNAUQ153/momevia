// Top bộ thiết kế, sticker, tài nguyên và chủ đề được dùng nhiều nhất trong các thiệp đã gửi.
// Mỗi thiệp tính một lần cho mỗi mục (dùng 3 sticker giống nhau vẫn là một thiệp).
// Chủ đề không lưu trong thiệp: suy ra từ chủ đề gắn với bộ thiết kế mà thiệp dùng.
import { cardStickerUses, catalogTemplateRef, studioStickerReference } from '../../../web/js/shared/card-studio/index.js';
import { cardResourceUses } from '../../../web/js/shared/card-studio/managed-resources.js';

export const CATALOG_USAGE_KINDS = Object.freeze(['set', 'sticker', 'resource', 'topic']);
export const CATALOG_USAGE_LIMIT = 10;

const setIdOf = templateId => typeof templateId === 'string' && templateId
  ? catalogTemplateRef(templateId)?.id ?? (templateId.includes(':') ? null : templateId) : null;
const stickerIdOf = ref => typeof ref === 'string' && ref
  ? studioStickerReference(ref)?.id ?? (ref.includes(':') ? null : ref) : null;

// Các mục kho mà một thiết kế Card Studio dùng; thiết kế hỏng hoặc thiếu phần nào thì bỏ qua phần đó.
export function designCatalogUses(design) {
  const uses = { set: new Set(), sticker: new Set(), resource: new Set() };
  if (!design || typeof design !== 'object') return uses;
  const setId = setIdOf(design.templateId);
  if (setId) uses.set.add(setId);
  try {
    for (const { ref } of cardStickerUses(design)) {
      const id = stickerIdOf(ref);
      if (id) uses.sticker.add(id);
    }
  } catch { /* thiết kế cũ thiếu cấu trúc sticker */ }
  try {
    for (const { id } of cardResourceUses(design)) if (id) uses.resource.add(id);
  } catch { /* thiết kế cũ thiếu cấu trúc tài nguyên */ }
  return uses;
}

const itemName = item => (item.published ?? item.draft)?.name ?? null;
const itemTopics = item => (item.published ?? item.draft)?.topics ?? [];

// designs: danh sách thiết kế Card Studio của các thiệp đã gửi; items: toàn bộ mục trong kho (mọi loại).
export function rankCatalogUsage(designs, items, { limit = CATALOG_USAGE_LIMIT } = {}) {
  const catalog = new Map(items.map(item => [item.kind + ':' + item.id, item]));
  const counts = Object.fromEntries(CATALOG_USAGE_KINDS.map(kind => [kind, new Map()]));
  const bump = (kind, id) => counts[kind].set(id, (counts[kind].get(id) ?? 0) + 1);
  let total = 0;
  for (const design of designs) {
    total++;
    const uses = designCatalogUses(design);
    const topics = new Set();
    for (const kind of ['set', 'sticker', 'resource']) for (const id of uses[kind]) bump(kind, id);
    for (const id of uses.set) for (const topic of itemTopics(catalog.get('set:' + id) ?? {})) topics.add(topic);
    for (const topic of topics) bump('topic', topic);
  }
  const ranked = kind => [...counts[kind]]
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, limit)
    .map(([id, count]) => {
      const item = catalog.get(kind + ':' + id);
      return { id, count, name: item ? itemName(item) : null, ...(kind === 'resource' && item ? { resourceType: (item.published ?? item.draft).resourceType ?? null } : {}),
        removed: !item };
    });
  return { gifts: total, ...Object.fromEntries(CATALOG_USAGE_KINDS.map(kind => [kind, ranked(kind)])) };
}
