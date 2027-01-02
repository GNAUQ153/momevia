import { validateCardDesign } from './model.js';
import { studioStickerReference } from './stickers/managed-stickers.js';
import { STICKER_IDS } from './stickers.js';
import { CARD_TEMPLATE_IDS, catalogTemplateRef } from './templates.js';

export * from './model.js';
export { cardStickerUses, studioStickerMedia, studioStickerRef, studioStickerReference, UPLOADED_STICKER } from './stickers/managed-stickers.js';
export { REMOVED_STICKER_IDS, STICKERS, STICKER_IDS, STICKER_THEMES, forgetRemovedStickers, stickerById } from './stickers.js';
export { DETAIL_PAGE_TEMPLATES, detailPageElements } from './layout/detail-pages.js';
export { CARD_TEMPLATES, CARD_TEMPLATE_IDS, applyCardTemplate, cardTemplate, catalogTemplateRef, createCardDesign, createCatalogCard, templateCopyKey } from './templates.js';

const knownStickerIds = new Set(STICKER_IDS);
const stickerIds = { has: id => knownStickerIds.has(id) || Boolean(studioStickerReference(id)) };
const compiledTemplateIds = new Set(CARD_TEMPLATE_IDS);
const templateIds = { has: id => compiledTemplateIds.has(id) || Boolean(catalogTemplateRef(id)) };

/** Kiểm tra cardStudio với thư viện sticker/mẫu hiện hành và danh sách ảnh và âm thanh đã khai báo của document. */
export function validateCardStudio(value, { assetIds = new Set(), audioIds = new Set(), videoIds = new Set(), musicIds = new Set(), path } = {}) {
  return validateCardDesign(value, { stickerIds, templateIds, assetIds, audioIds, videoIds, musicIds, path });
}
