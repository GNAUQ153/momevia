import { message, setAttr } from '../../../core/i18n.js';
import { html } from '../render/paint.js';
import { icon } from './icons.js';

// Chuyển trang công cụ mà không đổi mục đang soạn.
export function railPager(rail, signal) {
  const page = html('button', 'cs-rail-page', icon('chevrons', 18));
  page.type = 'button';
  const vertical = () => getComputedStyle(rail).flexDirection === 'column';
  const update = () => {
    const end = vertical() ? rail.scrollTop + rail.clientHeight >= rail.scrollHeight - 1
      : rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
    if (page.hasAttribute('data-end') === end && page.hasAttribute('aria-label')) return;
    page.toggleAttribute('data-end', end);
    setAttr(page, 'aria-label', message(end ? 'cardStudio.rail.first' : 'cardStudio.rail.next'));
  };
  rail.addEventListener('scroll', update, { signal, passive: true });
  page.addEventListener('click', () => {
    if (vertical()) {
      const step = rail.firstElementChild.getBoundingClientRect().height;
      rail.scrollTop = page.hasAttribute('data-end') ? 0 : rail.scrollTop + step * Math.max(1, Math.floor(rail.clientHeight / step));
      update();
      return;
    }
    const step = rail.firstElementChild.getBoundingClientRect().width;
    const count = Math.max(1, Math.round(rail.clientWidth / step));
    rail.scrollLeft = page.hasAttribute('data-end') ? 0 : rail.scrollLeft + step * count;
    update();
  }, { signal });
  const observer = new ResizeObserver(update);
  observer.observe(rail);
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  return page;
}

// Chỉ nhận thao tác trên đầu bảng để không tranh cuộn, kéo vật phẩm hay phóng thiệp.
export function bindPanelDrag(head, studio, setCollapsed, signal) {
  const portrait = globalThis.matchMedia('(max-width: 860px) and (min-height: 501px) and ((height > 700px) or (orientation: portrait))');
  let drag;
  const cancel = () => { drag = null; };
  head.addEventListener('pointerdown', event => {
    if (!portrait.matches || !event.isPrimary || event.button !== 0 || event.target.closest('button, input, a')) return;
    // WebKit có thể chuyển sang chọn văn bản và ngắt kéo trước pointerup.
    event.preventDefault();
    drag = { id: event.pointerId, y: event.clientY };
    head.setPointerCapture(event.pointerId);
  }, { signal });
  head.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const delta = drag.y - event.clientY;
    cancel();
    if (!portrait.matches || Math.abs(delta) < 24) return;
    const collapsed = studio.hasAttribute('data-panel-collapsed');
    const tall = studio.hasAttribute('data-panel-tall');
    if (delta > 0 && !collapsed) studio.setAttribute('data-panel-tall', '');
    else setCollapsed(delta < 0 && (!tall || delta < -150));
  }, { signal });
  head.addEventListener('lostpointercapture', cancel, { signal });
  head.addEventListener('pointercancel', cancel, { signal });
  portrait.addEventListener('change', () => {
    cancel();
    studio.removeAttribute('data-panel-tall');
  }, { signal });
}
