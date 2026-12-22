import { patternPaint, svg, svgGradient, uid } from '../../../web/js/shared/card-studio/render/paint.js';
import { ANIMAL_SKINS, skinAsset } from '../../../web/js/shared/card-studio/media/paper-prints.js';

// SVG equivalents of the CSS gradients in applyBackground. Use Studio's pattern
// tiles for every design that already uses SVG on the recipient page.
export function shareBackground(defs, { kind, color, accent, gradient }, bounds) {
  const { width, height } = bounds;
  const base = gradient ? svgGradient(defs, color, gradient, bounds) : color;
  const layers = [svg('rect', { ...bounds, fill: base })];
  const rect = (width, height, opacity = 1) => svg('rect', { width, height, opacity, fill: accent });
  function tile(w, h, angle, ...items) {
    const id = uid('background');
    defs.append(svg('pattern', { id, width: w, height: h, patternUnits: 'userSpaceOnUse',
      patternTransform: angle ? `rotate(${angle} ${width / 2} ${height / 2})` : null }, ...items));
    layers.push(svg('rect', { ...bounds, fill: `url(#${id})` }));
  }
  if (kind === 'circus-sunburst') {
    const radius = Math.ceil(Math.hypot(width, height) / 2);
    const rays = svg('g', { transform: `translate(${width / 2} ${height / 2})`, fill: accent });
    const half = radius * Math.tan(5 * Math.PI / 180);
    for (let angle = 0; angle < 360; angle += 20) {
      rays.append(svg('path', { d: `M0 0L${-half} ${-radius}H${half}Z`, transform: `rotate(${angle})` }));
    }
    layers.push(rays);
  } else if (kind === 'gingham') {
    tile(56, 56, 0, rect(28, 56, .46), rect(56, 28, .46));
  } else if (kind === 'stripe') {
    tile(44, 44, 0, rect(16, 44));
  } else if (kind === 'dots') {
    tile(28, 28, 0, svg('circle', { cx: 14, cy: 14, r: 3.6, fill: accent }));
  } else if (kind === 'confetti') {
    tile(92, 92, 0, svg('path', { d: 'M-4 75L96 17', stroke: accent, 'stroke-width': 8, opacity: .46 }));
    tile(46, 46, 0, svg('circle', { cx: 23, cy: 23, r: 4, fill: accent }));
  } else if (kind === 'argyle') {
    for (const angle of [-27, 27]) {
      tile(96, 96, angle, rect(48, 96, .46),
        svg('path', { d: 'M48 0V96', stroke: '#d3b356', opacity: .34 }));
    }
    tile(108, 212, 0, svg('circle', { cx: 54, cy: 106, r: 4, fill: '#b99a48' }));
  } else if (kind === 'paper') {
    for (const [cx, cy, tone] of [[.8, .9, accent], [.3, .2, '#ffffff']]) {
      const id = uid('paper-light');
      defs.append(svg('radialGradient', { id, cx, cy, r: .68 },
        svg('stop', { 'stop-color': tone, 'stop-opacity': .55 }),
        svg('stop', { offset: 1, 'stop-color': tone, 'stop-opacity': 0 })));
      layers.push(svg('rect', { ...bounds, fill: `url(#${id})` }));
    }
  } else if (Object.hasOwn(ANIMAL_SKINS, kind) && !ANIMAL_SKINS[kind]) {
    layers.push(rect(width, height, .55), svg('image', { ...bounds, href: skinAsset(kind), preserveAspectRatio: 'xMidYMid slice' }));
  } else {
    const size = Object.hasOwn(ANIMAL_SKINS, kind) || kind.startsWith('leopard') ? 38 : 56;
    const fill = patternPaint(defs, kind, accent, { size, bounds });
    if (fill) layers.push(svg('rect', { ...bounds, fill }));
  }
  return layers;
}
