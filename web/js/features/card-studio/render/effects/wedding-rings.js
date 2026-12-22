import { html } from '../paint.js';

const source = '/assets/card-studio/wedding-rings.webp';

export function weddingRingsImage() {
  const image = html('img', 'cs-wedding-rings');
  image.alt = '';
  image.src = source;
  image.draggable = false;
  return image;
}

export async function playWeddingRings(envelope, intensity, signal) {
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches) return;

  // Keep the two bands interlocked. Only the reflection moves across the metal.
  const image = weddingRingsImage();
  const sweep = html('span', 'cs-ring-sweep');
  const reflection = html('span', 'cs-ring-reflection', sweep);
  reflection.style.maskImage = `url("${source}")`;
  const pair = html('span', 'cs-ring-pair', image, reflection);
  pair.style.width = (30 + intensity * 4) + '%';
  const layer = html('div', 'cs-paper-surprise', pair);
  layer.dataset.effect = 'wedding-rings';
  layer.setAttribute('aria-hidden', 'true');
  envelope.append(layer);

  const pose = (height, angle, scale) =>
    `translate(-50%, ${height}%) perspective(800px) rotateX(${angle}deg) scale(${scale})`;
  const arrival = pair.animate([
    { transform: pose(-85, 28, .84), opacity: 0, easing: 'cubic-bezier(.22,.8,.3,1)' },
    { transform: pose(-50, 0, 1), opacity: 1, offset: .32 },
    { transform: pose(-50, 0, 1), opacity: 1, offset: .78, easing: 'ease-in-out' },
    { transform: pose(-48, 0, .98), opacity: 0 },
  ], { delay: 220, duration: 1900, fill: 'both' });
  const shimmer = sweep.animate([
    { transform: 'translateX(-100%)' },
    { transform: 'translateX(100%)' },
  ], { delay: 740, duration: 950, easing: 'ease-in-out', fill: 'both' });
  const cancel = () => {
    arrival.cancel();
    shimmer.cancel();
  };
  signal.addEventListener('abort', cancel, { once: true });
  motion.addEventListener('change', cancel, { once: true });
  try {
    await Promise.allSettled([arrival.finished, shimmer.finished]);
  } finally {
    signal.removeEventListener('abort', cancel);
    motion.removeEventListener('change', cancel);
    layer.remove();
  }
}
