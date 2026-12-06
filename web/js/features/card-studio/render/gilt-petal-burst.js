import { html } from './paint.js';

export async function playGiltPetalBurst(host, envelope, intensity, signal) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches) return;
  const layer = html('div', 'cs-paper-surprise cs-gilt-burst');
  layer.setAttribute('aria-hidden', 'true');
  host.append(layer);
  const stage = layer.getBoundingClientRect();
  const origin = envelope.getBoundingClientRect();
  const animations = [];
  const stop = () => animations.forEach(animation => animation.cancel());
  signal.addEventListener('abort', stop, { once: true });
  motion.addEventListener('change', stop);
  try {
    for (let i = 0; i < 35 * intensity; i++) {
      const particle = html('i', i % 8 === 0 ? 'petal' : i % 3 === 0 ? 'dot' : 'star');
      const size = 3 + Math.random() * 10;
      const angle = Math.random() * Math.PI * 2;
      const distance = 55 + Math.random() * Math.min(stage.width * .62, 300);
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance - 65;
      Object.assign(particle.style, {
        left: `${origin.left - stage.left + origin.width * (.28 + Math.random() * .44)}px`,
        top: `${origin.top - stage.top + origin.height * .25}px`, width: `${size}px`, height: `${size}px`,
      });
      layer.append(particle);
      animations.push(particle.animate([
        { transform: 'translate(0,0) scale(.3)', opacity: 0 },
        { opacity: 1, offset: .13 }, { opacity: .85, offset: .75 },
        { transform: `translate(${dx}px,${dy}px) rotate(${Math.random() * 360}deg) scale(.25)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 750, delay: Math.random() * 240, easing: 'ease', fill: 'both' }));
    }
    await Promise.allSettled(animations.map(animation => animation.finished));
  } finally {
    motion.removeEventListener('change', stop);
    signal.removeEventListener('abort', stop);
    layer.remove();
  }
}
