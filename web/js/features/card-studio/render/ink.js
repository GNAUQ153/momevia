import { CARD_SIZE } from '../../../shared/card-studio/model.js';
import { svg } from './paint.js';

export function inkLayer(className) {
  return svg('svg', { class: className, viewBox: `0 0 ${CARD_SIZE.width} ${CARD_SIZE.height}`, 'aria-hidden': 'true' });
}

export function inkPath(stroke) {
  const { tool, color, width, opacity } = stroke;
  const path = svg('path', { fill: 'none', stroke: color, 'stroke-width': width, opacity: opacity / 100,
    'stroke-linecap': tool === 'marker' ? 'square' : 'round', 'stroke-linejoin': 'round' });
  if (tool === 'pencil') path.setAttribute('stroke-dasharray', '1.8 .75');
  traceInk(path, stroke.points);
  return path;
}

export function traceInk(path, points) {
  path.setAttribute('d', inkData(points));
}

export function inkData(points) {
  const [x, y] = points;
  let shape = `M${x} ${y}`;
  for (let i = 2; i < points.length - 2; i += 2) {
    shape += `Q${points[i]} ${points[i + 1]} ${(points[i] + points[i + 2]) / 2} ${(points[i + 1] + points[i + 3]) / 2}`;
  }
  // A short segment also renders a dot when the pointer doesn't move.
  const end = points.length > 2 ? points.slice(-2) : [x + .01, y];
  return shape + `L${end[0]} ${end[1]}`;
}
