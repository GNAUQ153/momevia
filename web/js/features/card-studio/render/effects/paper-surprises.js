import { html, svg } from '../paint.js';

// Positions are fractions of the stage. Each motif follows one short, finite path.
const frame = (x, y, turn, scale, opacity = 1) => ({ x, y, turn, scale, opacity });
const path = (d, fill, stroke = 'none', width = 1.5) => svg('path', {
  d, fill, stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
});

const surprises = {
  'wedding-rings': {
    count: 1, duration: 2700, stagger: 0, size: 84,
    art: () => [
      svg('g', {}, svg('circle', { cx: 8, cy: 13, r: 6, fill: 'none', stroke: '#b77c32', 'stroke-width': 2.5 }),
        path('M3 11Q5 7 9 7', 'none', '#fff5cc', .8)),
      svg('g', {}, svg('circle', { cx: 16, cy: 11, r: 6, fill: 'none', stroke: '#dc9a30', 'stroke-width': 2.5 }),
        path('M11 8Q13 4 18 5.5', 'none', '#fff5cc', .8)),
      path('M10 7.34A6 6 0 0 1 13.8 11.5', 'none', '#b77c32', 2.5),
      path('M18 1L19 4L22 5L19 6L18 9L17 6L14 5L17 4Z', '#fffbe1', '#c78b24', .3),
    ],
    flight: () => Array.from({ length: 33 }, (_, i) => {
      const t = i / 32;
      return frame(.5, .58 - .39 * t * (2 - t), -10 * (1 - t), .55 + .6 * Math.sin(t * Math.PI * .65),
        Math.min(1, t * 5, (1 - t) * 6));
    }),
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
    count: 7, duration: 2950, stagger: 65, size: 56,
    art: color => [
      path('M8 1C23 8 1 14 16 23L12 22C-2 14 20 8 5 2Z', color, '#685369', .42),
      path('M8 2Q14 5 10 10M8 16Q8 19 13 21', 'none', '#fff5de', .7),
    ],
    flight: (lane, side) => [frame(lane, -.06, side * 25, .8, 0), frame(lane + .05, .20, -side * 32, 1),
      frame(lane - .04, .50, side * 40, .94), frame(lane + .03, .92, -side * 32, .82, 0)],
  },
  'soap-bubbles': {
    count: 6, duration: 2550, stagger: 86, size: 38,
    art: color => [
      svg('circle', { cx: 12, cy: 12, r: 9, fill: '#e0f4f2', 'fill-opacity': .42, stroke: '#527994', 'stroke-width': 1.45 }),
      path('M5 17Q10 25 19 18', 'none', color, 1.3),
      path('M5 11Q6 5 11 5', 'none', '#fff', 2.2), path('M14 19Q18 18 19 15', 'none', '#ac9bc7'),
    ],
    flight: (lane, side) => [frame(lane, .86, 0, .45, 0), frame(lane + side * .035, .64, 0, .87),
      frame(lane - side * .03, .35, -8, 1.06), frame(lane + side * .04, .13, 0, 1.18, 0)],
  },
  fireflies: {
    count: 5, duration: 2650, stagger: 130, size: 32,
    art: () => [
      svg('circle', { cx: 12, cy: 14, r: 10, fill: '#eabd59', opacity: .22 }),
      path('M11 13Q2 11 5 5Q10 5 12 12Q14 4 19 6Q21 12 14 14Z', '#f9efd3', '#75674d', .9),
      svg('circle', { cx: 12, cy: 15, r: 4, fill: '#ffda32', stroke: '#81541f', 'stroke-width': 1.1 }),
      svg('circle', { cx: 12, cy: 15, r: 2, fill: '#fffde7' }),
    ],
    flight: (lane, side, index) => {
      const y = .33 + (index % 3) * .13;
      return [frame(lane, y + .10, -13, .68, 0), frame(lane + side * .06, y, 8, 1, .95),
        frame(lane + side * .10, y + .04, 18, .82, .6), frame(lane + side * .16, y - .09, -8, .8, 0)];
    },
  },
  'music-notes': {
    count: 5, duration: 2050, stagger: 108, size: 31,
    art: (color, index) => [path(index % 2
      ? 'M10 15V5L21 3V15C21 20 13 21 13 17Q13 14 18 14V8L12 9V17C12 22 4 23 4 19Q4 16 10 15Z'
      : 'M12 15V3Q17 6 20 5L19 10L14 8V17C14 22 4 23 4 19Q4 15 12 15Z', color, '#584557', .85)],
    flight: (lane, side) => [frame(.48 + (lane - .5) * .18, .50, -8, .55, 0),
      frame(.47 + (lane - .5) * .42, .41, side * 12, 1.02), frame(lane, .24, -12, 1),
      frame(lane + .08, .13, 9, .82, 0)],
  },
  'star-fountains': {
    count: 12, duration: 1800, stagger: 95, size: 18,
    art: color => [path('M12 1L15 8L23 9L17 15L18.5 23L12 19L5 23L6.5 15L1 9L9 8Z', color, '#8f744c', 1),
      path('M9 10L12 7', 'none', '#fff6d8')],
    flight: (lane, side) => {
      // Two mirrored jets with a continuous arc and a gradual fall after the apex.
      return Array.from({ length: 25 }, (_, i) => {
        const t = i / 24;
        return frame(.5 + side * (.30 - (.10 + lane * .24) * t), .68 - (1.48 + lane * .68) * t * (1 - t),
          side * 165 * t, .45 + .65 * Math.sin(Math.PI * t), Math.min(1, t * 8, (1 - t) * 4));
      });
    },
  },
};

