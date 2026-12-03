import { mountDesignSets } from '../../pages/design-sets.js';

// Hộp thoại chọn loại thiệp ở trang chủ và sau demo.
export function mountHomeChoices(host) {
  const dialog = host.querySelector('.home-create-dialog');
  if (!dialog) return () => { };
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  let opener;
  let previewsMounted = false;
  // Dùng chung hộp thoại chọn loại thiệp cho Hero và CTA sau demo.
  function openChoices(event) {
    if (dialog.open) return;
    opener = event.currentTarget;
    dialog.showModal();
    if (!previewsMounted) {
      previewsMounted = true;
      void mountDesignSets(dialog, lifetime.signal);
    }
  }
  for (const trigger of host.querySelectorAll('[data-home-create], [data-home-create-after-demo]')) {
    trigger.addEventListener('click', openChoices, options);
  }
  dialog.querySelector('[data-home-create-close]').addEventListener('click', () => dialog.close(), options);
  dialog.addEventListener('click', event => {
    if (event.target.closest('a[data-link]')) dialog.close();
  }, options);
  dialog.addEventListener('close', () => { if (opener?.isConnected) opener.focus(); }, options);
  return () => { lifetime.abort(); if (dialog.open) dialog.close(); };
}
