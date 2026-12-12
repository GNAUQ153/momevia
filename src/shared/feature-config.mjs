// Chưa chốt điều khoản thương mại: mặc định tắt gia hạn, không thay đổi hạn cũ.
export function giftRenewalDays(value) {
  if (value === undefined || value === '') return 0;
  if (!/^(0|[1-9]|[12][0-9]|30)$/.test(String(value)))
    throw new Error('GIFT_RENEWAL_DAYS phải là số nguyên từ 0 đến 30.');
  return Number(value);
}