export function paperSurpriseArt(kind, color) {
  return surprises[kind]?.art(color, 0);
}

// Interpolate position between poses without sharp turns at the intermediate keys.
function smoothFlight(poses) {
  if (poses.length > 4) return poses;
  const frames = [];
  for (let i = 0; i < poses.length - 1; i++) {
    const a = poses[i - 1] ?? poses[i], b = poses[i], c = poses[i + 1], d = poses[i + 2] ?? c;
    for (let step = 0; step < 8; step++) {
      const t = step / 8;
      const at = key => b[key] + (c[key] - b[key]) * t;
      const curve = key => b[key] + (c[key] - b[key]) * t * t * (3 - 2 * t)
        + .5 * t * (1 - t) * ((1 - t) * (c[key] - a[key]) - t * (d[key] - b[key]));
      frames.push(frame(curve('x'), curve('y'), curve('turn'), at('scale'), at('opacity')));
    }
  }
  return [...frames, poses.at(-1)];
}

export function playPaperSurprise(host, design, signal) {
  const { kind, intensity } = design.openEffect;
  const effect = surprises[kind];
  if (!effect) return false;
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches) return true;
  const { clientWidth: width, clientHeight: height } = host;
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
  const paired = kind === 'star-fountains';
  const rings = kind === 'wedding-rings';
  const count = rings ? 1 : Math.round(effect.count * (.6 + intensity * .4) / (paired ? 2 : 1)) * (paired ? 2 : 1);
  host.append(layer);
  for (let index = 0; index < count; index++) {
    const foil = svg('svg', { viewBox: '0 0 24 24', width: effect.size, height: effect.size, 'aria-hidden': 'true' },
      ...effect.art(colors[index % colors.length], index));
    layer.append(foil);
    if (rings) {
      foil.style.overflow = 'visible';
      const [left, right, bridge, glint] = foil.children;
      for (const [ring, side] of [[left, -1], [right, 1]]) {
        animations.push(ring.animate([
          { transform: `translateX(${side * 48}%)` }, { transform: 'translateX(0)' },
        ], { duration: 1250, fill: 'both', easing: 'ease-in-out' }));
      }
      animations.push(bridge.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 1130, duration: 120, fill: 'both' }));
      glint.style.transformOrigin = '75% 21%';
      animations.push(glint.animate([{ transform: 'scale(0)' }, { transform: `scale(${.9 + intensity * .35})` },
        { transform: 'scale(.65)' }], { delay: 1200, duration: 680, easing: 'ease-in-out', fill: 'both' }));
    }
    if (kind === 'silk-ribbons') {
      for (const strip of foil.children) {
        strip.style.transformOrigin = '50% 0';
        animations.push(strip.animate([{ transform: 'skewX(-12deg) scaleX(.78)' }, { transform: 'skewX(12deg) scaleX(1.1)' }],
          { duration: 430 + index * 22, iterations: effect.duration / (430 + index * 22), delay: index * effect.stagger,
            direction: 'alternate', easing: 'ease-in-out' }));
      }
    }
    if (kind === 'fireflies') {
      animations.push(foil.firstElementChild.animate([{ opacity: .12 }, { opacity: .68 }],
        { duration: 420 + index * 16, delay: index * effect.stagger, iterations: 5, direction: 'alternate', easing: 'ease-in-out' }));
    }
    // Spread the first few motifs across the stage as well as the final ones.
    const wave = paired ? Math.floor(index / 2) : index;
    const lane = .09 + ((wave * .61803398875 + .27) % 1) * .82;
    const poses = smoothFlight(effect.flight(lane, index % 2 ? 1 : -1, index));
    const size = rings ? Math.min(1.4, width / 260, height / 230) * (.76 + intensity * .12) : .82 + (index % 4) * .12;
    animations.push(foil.animate(poses.map(({ x, y, turn, scale, opacity }) => ({
      transform: `translate(${x * width}px, ${y * height}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale * size})`, opacity,
    })), { duration: effect.duration, delay: wave * effect.stagger, easing: paired || rings ? 'linear' : 'ease-in-out', fill: 'both' }));
  }
  signal.addEventListener('abort', finish, { once: true });
  motion.addEventListener('change', finish, { once: true });
  void Promise.allSettled(animations.map(animation => animation.finished)).then(finish);
  return true;
}
