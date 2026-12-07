// Gói thiệp: giá, sức chứa người nhận và các tính năng bị khóa.
// Module dùng chung cho máy chủ, Card Studio và trang quản trị: không chạm DOM, mọi số tiền đều tính lại ở máy chủ.
import { CARD_CHOICES } from './card-studio/model.js';
import { cardStickerUses, studioStickerReference } from './card-studio/managed-stickers.js';
import { stickerById } from './card-studio/stickers.js';

export const CARD_PLAN_DEFAULTS = Object.freeze({
  enabled: false,
  basePriceVnd: 19000,
  baseRecipients: 20,
  addonPriceVnd: 9000,
  addonRecipients: 10,
  freeSelfRecipients: 5,
  lockMusic: true,
  lockedStickers: Object.freeze([]),
  lockedEffects: Object.freeze([]),
});

export const CARD_PLAN_LIMITS = Object.freeze({
  minPrice: 1000,
  maxPrice: 10_000_000,
  maxRecipients: 1000,
  maxFreeSelf: 100,
  maxBlocks: 100,
  maxLocked: 500,
});

// Hiệu ứng mở thiệp có thể khóa: mọi lựa chọn trừ "không hiệu ứng".
export const CARD_PLAN_EFFECTS = Object.freeze(CARD_CHOICES.openEffect.filter(kind => kind !== 'none'));

const settingKeys = Object.keys(CARD_PLAN_DEFAULTS);
const idPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/;

function wholeNumber(value, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error('cardPlan.error.settings');
  return value;
}

function idList(value, allowed) {
  if (!Array.isArray(value) || value.length > CARD_PLAN_LIMITS.maxLocked) throw new Error('cardPlan.error.settings');
  const ids = [...new Set(value)];
  if (ids.some(id => typeof id !== 'string' || !idPattern.test(id) || (allowed && !allowed.includes(id))))
    throw new Error('cardPlan.error.settings');
  return ids.sort();
}

/** Kiểm tra và chuẩn hóa cấu hình gói do Admin gửi lên; thiếu khóa thì lấy mặc định. */
export function validateCardPlanSettings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !settingKeys.includes(key)))
    throw new Error('cardPlan.error.settings');
  const value = { ...CARD_PLAN_DEFAULTS, ...input };
  if (typeof value.enabled !== 'boolean' || typeof value.lockMusic !== 'boolean') throw new Error('cardPlan.error.settings');
  return {
    enabled: value.enabled,
    basePriceVnd: wholeNumber(value.basePriceVnd, CARD_PLAN_LIMITS.minPrice, CARD_PLAN_LIMITS.maxPrice),
    baseRecipients: wholeNumber(value.baseRecipients, 1, CARD_PLAN_LIMITS.maxRecipients),
    addonPriceVnd: wholeNumber(value.addonPriceVnd, CARD_PLAN_LIMITS.minPrice, CARD_PLAN_LIMITS.maxPrice),
    addonRecipients: wholeNumber(value.addonRecipients, 1, CARD_PLAN_LIMITS.maxRecipients),
    freeSelfRecipients: wholeNumber(value.freeSelfRecipients, 0, CARD_PLAN_LIMITS.maxFreeSelf),
    lockMusic: value.lockMusic,
    lockedStickers: idList(value.lockedStickers),
    lockedEffects: idList(value.lockedEffects, CARD_PLAN_EFFECTS),
  };
}

/** Mã ổn định của sticker: sticker thư viện dùng mã danh mục, sticker dựng sẵn dùng mã gốc. */
export function cardStickerKey(ref) {
  return studioStickerReference(ref)?.id ?? stickerById(ref)?.id ?? ref;
}

/** Thiệp có nhạc nền, đĩa nhạc hoặc khối nhạc trong trang chi tiết. */
export function cardMusicUsed(design) {
  if (!design) return false;
  if (design.music) return true;
  const record = design.items?.record;
  if (record && (record.trackId || record.assetId)) return true;
  return (design.details?.blocks ?? []).some(block => block.type === 'music' && !block.hidden && (block.trackId || block.assetId));
}

/**
 * Những tính năng bị khóa mà bản thiết kế đang dùng, cùng chế độ người nhận.
 * `needsPlan` đúng khi thiệp dùng ít nhất một tính năng khóa hoặc chế độ nhập danh sách.
 */
export function cardPlanUsage(document, settings = CARD_PLAN_DEFAULTS) {
  const design = document?.cardStudio;
  const lockedStickers = new Set(settings.lockedStickers);
  const stickers = design
    ? [...new Set(cardStickerUses(design).map(use => cardStickerKey(use.ref)))].filter(id => lockedStickers.has(id)).sort()
    : [];
  const effectKind = design?.openEffect?.kind;
  const effects = effectKind && settings.lockedEffects.includes(effectKind) ? [effectKind] : [];
  const music = Boolean(settings.lockMusic && cardMusicUsed(design));
  const mode = document?.personalization?.mode ?? 'manual';
  const listCount = mode === 'list' ? document.personalization.names?.length ?? 0 : 0;
  const lockedCount = stickers.length + effects.length + (music ? 1 : 0);
  return { stickers, effects, music, lockedCount, mode, listCount, needsPlan: lockedCount > 0 || mode === 'list' };
}

/** Số tiền của một đơn: gói cơ bản (nếu có) cộng số khối mua thêm. */
export function cardPlanOrderAmount(settings, { base, blocks }) {
  if (typeof base !== 'boolean' || !Number.isSafeInteger(blocks) || blocks < 0 || blocks > CARD_PLAN_LIMITS.maxBlocks || (!base && blocks < 1))
    throw new Error('cardPlan.error.order');
  return {
    amountVnd: (base ? settings.basePriceVnd : 0) + blocks * settings.addonPriceVnd,
    recipients: (base ? settings.baseRecipients : 0) + blocks * settings.addonRecipients,
  };
}

/**
 * Đơn cần mua để đủ `needed` lượt người nhận còn trống.
 * Thiệp chưa có gói luôn mua gói cơ bản trước; phần thiếu được làm tròn lên theo khối mua thêm.
 */
export function cardPlanQuote(settings, plan, needed = 0) {
  const paid = Boolean(plan?.paid);
  const remaining = paid ? Math.max(0, plan.capacity - plan.used) : 0;
  const base = !paid;
  const included = base ? settings.baseRecipients : 0;
  const missing = Math.max(0, needed - remaining - included);
  const blocks = Math.max(base ? 0 : 1, Math.ceil(missing / settings.addonRecipients));
  if (blocks > CARD_PLAN_LIMITS.maxBlocks) return null;
  const amount = cardPlanOrderAmount(settings, { base, blocks });
  if ((paid ? plan.capacity : 0) + amount.recipients > CARD_PLAN_LIMITS.maxRecipients) return null;
  return { base, blocks, ...amount };
}

/** Sức chứa hiển thị cho người gửi: số lượt đã dùng / tổng số lượt của gói. */
export function cardPlanView(plan) {
  if (!plan) return { paid: false, capacity: 0, used: 0, remaining: 0 };
  return { paid: Boolean(plan.paid), capacity: plan.capacity, used: plan.used, remaining: Math.max(0, plan.capacity - plan.used) };
}
