const managedPattern = /^studio-sticker:([a-z0-9][a-z0-9_-]{0,79}):([1-9][0-9]{0,9}):([1-9][0-9]{0,2})x([1-9][0-9]{0,2}):(none|bob)$/;
export const UPLOADED_STICKER = 'uploaded-image';

// Thiệp cũ dùng khóa sticker. Các hình kèm thêm có khóa riêng, ổn định khi đổi lớp hoặc xóa hình khác.
export function isEnclosedSticker(key) {
  return typeof key === 'string' && /^sticker(?::[A-Za-z0-9_-]{1,64})?$/.test(key);
}

export function enclosedStickerKeys(items) {
  return Object.keys(items).filter(isEnclosedSticker).sort();
}

export function studioStickerRef(id, revision, { width, height, motion }) {
  return 'studio-sticker:' + id + ':' + revision + ':' + width + 'x' + height + ':' + motion;
}

export function studioStickerReference(ref) {
  const match = typeof ref === 'string' && managedPattern.exec(ref);
  if (!match) return null;
  const [, id, rev, w, h, effect] = match;
  const revision = Number(rev), width = Number(w), height = Number(h);
  if (revision > 0xFFFFFFFF || width > 512 || height > 512) return null;
  return { id, revision, width, height, motion: effect === 'none' ? null : effect };
}

export const studioStickerMedia = (id, revision) =>
  '/api/designs/studio-catalog/sticker-media/' + encodeURIComponent(id) + '/' + revision;

export function managedSticker(ref) {
  const parsed = studioStickerReference(ref);
  if (!parsed) return null;
  return { ...parsed, id: ref, stableId: parsed.id, defaultLoops: 'infinite', src: studioStickerMedia(parsed.id, parsed.revision) };
}

export function cardStickerUses(design) {
  if (!design) return [];
  const uses = [];
  const elements = (items, placement) => items.forEach(element => {
    if (element.type === 'sticker') uses.push({ key: placement + ':' + element.id, placement, ref: element.props.sticker });
  });
  elements(design.envelope.stickers, 'envelope');
  elements(design.card.elements, 'card');
  if (design.items.paper) elements(design.items.paper.card.elements, 'card');
  for (const page of design.pages ?? []) {
    if (page.card) elements(page.card.elements, 'card');
  }
  for (const key of enclosedStickerKeys(design.items)) {
    uses.push({ key: key === 'sticker' ? 'insert' : key, placement: 'insert', ref: design.items[key].stickerId });
  }
  for (const sticker of design.items.decor?.stickers ?? [])
    uses.push({ key: 'decor:' + sticker.id, placement: 'decor', ref: sticker.stickerId });
  return uses.filter(({ ref }) => ref !== UPLOADED_STICKER);
}
