import { stickerById, UPLOADED_STICKER } from '../index.js';
import { html, svg, uid } from './paint.js';
import { printFrames } from './instant-print.js';

const INK = '#2b1f24';
const PAPER = '#fffdf8';

// Sticker bế: viền giấy trắng quanh hình, nét mực mảnh, bóng đổ rất nhẹ - đồng bộ một phong cách cho cả thư viện.
const CUT_STROKE_WIDTH = 9;

// The draggable button includes transparent space around the printed artwork.
export function stickerFootprint(root) {
  return { box: root.getBBox(), matrix: root.getCTM(), rim: root.hasAttribute('data-die-cut') ? CUT_STROKE_WIDTH / 2 : 0 };
}

// Ô chờ ảnh (chỉ trong Studio): trời xanh, mây trắng, hai lớp đồi; có clip thì cắt theo đúng hình ô ảnh.
// Dùng chung cho khung ảnh sticker và phần tử Khung ảnh trên thiệp.
export function framePlaceholder({ x, y, width: w, height: h }, clip = null) {
  const sky = uid('frame-sky');
  const r = Math.min(w, h) * .1;
  const cx = x + w * .52;
  const cy = y + h * .3;
  const hill = (top, left, mid, right) =>
    `M${x} ${y + h * top}C${x + w * .22} ${y + h * left} ${x + w * .5} ${y + h * mid} ${x + w * .7} ${y + h * (mid + .06)}` +
    `S${x + w * .92} ${y + h * right} ${x + w} ${y + h * (right - .02)}V${y + h}H${x}Z`;
  const gradient = svg('linearGradient', { id: sky, x1: 0, y1: 0, x2: 0, y2: 1 },
    svg('stop', { offset: 0, 'stop-color': '#bfe5fb' }), svg('stop', { offset: 1, 'stop-color': '#effaff' }));
  const scene = svg('g', { class: 'cs-frame-placeholder', 'clip-path': clip ? `url(#${clip})` : null, 'data-frame-placeholder': '' },
    svg('rect', { x, y, width: w, height: h, fill: `url(#${sky})` }),
    svg('g', { fill: '#ffffff' },
      svg('circle', { cx: cx - r * 1.05, cy: cy + r * .3, r: r * .78 }),
      svg('circle', { cx, cy: cy - r * .05, r: r * 1.08 }),
      svg('circle', { cx: cx + r * 1.15, cy: cy + r * .38, r: r * .68 }),
      svg('rect', { x: cx - r * 1.85, y: cy + r * .35, width: r * 3.75, height: r * .92, rx: r * .46 })),
    svg('path', { d: hill(.72, .64, .66, .7), fill: '#c9df88' }),
    svg('path', { d: hill(.84, .75, .74, .82), fill: '#8fa51c' }));
  return { gradient, scene };
}

function tintSticker(root, artwork, tint) {
  if (!tint) return;
  const id = uid('sticker-tint');
  // Giữ trong suốt và dùng độ sáng gốc để giữ vân, bóng và chi tiết ảnh.
  const channels = ['R', 'G', 'B'].map((channel, index) => {
    const tone = parseInt(tint.slice(index * 2 + 1, index * 2 + 3), 16) / 255;
    return svg('feFunc' + channel, { type: 'table', tableValues: [tone * .12, tone, .88 + .12 * tone].join(' ') });
  });
  const filter = svg('filter', { id, 'color-interpolation-filters': 'sRGB' },
    svg('feColorMatrix', { type: 'saturate', values: 0 }), svg('feComponentTransfer', {}, ...channels));
  root.append(svg('defs', {}, filter));
  artwork.setAttribute('filter', 'url(#' + id + ')');
}

