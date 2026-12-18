// Mã giảm giá Gói thiệp: chuẩn hoá mã và tính số tiền sau giảm.
// Dùng chung cho máy chủ, hộp thoại mua gói và trang quản trị; máy chủ luôn tính lại số tiền.
export const CARD_PLAN_VOUCHER_LIMITS = Object.freeze({
  minCode: 4,
  maxCode: 24,
  maxQuantity: 100_000,
  // Link payOS không tạo cho khoản quá nhỏ. payOS từ chối tạo link làm máy chủ tạm dừng bán gói,
  // nên đơn còn lại dưới mức này được miễn phí luôn.
  minPayableVnd: 2000,
});

const codePattern = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

/** Mã người dùng gõ: bỏ khoảng trắng, đổi sang chữ hoa. Trả null khi không phải mã hợp lệ. */
export function normalizeVoucherCode(value) {
  if (typeof value !== 'string' || value.length > 60) return null;
  const code = value.replace(/\s+/g, '').toUpperCase();
  return code.length >= CARD_PLAN_VOUCHER_LIMITS.minCode && code.length <= CARD_PLAN_VOUCHER_LIMITS.maxCode && codePattern.test(code) ? code : null;
}

/** Số tiền phải trả và phần được giảm của một đơn `listVnd` khi dùng mã giảm `percent` phần trăm. */
export function voucherAmount(listVnd, percent) {
  if (!Number.isSafeInteger(listVnd) || listVnd < 0 || !Number.isSafeInteger(percent) || percent < 1 || percent > 100)
    throw new Error('cardPlan.voucher.error.settings');
  const rest = listVnd - Math.floor((listVnd * percent) / 100);
  const amountVnd = rest < CARD_PLAN_VOUCHER_LIMITS.minPayableVnd ? 0 : rest;
  return { amountVnd, discountVnd: listVnd - amountVnd };
}
