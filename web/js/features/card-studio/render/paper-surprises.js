import { html, svg } from './paint.js';

// Positions are fractions of the stage. Each motif follows one short, finite path.
const frame = (x, y, turn, scale, opacity = 1) => ({ x, y, turn, scale, opacity });
const path = (d, fill, stroke = 'none', width = 1.5) => svg('path', {
  d, fill, stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
});

const surprises = {
  'wedding-rings': {
    count: 3, duration: 2350, stagger: 165, size: 40,
    art: () => [
      svg('circle', { cx: 8, cy: 13, r: 6, fill: 'none', stroke: '#b77c32', 'stroke-width': 2.5 }),
      svg('circle', { cx: 15.5, cy: 11, r: 6, fill: 'none', stroke: '#e6ba76', 'stroke-width': 2.5 }),
      path('M4 11Q5 8 8 8M12 8Q13 6 16 6', 'none', '#fff5cc', 1.25),
    ],
    flight: (lane, side) => [frame(.5 + (lane - .5) * .3, .62, side * 20, .48, 0),
      frame(lane, .40, -side * 12, 1), frame(lane + side * .035, .28, side * 6, 1.1),
      frame(lane + side * .07, .18, side * 24, .84, 0)],
  },
  'cap-toss': {
    count: 5, duration: 1750, stagger: 87, size: 43,
    art: () => [svg('image', { width: 24, height: 24, href: '/assets/envelope-studio/original-seven/graduation-cap/cap-hat-sticker.svg' })],
    flight: (lane, side, index) => {
      const peak = .09 + (index % 3) * .06;
      return [frame(.5 + (lane - .5) * .35, .72, -side * 22, .5, 0),
        frame(.5 + (lane - .5) * .8, peak + .12, side * 28, 1.05),
        frame(lane, peak, side * 80, 1.15), frame(lane + side * .06, .62, side * 174, .75, 0)];
    },
  },
  'silk-ribbons': {
    count: 7, duration: 2550, stagger: 47, size: 26,
    art: color => [
      path('M7 1Q22 1 15 9L10 14Q8 17 18 16L16 21Q2 21 6 13L13 7Q17 4 6 5Z', color, '#665365', .8),
      path('M10 13L14 9M9 18L15 19', 'none', '#fff5de', 1.2),
    ],
    flight: (lane, side) => [frame(lane, -.06, side * 25, .8, 0), frame(lane + .05, .20, side * 75, 1),
      frame(lane - .04, .45, side * 160, .85), frame(lane + .03, .76, side * 260, .7, 0)],
  },
  'soap-bubbles': {
    count: 6, duration: 2550, stagger: 86, size: 30,
    art: color => [
      svg('circle', { cx: 12, cy: 12, r: 9, fill: '#e0f4f2', 'fill-opacity': .5, stroke: color, 'stroke-width': 1.6 }),
      path('M5 11Q6 5 11 5', 'none', '#fff', 2.2), path('M14 19Q18 18 19 15', 'none', '#ac9bc7'),
    ],
    flight: (lane, side) => [frame(lane, .86, 0, .45, 0), frame(lane + side * .035, .64, 0, .87),
      frame(lane - side * .03, .35, -8, 1.06), frame(lane + side * .04, .13, 0, 1.18, 0)],
  },
  fireflies: {
    count: 5, duration: 2250, stagger: 130, size: 18,
    art: () => [
      svg('circle', { cx: 12, cy: 14, r: 10, fill: '#eabd59', opacity: .22 }),
      path('M11 13Q2 11 5 5Q10 5 12 12Q14 4 19 6Q21 12 14 14Z', '#f9efd3', '#75674d', .9),
      svg('circle', { cx: 12, cy: 15, r: 3.6, fill: '#f5cf62', stroke: '#977739', 'stroke-width': 1 }),
    ],
    flight: (lane, side, index) => {
      const y = .33 + (index % 3) * .13;
      return [frame(lane, y + .10, -13, .68, 0), frame(lane + side * .06, y, 8, 1, .95),
        frame(lane + side * .10, y + .04, 18, .82, .6), frame(lane + side * .16, y - .09, -8, .8, 0)];
    },
  },
  'music-notes': {
    count: 5, duration: 1800, stagger: 108, size: 24,
    art: (color, index) => [path(index % 2
      ? 'M10 15V5L21 3V15C21 20 13 21 13 17Q13 14 18 14V8L12 9V17C12 22 4 23 4 19Q4 16 10 15Z'
      : 'M12 15V3Q17 6 20 5L19 10L14 8V17C14 22 4 23 4 19Q4 15 12 15Z', color, '#584557', .85)],
    flight: (lane, side) => [frame(.48 + (lane - .5) * .18, .50, -8, .55, 0),
      frame(.47 + (lane - .5) * .42, .41, side * 12, 1.02), frame(lane, .24, -12, 1),
      frame(lane + .08, .13, 9, .82, 0)],
  },
  'star-fountains': {
    count: 8, duration: 1600, stagger: 37, size: 18,
    art: color => [path('M12 1L15 8L23 9L17 15L18.5 23L12 19L5 23L6.5 15L1 9L9 8Z', color, '#8f744c', 1),
      path('M9 10L12 7', 'none', '#fff6d8')],
    flight: (lane, side) => {
      const origin = side < 0 ? .19 : .81;
      const arc = -side * (.10 + lane * .23);
      const peak = .16 + lane * .15;
      return [frame(origin, .68, 0, .45, 0), frame(origin + arc * .35, peak + .11, side * 44, 1),
        frame(origin + arc * .68, peak, side * 85, .95), frame(origin + arc, .52, side * 145, .55, 0)];
    },
  },
};

export function paperSurpriseArt(kind, color) {
  return surprises[kind]?.art(color, 0);
}

export function playPaperSurprise(host, design, signal) {
  const { kind, intensity } = design.openEffect;
  const effect = surprises[kind];
  if (!effect) return false;
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches) return true;
  const { width, height } = host.getBoundingClientRect();
  const layer = html('div', 'cs-paper-surprise');
  layer.dataset.effect = kind;
  layer.setAttribute('aria-hidden', 'true');
  const animations = [];
  const colors = [design.seal.color, design.liner.patternColor, '#dfb96e', '#8aaea3'];
  function finish() {
    signal.removeEventListener('abort', finish);
    motion.removeEventListener('change', finish);
    for (const animation of animations) animation.cancel();
    layer.remove();
  }
  const count = Math.round(effect.count * (.6 + intensity * .4));
  host.append(layer);
  for (let index = 0; index < count; index++) {
    const foil = svg('svg', { viewBox: '0 0 24 24', width: effect.size, height: effect.size, 'aria-hidden': 'true' },
      ...effect.art(colors[index % colors.length], index));
    layer.append(foil);
    // Spread the first few motifs across the stage as well as the final ones.
    const lane = .09 + ((index * .61803398875 + .27) % 1) * .82;
    const poses = effect.flight(lane, index % 2 ? 1 : -1, index);
    const size = .82 + (index % 4) * .12;
    animations.push(foil.animate(poses.map(({ x, y, turn, scale, opacity }) => ({
      transform: `translate(${Math.round(x * width)}px, ${Math.round(y * height)}px) rotate(${turn}deg) scale(${scale * size})`, opacity,
    })), { duration: effect.duration, delay: index * effect.stagger, easing: 'ease-in-out', fill: 'both' }));
  }
  signal.addEventListener('abort', finish, { once: true });
  motion.addEventListener('change', finish, { once: true });
  void Promise.allSettled(animations.map(animation => animation.finished)).then(finish);
  return true;
}
