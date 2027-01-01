import { message, setAttr, setText } from '../core/i18n.js';
import { mountSuggestedSets } from './design-sets.js';

// Thời gian nút hiện "Đã chép" trước khi về lại "Sao chép".
const COPIED_MS = 2000;

/**
 * Trang theo dịp và bài viết SEO khi chạy JS: hàng "Mẫu gợi ý" lấy mẫu thật từ thư viện và nút
 * "Sao chép" trên từng lời chúc mẫu. HTML dựng sẵn cho Google vẫn đủ nội dung khi không có phần này.
 */
export function mountSeoPage(root, signal) {
  mountQuoteCopy(root, signal);
  const host = root.querySelector('[data-seo-suggested]');
  if (host) return mountSuggestedSets(host, signal, { style: host.dataset.style || null, cardType: host.dataset.cardType || null });
}

function mountQuoteCopy(root, signal) {
  if (!globalThis.navigator?.clipboard?.writeText) return;
  const timers = new Map();
  for (const button of root.querySelectorAll('[data-seo-copy]')) {
    button.hidden = false;
    button.addEventListener('click', async () => {
      const value = button.closest('.seo-quote')?.querySelector('blockquote')?.textContent.trim();
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        return; // Trình duyệt từ chối quyền chép: giữ nguyên nút, người dùng vẫn bôi đen để chép được.
      }
      if (signal.aborted) return;
      showCopied(button, true);
      clearTimeout(timers.get(button));
      timers.set(button, setTimeout(() => showCopied(button, false), COPIED_MS));
    }, { signal });
  }
  signal.addEventListener('abort', () => timers.forEach(clearTimeout), { once: true });
}

function showCopied(button, copied) {
  button.toggleAttribute('data-copied', copied);
  setText(button.querySelector('span'), message(copied ? 'seo.copied' : 'seo.copy'));
  setAttr(button, 'aria-label', message(copied ? 'seo.copied' : 'seo.copyLabel'));
}
