// Quy tắc dùng mã giảm giá, áp cho cả lúc kiểm tra mã lẫn lúc ghi đơn (trong giao dịch đang khoá hàng mã).
import { localizedError } from '../../shared/http.mjs';

export const voucherError = (status, name, params) => localizedError(status, `cardPlan.voucher.error.${name}`, params);

/** Trạng thái hiển thị cho Admin. `used` là số đơn đang giữ hoặc đã dùng mã. */
export function voucherStatus(voucher, used, nowIso) {
  if (!voucher.enabled) return 'disabled';
  if (voucher.endsAt && nowIso >= voucher.endsAt) return 'ended';
  if (used >= voucher.quantity) return 'usedUp';
  return voucher.startsAt && nowIso < voucher.startsAt ? 'scheduled' : 'active';
}

/** Mã còn hiệu lực ở thời điểm `nowIso`. Mã tắt và mã không tồn tại báo giống nhau để không lộ mã đã tắt. */
export function requireActiveVoucher(voucher, nowIso, onSale = false) {
  if (!voucher?.enabled) throw voucherError(422, 'unknown');
  if (voucher.startsAt && nowIso < voucher.startsAt) throw voucherError(422, 'notStarted');
  if (voucher.endsAt && nowIso >= voucher.endsAt) throw voucherError(422, 'ended');
  if (onSale && !voucher.withSale) throw voucherError(422, 'sale');
  return voucher;
}

/** Còn lượt và tài khoản này chưa dùng mã. `use` đếm đơn trừ đơn đã đóng vì chưa thanh toán. */
export function requireVoucherUse(voucher, use) {
  if (use.settled) throw voucherError(409, 'used');
  if (use.held) throw voucherError(409, 'held');
  if (use.total >= voucher.quantity) throw voucherError(409, 'usedUp');
}
