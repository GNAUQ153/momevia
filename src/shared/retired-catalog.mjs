import { HttpError } from './http.mjs';

// Kho mẫu đã gỡ (Card Studio thay thế). Các luồng cũ còn gọi tra mẫu - mua mẫu, quyền mẫu, quà từ mẫu -
// nhận lỗi 410 rõ ràng thay vì đọc dữ liệu mẫu không còn tồn tại.
export const retiredCatalog = Object.freeze({
  async getTemplate() {
    throw new HttpError(410, 'Kho mẫu đã ngừng. Hãy tạo thiết kế mới bằng Card Studio.');
  },
});
