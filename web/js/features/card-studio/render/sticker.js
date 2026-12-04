import { stickerById, UPLOADED_STICKER } from '../../../shared/card-studio/index.js';
import { svg, uid } from './paint.js';
import { printFrames } from './instant-print.js';

const INK = '#2b1f24';
const PAPER = '#fffdf8';

// Sticker bế: viền giấy trắng quanh hình, nét mực mảnh, bóng đổ rất nhẹ - đồng bộ một phong cách cho cả thư viện.
const CUT_STROKE_WIDTH = 9;

// The draggable button includes transparent space around the printed artwork.
export function stickerFootprint(root) {
  return { box: root.getBBox(), matrix: root.getCTM(), rim: root.hasAttribute('data-die-cut') ? CUT_STROKE_WIDTH / 2 : 0 };
}

export function renderSticker(id, { color, accent, animate, assetId, photoAssetIds, loopCount, previewDefinition } = {}, assetUrl) {
  if (id === UPLOADED_STICKER) {
    const href = assetId && assetUrl?.(assetId);
    return href ? svg('svg', { viewBox: '0 0 100 100', class: 'cs-sticker', 'aria-hidden': 'true' },
      svg('image', { href, width: 100, height: 100 })) : null;
  }
  const sticker = previewDefinition ?? stickerById(id);
  if (!sticker) return null;
  if (sticker.src) {
    const { width, height, photoWindow } = sticker;
    const art = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'cs-sticker', 'aria-hidden': 'true', focusable: 'false' });
    const photo = photoWindow && photoAssetIds?.[0] && assetUrl?.(photoAssetIds[0]);
    if (photo) {
      const clip = uid('frame-opening');
      const { x, y, width, height, path } = photoWindow;
      art.append(svg('defs', {}, svg('clipPath', { id: clip }, svg('path', { d: path }))),
        svg('image', { x, y, width, height, href: photo, 'clip-path': `url(#${clip})`, preserveAspectRatio: 'xMidYMid slice' }));
    }
    const image = svg('image', { width, height, href: sticker.src });
    if (sticker.motion && animate !== false) {
      art.dataset.motion = sticker.motion;
      art.style.setProperty('--cs-loops', String(loopCount ?? sticker.defaultLoops));
      art.append(svg('g', { class: 'cs-sticker__moving' }, image));
    } else art.append(image);
    return art;
  }
  const tones = { color: color || sticker.color, accent: accent || sticker.accent, paper: PAPER, ink: INK };
  const tone = value => (value === 'none' ? 'none' : tones[value] ?? value);
  const root = svg('svg', { viewBox: '-8 -8 116 116', class: 'cs-sticker', 'data-die-cut': '', 'aria-hidden': 'true', focusable: 'false' });
  const loops = loopCount ?? sticker.defaultLoops;
  if (sticker.motion && animate !== false) {
    root.dataset.motion = sticker.motion;
    root.style.setProperty('--cs-loops', String(loops));
  }
  const shadow = uid('sticker-shadow');
  root.append(svg('defs', {}, svg('filter', { id: shadow, x: '-20%', y: '-20%', width: '140%', height: '140%' },
    svg('feDropShadow', { dx: 0, dy: 1.6, stdDeviation: 1.4, 'flood-color': '#3a2030', 'flood-opacity': .22 }))));
  const cut = svg('g', { filter: `url(#${shadow})`, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  const art = svg('g', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  let movingCut, movingArt, joint;
  for (const part of sticker.parts) {
    if (joint !== part.moving) {
      joint = part.moving;
      movingCut = movingArt = null;
      if (joint) {
        const attrs = { class: 'cs-sticker__moving', 'data-part': typeof joint === 'string' ? joint : null };
        movingCut = svg('g', attrs);
        movingArt = svg('g', attrs);
        if (joint === 'sheet') {
          const slotClip = uid('print-slot');
          root.querySelector('defs').append(svg('clipPath', { id: slotClip }, svg('rect', { x: 12, y: 55, width: 78, height: 40 })));
          cut.append(svg('g', { 'clip-path': `url(#${slotClip})` }, movingCut));
          art.append(svg('g', { 'clip-path': `url(#${slotClip})` }, movingArt));
        } else {
          cut.append(movingCut);
          art.append(movingArt);
        }
      }
    }
    const attrs = { d: part.d, transform: part.transform };
    // Viền bế: cùng hình, nét giấy dày phía sau.
    if (part.cut !== false) (movingCut ?? cut).append(svg('path', { ...attrs, fill: PAPER, stroke: PAPER, 'stroke-width': CUT_STROKE_WIDTH }));
    const stroke = part.stroke ? tone(part.stroke) : INK;
    (movingArt ?? art).append(svg('path', { ...attrs, fill: tone(part.fill), stroke, 'stroke-width': part.width ?? 2.2,
      'stroke-dasharray': part.dash, pathLength: part.pathLength, class: joint === 'lower-sand' ? 'cs-sand-bed' : null }));
    if (part.printWindow) {
      const frames = printFrames(photoAssetIds, assetUrl);
      root.dataset.printCount = String(frames.length);
      root.style.setProperty('--cs-print-count', String(frames.length));
      root.style.setProperty('--cs-print-passes', loops === 'infinite' ? 'infinite' : String(loops * frames.length));
      movingArt.append(...frames);
    }
  }
  if (sticker.motion === 'turn') root.append(svg('g', { class: 'cs-sticker__moving', 'data-part': 'glass-case' }, cut, art));
  else root.append(cut, art);
  return root;
}
