// Lỗi tải mô-đun động (chunk JS): thường do vừa phát hành bản mới (tab mở từ trước, hoặc đúng lúc
// đang giải nén bản mới lên Hostinger) hoặc mạng chập chờn. Thông điệp khác nhau theo trình duyệt:
// Chrome "Failed to fetch dynamically imported module", Safari "Importing a module script failed",
// Firefox "error loading dynamically imported module".
const MODULE_ERROR = /dynamically imported module|Importing a module script failed|Failed to load module script/i;
const RELOAD_KEY = 'momevia:module-reload';
const RELOAD_WINDOW = 60_000;

export function isModuleLoadError(error) {
  return error instanceof TypeError && MODULE_ERROR.test(error.message || '');
}

// Tải lại trang tối đa một lần mỗi phút để lấy bản mới nhất; trả false nếu vừa thử (tránh vòng lặp).
export function reloadAfterModuleError({ storage, now = Date.now(),
  reload = () => globalThis.location.reload() } = {}) {
  try {
    if (storage === undefined) storage = globalThis.sessionStorage;
    const last = Number(storage.getItem(RELOAD_KEY));
    if (last && now - last >= 0 && now - last < RELOAD_WINDOW) return false;
    storage.setItem(RELOAD_KEY, String(now));
  } catch {
    // Không ghi được sessionStorage thì không tự tải lại, tránh lặp vô hạn.
    return false;
  }
  reload();
  return true;
}
