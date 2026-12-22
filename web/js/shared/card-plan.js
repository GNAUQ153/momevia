// Gói thiệp: giá, sức chứa người nhận và các tính năng bị khóa.
// Module dùng chung cho máy chủ, Card Studio và trang quản trị: không chạm DOM, mọi số tiền đều tính lại ở máy chủ.
import { CARD_CHOICES } from './card-studio/model.js';
import { cardStickerUses, studioStickerReference } from './card-studio/stickers/managed-stickers.js';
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
  // Các đợt sale do Admin lên lịch; giá sale tự áp dụng trong khung giờ của đợt.
  sales: Object.freeze([]),
});

// Link thanh toán payOS của mỗi đơn có hiệu lực trong số phút này; quá hạn, máy chủ đóng đơn chưa thanh toán.
export const CARD_PLAN_PAYMENT_MINUTES = 10;

export const CARD_PLAN_LIMITS = Object.freeze({
  minPrice: 1000,
  maxPrice: 10_000_000,
  maxRecipients: 1000,
  maxFreeSelf: 100,
  maxBlocks: 100,
  maxLocked: 500,
  maxSales: 50,
  maxSaleName: 60,
  maxSaleDays: 92,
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

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const saleKeys = ['id', 'name', 'basePriceVnd', 'addonPriceVnd', 'listBasePriceVnd', 'listAddonPriceVnd', 'startsAt', 'endsAt', 'createdAt'];

function instant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) throw new Error('cardPlan.error.sale');
  const time = Date.parse(value);
  if (!Number.isFinite(time)) throw new Error('cardPlan.error.sale');
  return new Date(time).toISOString();
}

/** Tên đợt sale hiển thị cho người mua: chữ thường, không ký tự điều khiển, tối đa 60 ký tự. */
export function cardPlanSaleName(value) {
  const name = typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  if (!name || [...name].length > CARD_PLAN_LIMITS.maxSaleName || /[\p{Cc}\p{Cf}<>]/u.test(name)) throw new Error('cardPlan.error.sale');
  return name;
}

/** Kiểm tra một đợt sale: giá nằm trong giới hạn, giờ kết thúc sau giờ bắt đầu và không dài quá 92 ngày. */
export function validateCardPlanSale(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !saleKeys.includes(key)))
    throw new Error('cardPlan.error.sale');
  if (typeof input.id !== 'string' || !uuidPattern.test(input.id)) throw new Error('cardPlan.error.sale');
  const price = value => {
    try { return wholeNumber(value, CARD_PLAN_LIMITS.minPrice, CARD_PLAN_LIMITS.maxPrice); }
    catch { throw new Error('cardPlan.error.sale'); }
  };
  const sale = {
    id: input.id, name: cardPlanSaleName(input.name),
    basePriceVnd: price(input.basePriceVnd), addonPriceVnd: price(input.addonPriceVnd),
    listBasePriceVnd: price(input.listBasePriceVnd), listAddonPriceVnd: price(input.listAddonPriceVnd),
    startsAt: instant(input.startsAt), endsAt: instant(input.endsAt), createdAt: instant(input.createdAt),
  };
  const length = Date.parse(sale.endsAt) - Date.parse(sale.startsAt);
  if (length <= 0 || length > CARD_PLAN_LIMITS.maxSaleDays * 86_400_000) throw new Error('cardPlan.error.sale');
  return sale;
}

function saleList(value) {
  if (!Array.isArray(value) || value.length > CARD_PLAN_LIMITS.maxSales) throw new Error('cardPlan.error.settings');
  const sales = value.map(validateCardPlanSale).sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
  // Hai đợt không được chồng giờ: tại mỗi thời điểm chỉ có tối đa một giá sale.
  for (let index = 1; index < sales.length; index++) {
    if (sales[index].id === sales[index - 1].id || sales[index].startsAt < sales[index - 1].endsAt) throw new Error('cardPlan.error.saleOverlap');
  }
  return sales;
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
    sales: saleList(value.sales),
  };
}

/** Đợt sale đang diễn ra tại thời điểm `now` (mili giây), hoặc null. */
export function cardPlanActiveSale(settings, now = Date.now()) {
  const at = new Date(now).toISOString();
  return (settings?.sales ?? []).find(sale => sale.startsAt <= at && at < sale.endsAt) ?? null;
}

/**
 * Giá đang áp dụng: trong đợt sale thì dùng giá sale (không bao giờ cao hơn giá thường), ngoài đợt dùng giá thường.
 * Trả `settings` đã thay giá để mọi chỗ tính tiền dùng chung, kèm `sale` là thông tin hiển thị cho người mua.
 */
export function cardPlanPricing(settings, now = Date.now()) {
  const active = cardPlanActiveSale(settings, now);
  const basePriceVnd = active ? Math.min(active.basePriceVnd, settings.basePriceVnd) : settings.basePriceVnd;
  const addonPriceVnd = active ? Math.min(active.addonPriceVnd, settings.addonPriceVnd) : settings.addonPriceVnd;
  const discounted = active && (basePriceVnd < settings.basePriceVnd || addonPriceVnd < settings.addonPriceVnd);
  const sale = discounted ? {
    id: active.id, name: active.name, startsAt: active.startsAt, endsAt: active.endsAt,
    basePriceVnd, addonPriceVnd, listBasePriceVnd: settings.basePriceVnd, listAddonPriceVnd: settings.addonPriceVnd,
    percent: basePriceVnd < settings.basePriceVnd ? discountPercent(basePriceVnd, settings.basePriceVnd)
      : discountPercent(addonPriceVnd, settings.addonPriceVnd),
  } : null;
  return { settings: { ...settings, basePriceVnd, addonPriceVnd }, sale };
}

export function discountPercent(price, list) {
  return list > price ? Math.round(100 * (list - price) / list) : 0;
}

// A paid card only benefits from extra recipients, even when the base price also drops.
export function saleOffer(sale, paid = false) {
  if (!sale) return null;
  const addon = paid || sale.basePriceVnd >= sale.listBasePriceVnd;
  const price = addon ? sale.addonPriceVnd : sale.basePriceVnd;
  const list = addon ? sale.listAddonPriceVnd : sale.listBasePriceVnd;
  return list > price ? { addon, price, list, percent: discountPercent(price, list) } : null;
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
