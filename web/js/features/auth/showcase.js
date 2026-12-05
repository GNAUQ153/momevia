// Aside Đăng nhập/Đăng ký: ba phong thư thật của Studio xếp hình quạt và tự đổi lượt lên trước.
export const SHOWCASE_SETS = Object.freeze(['cherry-post', 'ivory-romance', 'y2k-starlight']);
const ROTATE_MS = 4600;

export async function mountAuthShowcase(root, signal) {
  const stage = root.querySelector('[data-auth-showcase]');
  // Aside chỉ hiện trên màn hình rộng; điện thoại không tải bộ render để form mở nhanh.
  if (!stage || !globalThis.matchMedia('(min-width: 991px)').matches) return;
  const { renderSetPreview } = await import('../card-studio/preview.js');
  if (signal.aborted) return;
  const cards = [...stage.querySelectorAll('[data-auth-set]')];
  for (const card of cards) renderSetPreview(card, card.dataset.authSet, signal).element.style.background = 'none';
  stage.classList.add('is-ready');

  const captions = [...root.querySelectorAll('[data-auth-caption]')];
  const dots = [...root.querySelectorAll('[data-auth-dot]')];
  let front = 0;
  const show = index => {
    front = (index + cards.length) % cards.length;
    cards.forEach((card, i) => { card.dataset.slot = String((i - front + cards.length) % cards.length); });
    captions.forEach((caption, i) => caption.classList.toggle('is-active', i === front));
    dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === front)));
  };
  show(0);

  const still = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer = 0;
  let hovering = false;
  const stop = () => { clearInterval(timer); timer = 0; };
  const start = () => {
    stop();
    if (!still && !hovering && !document.hidden) timer = setInterval(() => show(front + 1), ROTATE_MS);
  };
  const aside = stage.closest('.auth-showcase');
  aside.addEventListener('pointerenter', () => { hovering = true; stop(); }, { signal });
  aside.addEventListener('pointerleave', () => { hovering = false; start(); }, { signal });
  stage.addEventListener('click', () => { show(front + 1); start(); }, { signal });
  for (const dot of dots) dot.addEventListener('click', () => { show(Number(dot.dataset.authDot)); start(); }, { signal });
  document.addEventListener('visibilitychange', start, { signal });
  signal.addEventListener('abort', stop, { once: true });
  start();
}
