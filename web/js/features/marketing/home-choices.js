import { closeCreateDialog, openCreateDialog } from '../../ui/create-dialog.js';

// Nút "Tạo thiệp của bạn" ở Hero và nút tạo thiệp sau demo mở popup chọn loại thiệp dùng chung.
export function mountHomeChoices(host, { open = openCreateDialog, close = closeCreateDialog, isAdmin = () => false } = {}) {
  const lifetime = new AbortController();
  for (const trigger of host.querySelectorAll('[data-home-create], [data-home-create-after-demo]')) {
    trigger.addEventListener('click', event => open(event.currentTarget, isAdmin() ? null : trigger.dataset.homeCreateSet ?? null), { signal: lifetime.signal });
  }
  return () => {
    lifetime.abort();
    close();
  };
}
