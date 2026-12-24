const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const curve = 'cubic-bezier(.22,1,.36,1)';

function pose(kind, direction, incoming) {
  const sign = incoming ? direction : -direction;
  switch (kind) {
    case 'stack': return { transform: incoming ? `translateX(${sign * 14}%) scale(.88)` : `translateX(${sign * 110}%) rotate(${sign * 7}deg)`, opacity: incoming ? .65 : .1 };
    case 'slide': return { transform: `translateX(${sign * 100}%)`, opacity: .15 };
    case 'vertical': return { transform: `translateY(${sign * 100}%)`, opacity: .15 };
    case 'flip': return { transform: `perspective(1100px) rotateY(${sign * 88}deg)`, transformOrigin: sign > 0 ? 'left center' : 'right center', opacity: .1 };
    case 'rotate': return { transform: `perspective(1100px) rotateY(${sign * 78}deg) scale(.84)`, opacity: 0 };
    case 'zoom': return { transform: incoming ? 'scale(.8)' : 'scale(1.1)', opacity: 0 };
    case 'curtain': return { clipPath: 'inset(0 50%)' };
    case 'cube': return { transform: `perspective(1200px) translateX(${sign * 50}%) rotateY(${sign * 82}deg)`, opacity: .1 };
    default: return { opacity: 0 };
  }
}

export function turnPage(previous, current, kind, direction, peek) {
  if (!current || kind === 'none' || reduced()) return;
  const options = { duration: kind === 'fade' ? 200 : 290, easing: curve };
  const start = peek ?? pose(kind, direction, true);
  const end = pose(kind, direction, false);
  const rest = { transform: 'none', opacity: 1, clipPath: 'inset(0)' };
  const enter = current.animate([start, { ...rest, transformOrigin: start.transformOrigin ?? 'center' }], options);
  if (!previous) return enter;
  // Reuse the outgoing view, with no duplicated controls, ids or media playback.
  previous.inert = true;
  previous.setAttribute('aria-hidden', 'true');
  previous.classList.add('cs-turn-out');
  previous.classList.remove('cs-viewer__card');
  current.parentNode.append(previous);
  const leave = previous.animate([{ transform: previous.style.transform || 'none', opacity: 1,
    transformOrigin: end.transformOrigin ?? 'center', clipPath: 'inset(0)' }, end], options);
  leave.onfinish = leave.oncancel = () => previous.remove();
  return enter;
}

export function bindPageSwipe(art, holder, pages, index, go, preview, transition = page => page?.transition, disposePreview) {
  let drag;
  const release = (event, cancel = false) => {
    if (!drag || event.pointerId !== drag.id) return;
    const { dx, width, active, under } = drag;
    drag = null;
    if (!active) return;
    const offset = dx < 0 ? 1 : -1;
    if (!cancel && pages[index + offset] && Math.abs(dx) >= Math.min(80, width * .18)) {
      go(offset, under ? { transform: under.style.transform, opacity: under.style.opacity } : null);
      return;
    }
    under?.remove();
    if (under) disposePreview?.();
    const start = holder.style.transform;
    holder.style.transform = '';
    if (start && !reduced()) holder.animate([{ transform: start }, { transform: 'none' }], { duration: 180, easing: curve });
  };
  art.classList.add('cs-swipe-pages');
  art.addEventListener('pointerdown', event => {
    if (art.hasAttribute('data-zoomed') || !event.isPrimary || event.button !== 0
      || event.target.closest('input,button,a,video,audio,select,textarea,[contenteditable],.cs-el__text,.cs-el--utility,.cs-el--randomGift,.cs-message-reader')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, width: holder.offsetWidth };
  });
  art.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.y) > Math.max(8, Math.abs(dx))) { drag = null; return; }
      if (Math.abs(dx) < 9 || !drag.width) return;
      drag.active = true;
      art.setPointerCapture(event.pointerId);
    }
    drag.dx = dx;
    const direction = dx < 0 ? 1 : -1;
    const next = pages[index + direction];
    if (drag.direction !== direction) {
      drag.under?.remove();
      if (drag.under) disposePreview?.();
      drag.under = null;
      holder.style.transform = '';
      drag.direction = direction;
    }
    const effect = transition(next);
    if (reduced() || !effect || effect === 'none') return;
    const stack = effect === 'stack';
    if (stack) {
      if (!drag.under) {
        drag.under = preview(next.id);
        drag.under.classList.add('cs-turn-under');
        drag.under.inert = true;
        drag.under.setAttribute('aria-hidden', 'true');
        art.prepend(drag.under);
      }
      const progress = Math.min(1, Math.abs(dx) / drag.width);
      drag.under.style.transform = `translateX(${direction * (1 - progress) * 14}%) scale(${.88 + progress * .12})`;
      drag.under.style.opacity = String(.65 + .35 * progress);
    }
    holder.style.transform = stack
      ? `translateX(${dx * .85}px) rotate(${dx / drag.width * 7}deg) scale(${1 - Math.min(.08, Math.abs(dx) / drag.width * .12)})`
      : `translateX(${dx * .25}px)`;
  });
  art.addEventListener('pointerup', event => release(event));
  art.addEventListener('pointerleave', event => {
    if (drag?.id === event.pointerId && !drag.active) drag = null;
  });
  art.addEventListener('pointercancel', event => release(event, true));
  // Touch starts with implicit capture on the child under the finger. Its
  // bubbling lostpointercapture is expected when the page takes over the drag.
  art.addEventListener('lostpointercapture', event => {
    if (event.target === art) release(event, true);
  });
  art.addEventListener('dragstart', event => event.preventDefault());
}
