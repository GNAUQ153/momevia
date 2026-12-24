import { html } from '../paint.js';

export async function playGiltPetalBurst(host, envelope, intensity, signal, limit = Infinity) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches) return;
  const layer = html('div', 'cs-paper-surprise cs-gilt-burst');
  layer.setAttribute('aria-hidden', 'true');
  host.append(layer);
  const stage = layer.getBoundingClientRect();
  const origin = envelope.getBoundingClientRect();
  if (!stage.width || !stage.height) { layer.remove(); return; }
  const mouthX = (origin.left - stage.left + origin.width * .5) * layer.clientWidth / stage.width;
  const mouthY = (origin.top - stage.top + origin.height * .48) * layer.clientHeight / stage.height;
  const reach = Math.min(layer.clientWidth * .48, layer.clientHeight * .56, 380);
  const animations = [];
  const stop = () => animations.forEach(animation => animation.cancel());
  signal.addEventListener('abort', stop, { once: true });
  motion.addEventListener('change', stop);
  try {
    for (let i = 0; i < Math.min(18 + 16 * intensity, limit); i++) {
      const kind = i % 4 === 0 ? 'petal' : i % 3 === 0 ? 'dot' : 'star';
      const particle = html('i', kind);
      const size = (kind === 'petal' ? 22 : kind === 'dot' ? 5 : 15) * (.68 + Math.random() * .7);
      const dx = (Math.random() * 2 - 1) * reach;
      const lift = reach * (.3 + Math.random() * .64);
      const spin = (Math.random() - .5) * 440;
      Object.assign(particle.style, {
        left: `${mouthX + reach * (Math.random() - .5) * .3}px`,
        top: `${mouthY}px`, width: `${size}px`, height: `${size}px`,
      });
      layer.append(particle);
      const frames = Array.from({ length: 25 }, (_, step) => {
        const t = step / 24;
        const x = dx * t * (2 - t);
        const y = -4 * lift * t * (1 - t) + reach * .24 * t * t;
        const scale = .35 + .65 * Math.min(1, t * 5);
        return { transform: `translate(${x}px,${y}px) rotate(${spin * t}deg) scale(${scale})`, opacity: Math.min(1, t * 7, (1 - t) * 3) };
      });
      animations.push(particle.animate(frames, {
        duration: 1450 + Math.random() * 620, delay: 260 + Math.random() * 230, fill: 'both',
      }));
    }
    await Promise.allSettled(animations.map(animation => animation.finished));
  } finally {
    motion.removeEventListener('change', stop);
    signal.removeEventListener('abort', stop);
    layer.remove();
  }
}
