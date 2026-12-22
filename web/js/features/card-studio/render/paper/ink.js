import { inkData } from '../../../../shared/card-studio/ink.js';
import { CARD_SIZE } from '../../../../shared/card-studio/model.js';
import { svg } from '../paint.js';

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

export { inkData };
