// Các test tự dựng server/fixture riêng, không nằm trong npm test hay bộ browser chính.
// CI chạy qua npm run test:standalone (scripts/quality/run-standalone-tests.mjs).
export const standaloneTests = [
  // Chia sẻ mạng xã hội: ảnh xem trước, mã QR, video và chặn phiên bản cũ.
  { file: 'tests/browser/gifts/social-share.mjs' },
  // Phiên làm việc: hết hạn, khôi phục bản nháp, mất mạng, đăng xuất lặp lại.
  { file: 'tests/integration/session-activity.mjs' },
  // Bản tạm của khách khi trình duyệt chặn IndexedDB.
  { file: 'tests/integration/runtime/guest-storage.mjs' },
  // Sticker lưu niệm: kích thước, vùng chạm và cử chỉ kéo.
  { file: 'tests/browser/card-studio/keepsake-stickers.mjs' },
  { file: 'tests/browser/card-studio/keepsake-gestures.mjs' },
  // Hộp thư hỗ trợ: người gửi, khách và admin trên giao diện; kho JSON phía server.
  { file: 'tests/browser/workspace/support-conversations.mjs' },
  { file: 'tests/integration/admin-qa/support-conversations.mjs' },
  { file: 'tests/integration/admin-qa/support-workflow.mjs' },
  // Kiểm duyệt thiệp: khóa, nhật ký, trạng thái người nhận (kho JSON).
  { file: 'tests/integration/admin-qa/moderation-store.mjs' },
  // Đăng nhập/đăng ký ở chế độ tối, đổi ngôn ngữ, đổi màu giao diện trong Studio.
  { file: 'tests/integration/auth/auth-dark-style.mjs' },
  // Trình đọc thiệp: một lượt đo ngắn và các tình huống xấu (chặn lưu trữ, mất mạng, ảnh hỏng, xoay màn hình).
  // Bản đo đầy đủ (WebKit + Chromium, nhiều mẫu) vẫn chạy tay khi cần số liệu hiệu năng.
  { file: 'tests/browser/gifts/adaptive-viewer.mjs', args: ['--browser=chromium', '--samples=1', '--read-ms=1000', '--cases=light'] },
  { file: 'tests/browser/gifts/adaptive-viewer.mjs', args: ['--browser=chromium', '--samples=1', '--read-ms=1000', '--adverse-only'] },
];
