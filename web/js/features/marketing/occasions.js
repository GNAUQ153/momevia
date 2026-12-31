import { attr, t, text } from '../../core/i18n.js';
import { renderOccasions as markup } from '../../shared/marketing/home-sections.js';

export const renderOccasions = () => markup({ text, attr, translate: t });

export function mountOccasions(root, signal) {
  const section = root.querySelector('[data-occasions]');
  if (!section) return;
  const browse = section.querySelector('.landing-occasions__browse');
  const select = preview => {
    const current = section.querySelector('.landing-occasion__preview[aria-pressed="true"]');
    if (current === preview) return;
    current?.setAttribute('aria-pressed', 'false');
    preview.setAttribute('aria-pressed', 'true');
    if (browse) browse.href = preview.parentElement.querySelector('.landing-occasion').href;
  };
  section.addEventListener('click', event => {
    const preview = event.target.closest('.landing-occasion__preview');
    if (preview) select(preview);
  }, { signal });
  // Mobile/tablet: lướt trang thì dịp nằm gần giữa màn hình tự được chọn và hiện thẻ mẫu hai bên.
  const compact = matchMedia('(max-width: 720px), (hover: none), (pointer: coarse)');
  const view = section.ownerDocument.defaultView;
  let frame = 0;
  const follow = () => {
    frame = 0;
    if (!compact.matches) return;
    const middle = view.innerHeight / 2;
    const box = section.querySelector('.landing-occasions__list').getBoundingClientRect();
    if (box.bottom < 0 || box.top > view.innerHeight) return;
    let nearest = null;
    let distance = Infinity;
    for (const preview of section.querySelectorAll('.landing-occasion__preview')) {
      const { top, height } = preview.getBoundingClientRect();
      const gap = Math.abs(top + height / 2 - middle);
      if (gap < distance) [nearest, distance] = [preview, gap];
    }
    if (!nearest || nearest.getAttribute('aria-pressed') === 'true') return;
    select(nearest);
    nearest.dispatchEvent(new CustomEvent('occasionselect', { bubbles: true }));
  };
  view.addEventListener('scroll', () => { frame ||= view.requestAnimationFrame(follow); }, { passive: true, signal });
  signal.addEventListener('abort', () => view.cancelAnimationFrame(frame), { once: true });
}
