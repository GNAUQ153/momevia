// Nút Lên đầu trang: hiện khi đã cuộn quá một màn hình, bấm thì cuộn về đầu và đưa focus về nội dung chính.
// Nút nằm trong .site-tools nên tự ẩn theo khung này (trang thiết kế, xem thiệp, hộp thoại đang mở).
import { scrollBehavior } from '../core/motion.js';

export function mountBackToTop(button, { main = document.getElementById('main') } = {}) {
  if (!button) return () => {};
  const life = new AbortController();
  const { signal } = life;
  let queued = false;

  const update = () => {
    queued = false;
    // Ngưỡng: cuộn quá 80% chiều cao màn hình (tối thiểu 480px) mới hiện, tránh nhấp nháy ở trang ngắn.
    const threshold = Math.max(480, window.innerHeight * 0.8);
    button.hidden = window.scrollY < threshold;
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  button.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
    // Người dùng bàn phím: focus về nội dung chính thay vì kẹt lại trên nút vừa bị ẩn.
    main?.focus({ preventScroll: true });
  }, { signal });
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { passive: true, signal });
  update();
  return () => life.abort();
}
