import { MEANDER_BORDERS } from '../media/paper-prints.js';
import { svg, uid } from './paint.js';

const cornerSize = 32;
const motifStroke = 3.65;
const railStroke = 2.6;

function pathData(paths) {
  return paths.map(points => 'M' + points.map(([x, y]) => `${+x.toFixed(5)} ${+y.toFixed(5)}`).join('L')).join('');
}

export function meanderSwatch(kind) {
  if (!Object.hasOwn(MEANDER_BORDERS, kind)) return;
  const { edge, pitch, innerRail } = MEANDER_BORDERS[kind];
  const width = 2 * pitch;
  return svg('svg', { class: 'cs-choice__art', width: 64, height: 28, viewBox: `-2 -2 ${width + 4} ${innerRail + 4}`,
    'aria-hidden': 'true', stroke: '#161616', fill: 'none' },
  svg('path', { d: `M0 0H${width} M0 ${innerRail}H${width}`, 'stroke-width': railStroke }),
  svg('path', { d: pathData([...edge, ...edge.map(points => points.map(([x, y]) => [pitch + x, y]))]), 'stroke-width': motifStroke }));
}

function edgePaths(length, art, scale) {
  const pitch = art.pitch * scale;
  const count = Math.floor(length / pitch);
  const gap = (length - count * pitch) / (count + 1);
  const paths = [];
  const port = art.port === null ? null : art.port * scale;
  let end = 0;
  for (let index = 0; index < count; index++) {
    const start = gap + index * (pitch + gap);
    if (port !== null && gap > 0) paths.push([[end, port], [start, port]]);
    paths.push(...art.edge.map(points => points.map(([x, y]) => [start + x * scale, y * scale])));
    end = start + pitch;
  }
  if (port !== null && length > end) paths.push([[end, port], [length, port]]);
  return paths;
}

function rectangularPaths(art, width, height, top, margin, scale) {
  const edge = margin + cornerSize * scale;
  const horizontal = width - 2 * edge;
  const vertical = height - 2 * edge;
  const across = edgePaths(horizontal, art, scale);
  const down = edgePaths(vertical, art, scale);
  const sides = [
    { paths: across, length: horizontal, place: ([x, y]) => [edge + x, top + margin + y] },
    { paths: down, length: vertical, place: ([x, y]) => [width - margin - y, top + edge + x] },
    { paths: across, length: horizontal, place: ([x, y]) => [width - edge - x, top + height - margin - y] },
    { paths: down, length: vertical, place: ([x, y]) => [margin + y, top + height - edge - x] },
  ];
  return sides.flatMap(({ paths, length, place }) => [
    ...paths.map(points => points.map(place)),
    ...art.corner.map(points => points.map(([x, y]) => place([length + x * scale, y * scale]))),
  ]);
}

function shapedPrint(art, outline, band, color) {
  const clip = uid('meander-outline');
  const pattern = uid('meander-print');
  const defs = svg('defs', {},
    svg('clipPath', { id: clip }, svg('path', { d: outline })),
    svg('pattern', { id: pattern, width: band * art.pitch / cornerSize, height: band, patternUnits: 'userSpaceOnUse',
      viewBox: `0 0 ${art.pitch} ${cornerSize}` },
    svg('path', { d: pathData(art.edge), fill: 'none', stroke: color, 'stroke-width': motifStroke })));
  return svg('g', {}, defs, svg('g', { 'clip-path': `url(#${clip})`, fill: 'none' },
    svg('path', { d: outline, stroke: `url(#${pattern})`, 'stroke-width': 2 * band }),
    svg('path', { d: outline, stroke: color, 'stroke-width': railStroke * band / cornerSize })));
}

export function meanderFrame(card, { width, height }, outline) {
  const art = MEANDER_BORDERS[card.border];
  const band = width * (card.borderThickness ?? 4) / 100;
  const frame = svg('g', { 'data-card-meander': card.border, opacity: (card.borderOpacity ?? 100) / 100 });
  if (outline && card.paperShape !== 'square') {
    frame.append(shapedPrint(art, outline, band, card.borderColor));
    return frame;
  }

  const top = card.paperShape === 'square' ? (height - width) / 2 : 0;
  const sheetHeight = height - 2 * top;
  const margin = width * .02;
  const scale = band / cornerSize;
  for (const inset of [margin, margin + art.innerRail * scale]) {
    frame.append(svg('rect', { x: inset, y: top + inset, width: width - 2 * inset, height: sheetHeight - 2 * inset,
      fill: 'none', stroke: card.borderColor, 'stroke-width': railStroke * scale }));
  }
  frame.append(svg('path', { d: pathData(rectangularPaths(art, width, sheetHeight, top, margin, scale)),
    fill: 'none', stroke: card.borderColor, 'stroke-width': motifStroke * scale }));
  return frame;
}
