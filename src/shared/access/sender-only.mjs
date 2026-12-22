import { localizedError } from '../http.mjs';

/** Tài khoản quản trị chỉ soạn và xuất bản mẫu: từ chối thao tác dành cho người gửi (gửi thiệp, mua gói). */
export function requireSender(user, messageKey) {
  if (user?.role === 'admin') throw localizedError(403, messageKey);
}