export function renderSticker(id, { color, accent, tint, opacity = 100, animate, assetId, photoAssetIds, videoAssetId, loopCount, flipX, previewDefinition, videoControls = true,
  framePlaceholder: emptyFrame = false, deferMedia = false } = {}, assetUrl) {
  const stickerClass = flipX ? 'cs-sticker cs-sticker--flipped' : 'cs-sticker';
  const stickerOpacity = opacity < 100 ? opacity / 100 : null;
  if (id === UPLOADED_STICKER) {
    const href = assetId && assetUrl?.(assetId);
    if (!href) return null;
    const image = svg('image', { href, width: 100, height: 100 });
    const root = svg('svg', { viewBox: '0 0 100 100', class: stickerClass, opacity: stickerOpacity, 'aria-hidden': 'true' }, image);
    tintSticker(root, image, tint);
    return root;
  }
  const sticker = previewDefinition ?? stickerById(id);
  if (!sticker) return null;
  if (sticker.src) {
    const { width, height, photoWindow } = sticker;
    const art = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: stickerClass, opacity: stickerOpacity, 'aria-hidden': 'true', focusable: 'false' });
    const photo = photoWindow && photoAssetIds?.[0] && assetUrl?.(photoAssetIds[0]);
    const video = photoWindow && videoAssetId && assetUrl?.(videoAssetId);
    // Studio nhận ảnh thả vào khung có ô ảnh; ô trống hiện cảnh minh họa để người dùng biết chỗ đặt ảnh.
    if (photoWindow) art.setAttribute('data-photo-frame', '');
    if (photoWindow && !photo && !video && emptyFrame) {
      const clip = uid('frame-opening');
      const { gradient, scene } = framePlaceholder(photoWindow, clip);
      art.append(svg('defs', {}, gradient, svg('clipPath', { id: clip }, svg('path', { d: photoWindow.path }))), scene);
    } else if (photo || video) {
      const { x, y, width, height, path } = photoWindow;
      const clip = uid('frame-opening');
      const attrs = { x, y, width, height, 'clip-path': `url(#${clip})` };
      art.append(svg('defs', {}, svg('clipPath', { id: clip }, svg('path', { d: path }))));
      if (video) {
        const player = html('video', 'cs-sticker__video');
        player.preload = deferMedia ? 'none' : 'metadata';
        player.src = video;
        player.playsInline = true;
        player.controls = videoControls;
        if (videoControls) art.removeAttribute('aria-hidden');
        art.append(svg('foreignObject', attrs, player));
      } else {
        art.append(svg('image', { ...attrs, href: photo, preserveAspectRatio: 'xMidYMid slice' }));
      }
    }
    const image = svg('image', { width, height, href: sticker.src, opacity: sticker.opacity, transform: sticker.transform,
      'pointer-events': video ? 'none' : null });
    tintSticker(art, image, tint);
    if (sticker.motion && animate !== false) {
      art.dataset.motion = sticker.motion;
      art.style.setProperty('--cs-loops', String(loopCount ?? sticker.defaultLoops));
      if (Number.isInteger(loopCount)) art.setAttribute('data-finite-motion', '');
      art.append(svg('g', { class: 'cs-sticker__moving' }, image));
    } else art.append(image);
    return art;
  }
  const tones = { color: color || sticker.color, accent: accent || sticker.accent, paper: PAPER, ink: INK };
  const tone = value => (value === 'none' ? 'none' : tones[value] ?? value);
  const root = svg('svg', { viewBox: '-8 -8 116 116', class: stickerClass, opacity: stickerOpacity, 'data-die-cut': '', 'aria-hidden': 'true', focusable: 'false' });
  const loops = loopCount ?? sticker.defaultLoops;
  if (sticker.motion && animate !== false) {
    root.dataset.motion = sticker.motion;
    root.style.setProperty('--cs-loops', String(loops));
    if (Number.isInteger(loopCount)) root.setAttribute('data-finite-motion', '');
  }
  const shadow = uid('sticker-shadow');
  const defs = svg('defs', {}, svg('filter', { id: shadow, x: '-20%', y: '-20%', width: '140%', height: '140%' },
    svg('feDropShadow', { dx: 0, dy: 1.6, stdDeviation: 1.4, 'flood-color': '#3a2030', 'flood-opacity': .22 })));
  root.append(defs);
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
          defs.append(svg('clipPath', { id: slotClip }, svg('rect', { x: 12, y: 55, width: 78, height: 40 })));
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
      if (root.style) {
        root.dataset.printCount = String(frames.length);
        root.style.setProperty('--cs-print-count', String(frames.length));
        root.style.setProperty('--cs-print-passes', loops === 'infinite' ? 'infinite' : String(loops * frames.length));
        movingArt.append(...frames);
      } else movingArt.append(frames[0]);
    }
  }
  if (sticker.motion === 'turn') root.append(svg('g', { class: 'cs-sticker__moving', 'data-part': 'glass-case' }, cut, art));
  else root.append(cut, art);
  tintSticker(root, art, tint);
  return root;
}
