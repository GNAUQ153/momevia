import { closeCreateDialog, openCreateDialog } from '../../ui/create-dialog.js';

// Nút "Tạo thiệp của bạn" ở Hero và nút tạo thiệp sau demo mở popup chọn loại thiệp dùng chung.
export function mountHomeChoices(host, { open = openCreateDialog, close = closeCreateDialog, ready } = {}) {
  const lifetime = new AbortController();
  const triggers = host.querySelectorAll('[data-home-create], [data-home-create-after-demo]');
  for (const trigger of triggers) {
    trigger.addEventListener('click', event => open(event.currentTarget, trigger.dataset.homeCreateSet ?? null), { signal: lifetime.signal });
  }
  void Promise.resolve(ready).then(() => {
    if (lifetime.signal.aborted) return;
    for (const trigger of triggers) trigger.disabled = false;
  });
  return () => {
    lifetime.abort();
    close();
  };
}
