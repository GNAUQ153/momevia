import { svg } from './paint.js';
import { SCROLL_ROLL_ART } from '../packaging.js';

/** Closed silhouette for link previews, drawn on the same 600 × 400 staging area. */
export function packagingCover(preset, colors) {
  const [paper, shade, accent, lining, light] = colors;
  const rect = (x, y, width, height, fill, rx = 6, stroke) => svg('rect', { x, y, width, height, rx, fill, ...(stroke ? { stroke } : {}) });
  const line = (d, stroke, width = 2) => svg('path', { d, fill: 'none', stroke, 'stroke-width': width });
  switch (preset.kind) {
    case 'box': return svg('g', {}, rect(72, 68, 456, 292, shade, 18), rect(72, 68, 456, 272, paper, 17, light),
      rect(276, 68, 48, 292, accent, 2), line('M282 71V356', light),
      svg('path', { d: 'M298 171L203 209L213 189L197 178L289 161L415 133L406 147L418 158L306 177Z', fill: accent, stroke: light }),
      svg('path', { d: 'M299 174C242 184 190 168 189 146C193 117 263 139 300 162C351 134 412 120 410 149C407 173 352 184 299 174Z', fill: accent, stroke: light, 'stroke-width': 2 }),
      rect(282, 154, 38, 31, light, 9));
    case 'drawer': return svg('g', {}, rect(120, 28, 244, 344, shade, 9), rect(123, 40, 237, 320, lining, 8, shade),
      rect(120, 24, 240, 352, paper, 8, light), rect(141, 48, 198, 304, 'none', 5, accent),
      line('M215 200H230M250 200H265', accent),
      svg('rect', { x: 232, y: 192, width: 16, height: 16, rx: 3, transform: 'rotate(45 240 200)', fill: accent, stroke: shade }),
      rect(354, 168, 30, 64, accent, 12, light),
      svg('rect', { x: 360, y: 176, width: 18, height: 48, rx: 7, fill: 'none', stroke: shade, 'stroke-dasharray': '3 3' }));
    case 'parcel': return svg('g', {}, rect(66, 52, 468, 300, paper, 10, shade),
      svg('path', { d: 'M66 52L306 115L534 52V350L303 292L66 350Z', fill: lining, opacity: .48 }),
      rect(72, 192, 456, 36, accent), line('M73 196H527M73 224H527', light, 1), rect(72, 192, 58, 36, light, 7, accent));
    case 'scroll': return svg('g', {},
      svg('image', { x: 144, y: 76, width: 312, height: 48, href: SCROLL_ROLL_ART, preserveAspectRatio: 'none' }),
      rect(288, 72, 24, 56, accent, 7, shade));
    case 'book': return svg('g', {}, rect(186, 26, 240, 344, shade, 14, accent), rect(191, 30, 228, 332, lining, 11),
      rect(367, 326, 16, 58, accent, 3), rect(186, 20, 240, 348, paper, 12, light),
      rect(181, 20, 12, 348, shade, 5), rect(203, 43, 202, 294, 'none', 9, shade));
    case 'gatefold': return svg('g', {}, rect(78, 36, 444, 320, lining, 8, shade),
      svg('path', { d: 'M74 32H214Q322 52 300 188Q320 324 214 360H74Z', fill: paper, stroke: accent, 'stroke-width': 2 }),
      svg('path', { d: 'M526 32H386Q278 52 300 188Q280 324 386 360H526Z', fill: paper, stroke: accent, 'stroke-width': 2 }),
      line('M110 320Q159 131 254 87M490 320Q441 131 346 87', light, 1),
      svg('path', { d: 'M264 186Q268 151 299 151Q331 155 337 185Q339 222 309 231Q271 233 264 203Z', fill: accent, stroke: shade }),
      svg('circle', { cx: 300, cy: 191, r: 23, fill: 'none', stroke: shade }));
  }
}
