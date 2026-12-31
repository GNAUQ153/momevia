import { closeCreateDialog, openCreateDialog } from '../../ui/create-dialog.js';

// Phiên đăng nhập chỉ quyết định admin có thêm lựa chọn tạo mẫu trong popup, nên không giữ nút lâu hơn mức này:
// API chậm (relay Hostinger chờ tới 45 giây) thì nút vẫn bấm được.
export const HOME_CREATE_WAIT_MS = 2000;

// Nút "Tạo thiệp của bạn" ở Hero và nút tạo thiệp sau demo mở popup chọn loại thiệp dùng chung.
export function mountHomeChoices(host, { open = openCreateDialog, close = closeCreateDialog, isAdmin = () => false, ready, wait = HOME_CREATE_WAIT_MS } = {}) {
  const lifetime = new AbortController();
  const triggers = host.querySelectorAll('[data-home-create], [data-home-create-after-demo]');
  for (const trigger of triggers) {
    trigger.addEventListener('click', event => {
      open(event.currentTarget, isAdmin() ? null : trigger.dataset.homeCreateSet ?? null);
    }, { signal: lifetime.signal });
  }
  const enable = () => {
    clearTimeout(timer);
    if (lifetime.signal.aborted) return;
    for (const trigger of triggers) trigger.disabled = false;
  };
  const timer = setTimeout(enable, wait);
  // Lỗi khi tải phiên cũng mở nút, không để nút bị khóa mãi.
  void Promise.resolve(ready).catch(() => {}).then(enable);
  return () => {
    clearTimeout(timer);
    lifetime.abort();
    close();
  };
}
