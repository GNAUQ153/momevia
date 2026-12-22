// Each sample wraps beyond the viewport. No cloned controls or duplicate SVG ids.
export function animateWallRow(track, index, initialReduced) {
  const cards = Array.from(track.children);
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const step = index ? 6100 : 5100;
  const direction = index ? 1 : -1;
  const duration = step * cards.length;
  let animations = [];
  let reduced = initialReduced;
  let paused = true;
  let hovering = false;
  let drag;
  let suppressClick = false;
  let width;
  let glide = 0;

  function sync() {
    const keyboard = track.matches(':has(:focus-visible)');
    if (paused || hovering || keyboard || reduced || drag) {
      cancelAnimationFrame(glide);
      glide = 0;
    }
    const stop = paused || hovering || drag || glide || keyboard;
    for (const animation of animations) {
      if (stop) animation.pause();
      else animation.play();
    }
  }

  function layout() {
    width = cards[0].offsetWidth;
    const loop = !reduced && width > 0 && (cards.length - 1) * width >= track.clientWidth;
    if (loop === Boolean(animations.length)) return;
    track.toggleAttribute('data-loop', loop);
    track.scrollLeft = 0;
    if (loop) {
      const start = 'translateX(-100%)';
      const end = 'translateX(' + (cards.length - 1) * 100 + '%)';
      animations = cards.map((card, i) => {
        const animation = card.animate({ transform: index ? [start, end] : [end, start] }, {
          duration, iterations: Infinity, easing: 'linear',
        });
        animation.currentTime = step * (index ? i + .45 : cards.length - 1 - i + .12);
        return animation;
      });
      sync();
    } else {
      for (const animation of animations) animation.cancel();
      animations = [];
    }
  }

  function shift(pixels) {
    const delta = direction * pixels / width * step;
    for (const animation of animations) {
      animation.currentTime = ((animation.currentTime + delta) % duration + duration) % duration;
    }
  }

  track.addEventListener('pointerenter', event => {
    hovering = event.pointerType === 'mouse';
    sync();
  }, options);
  track.addEventListener('pointerleave', () => {
    hovering = false;
    sync();
  }, options);
  track.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    suppressClick = false;
    if (!animations.length && event.pointerType !== 'mouse') return;
    drag = { id: event.pointerId, x: event.clientX, time: event.timeStamp, speed: 0 };
    sync();
  }, options);
  track.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const delta = event.clientX - drag.x;
    if (!suppressClick && Math.abs(delta) < 6) return;
    if (!suppressClick) track.setPointerCapture(event.pointerId);
    suppressClick = true;
    if (animations.length) shift(delta);
    else track.scrollLeft -= delta;
    drag.speed = delta / Math.max(8, event.timeStamp - drag.time);
    drag.time = event.timeStamp;
    drag.x = event.clientX;
  }, options);
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const speed = Math.max(-1.6, Math.min(1.6, drag.speed));
    drag = null;
    if (event.type === 'pointerup' && event.pointerType === 'touch' && Math.abs(speed) > .15) {
      const start = performance.now();
      let previous = 0;
      const coast = now => {
        const progress = Math.min(1, Math.max(0, (now - start) / 280));
        const distance = speed * 140 * (1 - (1 - progress) ** 2);
        shift(distance - previous);
        previous = distance;
        glide = progress < 1 ? requestAnimationFrame(coast) : 0;
        if (!glide) sync();
      };
      glide = requestAnimationFrame(coast);
    }
    sync();
  }
  window.addEventListener('pointerup', release, options);
  window.addEventListener('pointercancel', release, options);
  track.addEventListener('click', event => {
    if (suppressClick && event.detail) event.stopPropagation();
  }, { ...options, capture: true });
  track.addEventListener('focusin', event => {
    sync();
    if (!animations.length || !event.target.matches(':focus-visible')) return;
    const bounds = event.target.getBoundingClientRect();
    const row = track.getBoundingClientRect();
    if (bounds.left < row.left + 12 || bounds.right > row.right - 12) {
      shift(row.left + (row.width - bounds.width) / 2 - bounds.left);
    }
  }, options);
  track.addEventListener('focusout', () => queueMicrotask(sync), options);
  track.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const next = cards.indexOf(event.target) + (event.key === 'ArrowRight' ? 1 : -1);
    cards[(next + cards.length) % cards.length].focus();
  }, options);

  const resize = new ResizeObserver(layout);
  resize.observe(track);
  resize.observe(cards[0]);
  layout();
  return {
    update(still, stopped) {
      paused = stopped;
      if (still !== reduced) {
        reduced = still;
        layout();
      }
      sync();
    },
    dispose() {
      lifetime.abort();
      cancelAnimationFrame(glide);
      resize.disconnect();
      for (const animation of animations) animation.cancel();
      animations = [];
    },
  };
}
