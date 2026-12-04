import { validateCardDesign } from './model.js';
import { STICKER_IDS } from './stickers.js';
import { CARD_TEMPLATE_IDS } from './templates.js';

export * from './model.js';
export { STICKERS, STICKER_IDS, STICKER_THEMES, stickerById } from './stickers.js';
export { DETAIL_PAGE_TEMPLATES, detailPageElements } from './detail-pages.js';
export { CARD_TEMPLATES, CARD_TEMPLATE_IDS, applyCardTemplate, cardTemplate, createCardDesign, templateCopyKey } from './templates.js';

const stickerIds = new Set(STICKER_IDS);
const templateIds = new Set(CARD_TEMPLATE_IDS);

/** Kiểm tra cardStudio với thư viện sticker/mẫu hiện hành và danh sách ảnh và âm thanh đã khai báo của document. */
export function validateCardStudio(value, { assetIds = new Set(), audioIds = new Set(), videoIds = new Set(), musicIds = new Set(), path } = {}) {
  return validateCardDesign(value, { stickerIds, templateIds, assetIds, audioIds, videoIds, musicIds, path });
}
