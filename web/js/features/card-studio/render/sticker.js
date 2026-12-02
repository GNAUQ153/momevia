import { stickerById } from '../../../shared/card-studio/index.js';
import { svg, uid } from './paint.js';

const INK = '#2b1f24';
const PAPER = '#fffdf8';

// Sticker bế: viền giấy trắng quanh hình, nét mực mảnh, bóng đổ rất nhẹ — đồng bộ một phong cách cho cả thư viện.
export function renderSticker(id, { color, accent } = {}) {
  const sticker = stickerById(id);
  if (!sticker) return null;
  const tones = { color: color || sticker.color, accent: accent || sticker.accent, paper: PAPER, ink: INK };
  const tone = value => (value === 'none' ? 'none' : tones[value] ?? value);
  const root = svg('svg', { viewBox: '-8 -8 116 116', class: 'cs-sticker', 'aria-hidden': 'true', focusable: 'false' });
  const shadow = uid('sticker-shadow');
  root.append(svg('defs', {}, svg('filter', { id: shadow, x: '-20%', y: '-20%', width: '140%', height: '140%' },
    svg('feDropShadow', { dx: 0, dy: 1.6, stdDeviation: 1.4, 'flood-color': '#3a2030', 'flood-opacity': .22 }))));
  const cut = svg('g', { filter: `url(#${shadow})`, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  const art = svg('g', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  for (const part of sticker.parts) {
    const attrs = { d: part.d, transform: part.transform };
    // Viền bế: cùng hình, nét giấy dày phía sau.
    if (part.cut !== false) cut.append(svg('path', { ...attrs, fill: PAPER, stroke: PAPER, 'stroke-width': 9 }));
    const stroke = part.stroke ? tone(part.stroke) : INK;
    art.append(svg('path', { ...attrs, fill: tone(part.fill), stroke, 'stroke-width': part.width ?? 2.2, 'stroke-dasharray': part.dash }));
  }
  root.append(cut, art);
  return root;
}
