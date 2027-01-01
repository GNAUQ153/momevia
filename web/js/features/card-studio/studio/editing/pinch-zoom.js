// A second touch takes over from dragging a single layer. Keep the original
// paper coordinates so a simultaneous pinch and pan never accumulates drift.
export function bindPinchZoom(view, { signal, read, change, cancel }) {
  const points = new Map();
  const options = { capture: true, signal };
  let active = false, start, frame = 0, swallow = false;
  const geometry = () => {
    const [a, b] = points.values();
    return {
      clientX: (a.clientX + b.clientX) / 2,
      clientY: (a.clientY + b.clientY) / 2,
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    };
  };
  const begin = () => {
    const at = geometry();
    start = { ...read(at), distance: at.distance };
  };
  const update = () => {
    frame = 0;
    if (!active || points.size < 2) return;
    const at = geometry();
    change(start.zoom * at.distance / start.distance, at, start.anchor);
  };
  const reset = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    active = false;
    points.clear();
    view.removeAttribute('data-pinching');
  };
  view.addEventListener('pointerdown', event => {
    if (!active) swallow = false;
    if (event.pointerType !== 'touch' || event.target.closest('input, textarea, select, [contenteditable], .cs-viewer, .cs-selection-bar, .cs-selection-menu')) return;
    points.set(event.pointerId, event);
    if (!active && points.size < 2) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!active) {
      active = swallow = true;
      cancel();
      view.setAttribute('data-pinching', '');
    }
    // Transfer capture from the old target to cancel its drag.
    for (const id of points.keys()) view.setPointerCapture(id);
    if (points.size === 2) begin();
  }, options);
  view.addEventListener('pointermove', event => {
    if (!points.has(event.pointerId)) return;
    points.set(event.pointerId, event);
    if (!active) return;
    event.stopImmediatePropagation();
    if (!frame) frame = requestAnimationFrame(update);
  }, options);
  const end = event => {
    if (!points.has(event.pointerId)) return;
    if (active) {
      if (frame) {
        cancelAnimationFrame(frame);
        update();
      }
      event.stopImmediatePropagation();
    }
    points.delete(event.pointerId);
    if (!points.size) reset();
    else if (active && points.size >= 2) begin();
  };
  for (const type of ['pointerup', 'pointercancel']) globalThis.addEventListener(type, end, options);
  for (const type of ['touchstart', 'touchmove', 'touchend']) view.addEventListener(type, event => {
    if (!active && !(swallow && type === 'touchend')) return;
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  }, { ...options, passive: false });
  view.addEventListener('click', event => {
    if (!swallow || !event.detail) return;
    swallow = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, options);
  globalThis.addEventListener('blur', reset, { signal });
  signal.addEventListener('abort', reset, { once: true });
}
