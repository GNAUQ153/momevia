// Content Security Policy dùng chung cho máy chủ Node (src/gateway/static.mjs) và Hostinger
// (deploy/hostinger/.htaccess). Test bắt hai nơi phải giống chuỗi ở đây.
// - Script, style và font chỉ từ chính trang (font đã tự host trong web/assets/fonts).
// - blob: cho ảnh/video xem trước từ camera, ghi âm và tệp tải xuống; data: cho ảnh nhúng.
// - Google Maps nhúng trong thiệp chỉ qua iframe www.google.com.
// - 'report-sample' không nới chính sách: chỉ để báo cáo vi phạm kèm 40 ký tự đầu của đoạn script/style bị chặn.
export const CSP_REPORT_PATH = '/api/designs/csp-report';

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'report-sample'",
  "style-src 'self' 'report-sample'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "frame-src https://www.google.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// Hostinger chạy chế độ chỉ báo cáo trước khi chặn thật; báo cáo gửi về Railway qua relay.
export const CONTENT_SECURITY_POLICY_REPORTING = `${CONTENT_SECURITY_POLICY}; report-uri ${CSP_REPORT_PATH}`;

// HSTS: chỉ tên miền chính, chưa includeSubDomains/preload để còn đường lùi.
export const STRICT_TRANSPORT_SECURITY = 'max-age=31536000';
