import { svg } from './paint.js';

const landscapes = [
  ['#e0b3a8', '#9e849f', 'M29 74L40 64L47 69L57 62L70 73V77H29Z'],
  ['#b4d9dd', '#729ca9', 'M29 72Q39 68 50 72T70 72V77H29ZM50 69V61L56 68Z'],
  ['#ecc785', '#879f82', 'M29 74Q39 64 50 70Q59 61 70 66V77H29Z'],
];

export function printFrames(photoAssetIds, assetUrl) {
  const urls = (photoAssetIds ?? []).map(id => assetUrl?.(id)).filter(Boolean);
  const count = urls.length || landscapes.length;
  const frames = Array.from({ length: count }, (_, index) => {
    const group = svg('g', { class: 'cs-print-frame', 'data-frame': index + 1 });
    const [sky, ink, horizon] = landscapes[index];
    group.append(svg('rect', { x: 29, y: 59, width: 41, height: 18, fill: sky }),
      svg('circle', { cx: 37 + index * 8, cy: 64, r: 2.7, fill: '#fff2ce' }), svg('path', { d: horizon, fill: ink }));
    if (urls[index]) group.append(svg('image', { x: 29, y: 59, width: 41, height: 18, href: urls[index], preserveAspectRatio: 'xMidYMid slice' }));
    return group;
  });
  return frames;
}
