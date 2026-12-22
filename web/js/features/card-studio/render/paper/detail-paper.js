import { svg, uid } from '../paint.js';

// Floral stationery lives behind the editable layers in the same 600 × 840 coordinate system.
export function detailPaper(root, defs, tone) {
  const { accent, petal, leaf, gold, edge, paper } = tone;
  const id = uid('bouquet');
  const path = (d, fill) => svg('path', { d, fill });
  const sprig = svg('g', { id });
  const leafShape = 'M0 0Q-20 -20 -2 -48Q16 -28 0 0Z';
  const leaves = [[25, 153, 168, .65], [26, 141, 135, .8], [29, 126, 12, .9], [35, 108, 43, .8],
    [77, 50, 62, .95], [92, 41, 13, .95], [115, 28, 63, .72], [124, 26, 122, .65], [158, 19, 99, .58]];
  sprig.append(svg('path', { d: 'M22 188Q24 29 183 22', stroke: leaf, fill: 'none', 'stroke-width': 3 }));
  for (const [x, y, rotation, scale] of leaves) {
    sprig.append(svg('g', { transform: `translate(${x} ${y}) rotate(${rotation}) scale(${scale})` },
      path(leafShape, leaf), path('M0 -4L-3 -34L2 -6Z', edge)));
  }
  function flower(x, y, radius, color, center, count) {
    const group = svg('g', { transform: `translate(${x} ${y}) scale(${radius / 40})` });
    for (let i = 0; i < count; i++) {
      const part = svg('g', { transform: 'rotate(' + (i * 360 / count + 12) + ')' });
      part.append(path('M0 0C-8 -7 -23 -29 -10 -37Q0 -44 10 -37C23 -29 8 -7 0 0', color),
        path('M-3 -8Q0 -26 1 -29L3 -8Z', paper));
      group.append(part);
    }
    group.append(svg('circle', { r: 12, fill: center }), svg('circle', { r: 5, fill: accent }));
    sprig.append(group);
  }
  flower(55, 58, 51, petal, gold, 8);
  flower(108, 44, 24, gold, paper, 6);
  flower(32, 121, 21, accent, gold, 6);
  flower(81, 107, 13, gold, paper, 5);
  for (const [x, y] of [[66, 157], [145, 54], [166, 39], [44, 198], [26, 218]]) {
    sprig.append(svg('circle', { cx: x, cy: y, r: 4, fill: petal }));
  }
  defs.append(sprig);
  const border = svg('g', { class: 'cs-detail-paper' });
  border.append(svg('rect', { x: 7, y: 7, width: 586, height: 826, rx: 10, fill: 'none', stroke: edge, 'stroke-width': 14 }),
    svg('rect', { x: 23, y: 23, width: 554, height: 794, rx: 60, fill: 'none', stroke: accent, 'stroke-width': 1.5, 'stroke-dasharray': '3 6' }));
  for (const transform of ['translate(0 0)', 'translate(600 0) scale(-1 1)', 'translate(0 840) scale(.69 -.69)', 'translate(600 840) scale(-.69 -.69)']) {
    border.append(svg('use', { href: '#' + id, transform }));
  }
  for (const x of [23, 577]) {
    for (const y of [290, 420, 550]) {
      border.append(svg('g', { transform: `translate(${x} ${y})` },
        svg('circle', { r: 13, fill: paper }), path('M0 -14Q1 0 10 0Q1 0 0 14Q-1 0 -10 0Q-1 0 0 -14Z', accent)));
    }
  }
  border.append(svg('g', { transform: 'translate(300 801)' },
    path('M0 9C-5 3 -17 -4 -9 -10Q-4 -13 0 -7Q4 -13 9 -10C17 -4 5 3 0 9Z', petal),
    path('M-20 0Q-42 -9 -67 0Q-42 5 -20 0ZM20 0Q42 -9 67 0Q42 5 20 0Z', leaf)));
  root.append(border);
}
