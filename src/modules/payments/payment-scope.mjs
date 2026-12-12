// Cấu hình thanh toán payOS do máy chủ quyết định, không lấy từ body webhook hoặc trình duyệt.

/** Đủ khóa merchant payOS (không kiểm tra giá trị đúng sai; payOS SDK sẽ xác thực khi gọi). */
export function hasPayOsCredentials(env = process.env) {
  return [env.PAYOS_CLIENT_ID, env.PAYOS_API_KEY, env.PAYOS_CHECKSUM_KEY]
    .every(value => typeof value === 'string' && value.trim().length >= 8);
}

/**
 * Phạm vi giao dịch payOS: false là tiền thật, null là cấu hình không hợp lệ.
 * payOS không có sandbox riêng nên chỉ PAYMENT_ENV=production mới được xác minh và ghi nhận.
 */
export function payOsPaymentScope(env = process.env) {
  return env.PAYMENT_ENV === 'production' ? false : null;
}

/**
 * Cho phép tạo link payOS mới. Phải bật đủ cả ba cờ live; NODE_ENV=development
 * không bao giờ tự mở thanh toán thật. Đơn gói thiệp lưu cùng kho với Designs.
 */
export function payOsCheckoutEnabled(env = process.env) {
  return env.PAYMENT_ENABLED === 'true'
    && env.PAYMENT_ENV === 'production'
    && env.PAYMENT_LIVE_ENABLED === 'true'
    && env.IDENTITY_STORAGE === 'mysql'
    && env.DESIGNS_STORAGE === 'mysql'
    && hasPayOsCredentials(env);
}
