import { attr, text } from '../../core/i18n.js';
import { renderPurposeShowcase as markup } from '../../shared/marketing/home-sections.js';

export const renderPurposeShowcase = () => markup({ text, attr });

export function mountPurposeShowcase(root, signal) {
  const section = root.querySelector('.landing-purpose-showcase');
  if (!section) return;

  function mountArt() {
    void import('./purpose-art.js').then(({ renderPurposeArt }) => {
      if (signal.aborted) return;
      return Promise.all([...section.querySelectorAll('[data-purpose-art]')].map(host => renderPurposeArt(host, signal)));
    }).catch(() => { /* Giữ ảnh của bộ mẫu khi không tải được bản trưng bày. */ });
  }

  if (typeof IntersectionObserver !== 'function') {
    mountArt();
    return;
  }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    mountArt();
  }, { rootMargin: '250px' });
  observer.observe(section);
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
}
