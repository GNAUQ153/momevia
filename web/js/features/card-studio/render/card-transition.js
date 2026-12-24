export const CARD_TRANSITION_EASING = 'cubic-bezier(.22,.72,.25,1)';

// A backdrop tap is deliberately narrower than a click after editing, dragging or panning.
export function bindCardBackgroundTap(container, isBackground, close, signal) {
  let start = null;
  const moved = event => Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8;
  container.addEventListener('pointerdown', event => {
    start = event.isPrimary && event.button === 0 && isBackground(event)
      ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
  }, { capture: true, signal });
  container.addEventListener('pointermove', event => {
    if (start?.id === event.pointerId && moved(event)) start = null;
  }, { signal });
  container.addEventListener('pointercancel', () => { start = null; }, { signal });
  container.addEventListener('click', event => {
    const closeView = start && !moved(event) && !event.defaultPrevented && isBackground(event);
    start = null;
    if (closeView) close();
  }, { signal });
}

// Capture the visible card while its original scene is still laid out.
export function cardPose(insert) {
  if (!insert?.isConnected) return null;
  const paper = insert.querySelector('.cs-item__card') ?? insert;
  const box = paper.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = paper;
  if (!box.width || !box.height || !width || !height) return null;
  // Items laid in a package can ignore their authored envelope tilt.
  const transform = getComputedStyle(insert).transform;
  const matrix = transform === 'none' ? null : new DOMMatrixReadOnly(transform);
  return { box, width, height, angle: matrix ? Math.atan2(matrix.b, matrix.a) * 180 / Math.PI : 0 };
}

export function cardTransitionOrigin(source, destination) {
  if (!source || !destination.width || !destination.height) return null;
  const { box, width, height, angle } = source;
  const radians = angle * Math.PI / 180;
  const cos = Math.abs(Math.cos(radians)), sin = Math.abs(Math.sin(radians));
  const projected = Math.min(box.width / (width * cos + height * sin), box.height / (height * cos + width * sin));
  const scale = projected * Math.min(width / destination.width, height / destination.height);
  const x = box.left + box.width / 2 - destination.left - destination.width / 2;
  const y = box.top + box.height / 2 - destination.top - destination.height / 2;
  return `translate(${x}px,${y}px) rotate(${angle}deg) scale(${scale})`;
}
