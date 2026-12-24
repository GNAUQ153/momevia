import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { escapeHtml } from '../../../web/js/shared/locale.js';
import { ENVELOPE_SIZE, STICKER_IDS, stickerById, studioStickerReference } from '../../../web/js/shared/card-studio/index.js';
import { FLAPS, MOMEVIA_MARK, flapSvg, onFlap, pocketSvg, renderSeal } from '../../../web/js/shared/card-studio/render/envelope-art.js';
import { SVG_NS, svg } from '../../../web/js/shared/card-studio/render/paint.js';
import { renderSticker } from '../../../web/js/shared/card-studio/render/sticker.js';
import { packagingCover } from '../../../web/js/shared/card-studio/render/packaging-cover.js';
import { PACKAGING_OPENINGS, SCROLL_ROLL_ART, packagingColors, packagingPreset } from '../../../web/js/shared/card-studio/packaging.js';
import { envelopeSurfaceStickers } from '../../../web/js/shared/card-studio/templates.js';
import { ANIMAL_SKINS, skinAsset } from '../../../web/js/shared/card-studio/media/paper-prints.js';
import { shareBackground } from './share-background.mjs';

const bounds = { width: 1200, height: 630 };
const defaultPalette = { paper: '#e7a6bc', background: '#f9e8ef', seal: '#b54d76' };
const legacyPalettes = {
  sunshine: ['#efbc79', '#fff1d6'], amber: ['#e4ae67', '#fff1d6'], coral: ['#e3998f', '#fce9e4'],
  sage: ['#a4b99b', '#edf2e7'], mint: ['#9fcbb7', '#e8f6ef'],
  navy: ['#627093', '#e7eaf4'], sky: ['#91b6d7', '#eaf5ff'],
};
const builtInArt = new Set([
  ...STICKER_IDS.map(id => stickerById(id)?.src).filter(Boolean),
  ...Object.keys(ANIMAL_SKINS).map(skinAsset),
  MOMEVIA_MARK, SCROLL_ROLL_ART, '/assets/card-studio/seals/rose-relief.webp',
  '/assets/card-studio/patterns/leopard.webp', '/assets/card-studio/patterns/leopard-bold.webp',
  '/assets/card-studio/patterns/leopard-wine.webp', '/assets/envelope-studio/original-seven/birthday-dinner/dinner-liner.svg',
]);

function closedDesign(gift) {
  const design = gift?.documentSnapshot?.cardStudio;
  if (design) return design;
  const [paper, background] = Object.hasOwn(legacyPalettes, gift?.theme) ? legacyPalettes[gift.theme] : [];
  const custom = gift?.documentSnapshot?.envelopeStudio?.customEnv;
  return {
    envelope: { shape: 'classic', color: /^#[a-f\d]{6}$/i.test(custom) ? custom : paper ?? defaultPalette.paper,
      texture: 'none', stickers: [] },
    background: { kind: 'solid', color: background ?? defaultPalette.background },
    seal: { kind: 'sticker', color: defaultPalette.seal, mark: 'heart' },
  };
}

function place(node, x, y, width, height) {
  for (const [key, value] of Object.entries({ x, y, width, height })) node.setAttribute(key, value);
  return node;
}

function stickerSvg({ x, y, width, height, rotation, props }, media) {
  const { sticker, flipX, color, accent, tint, assetId, photoAssetIds } = props;
  const ref = studioStickerReference(sticker);
  if (ref) media.set(stickerById(sticker).src, ref);
  // Only the visible envelope can register media. Never traverse the enclosed card or video.
  const art = renderSticker(sticker, { color, accent, tint, assetId, photoAssetIds, animate: false }, id => {
    const key = 'asset:' + id;
    media.set(key, { assetId: id });
    return key;
  });
  if (!art) return null;
  art.setAttribute('overflow', 'visible');
  const transform = `translate(${x + width / 2} ${y + height / 2}) rotate(${rotation || 0}) scale(${flipX ? -1 : 1} 1)`;
  return svg('g', { transform }, place(art, -width / 2, -height / 2, width, height));
}

function sealSvg(seal, y) {
  if (seal.kind === 'none') return null;
  const [width, height] = { wax: [109.5, 109.5], ribbon: [180, 180 / 1.4], 'rose-relief': [78, 78 * 296 / 237] }[seal.kind] ?? [102, 102];
  const mark = seal.kind === 'wax' ? svg('image', { href: MOMEVIA_MARK }) : renderSeal(seal);
  return place(mark, (ENVELOPE_SIZE.width - width) / 2, y - height / 2, width, height);
}

function envelopeSvg(design, media) {
  const { envelope, background, seal } = design;
  const defs = svg('defs', {}, svg('radialGradient', { id: 'shadow' },
    svg('stop', { 'stop-color': '#211618', 'stop-opacity': .41 }),
    svg('stop', { offset: .6, 'stop-color': '#2a1e1f', 'stop-opacity': .16 }),
    svg('stop', { offset: 1, 'stop-color': '#2a1e1f', 'stop-opacity': 0 })));
  const { width, height } = ENVELOPE_SIZE;
  const preset = packagingPreset(envelope.packaging);
  const pocket = [], flap = [];
  for (const model of envelopeSurfaceStickers(design, Boolean(preset))) {
    if (model.hidden) continue;
    const art = stickerSvg(model, media);
    if (art) (onFlap(envelope.shape, model) ? flap : pocket).push(art);
  }
  // Same centered, closed layout as the player. No address, insert, hint or controls.
  const scale = Math.min(540, bounds.width * .86, bounds.height / 1.35) / width;
  const rolled = preset?.kind === 'scroll';
  const transform = `translate(${bounds.width / 2} ${bounds.height / 2}) scale(${scale}) translate(${-width / 2} ${rolled ? -100 : -height / 2})`;
  const [x, y, w, h] = preset ? PACKAGING_OPENINGS[preset.kind].face : [];
  const decorations = preset ? svg('g', { transform: `translate(${(x + w * .04) * width} ${(y + h * .04) * height}) scale(${w * .92} ${h * .92})` }, ...pocket, ...flap) : null;
  const front = svg('g', { transform },
    svg('ellipse', { cx: width / 2, cy: rolled ? 123 : height, rx: width * (rolled ? .28 : .52), ry: width * (rolled ? .02 : .08), fill: 'url(#shadow)' }),
    ...(preset ? [packagingCover(preset, packagingColors(preset, design)), decorations] : [
      svg('rect', { width, height, rx: 8, fill: envelope.color }),
      place(pocketSvg(envelope), 0, 0, width, height), ...pocket,
      place(flapSvg(envelope), 0, 0, width, height), ...flap,
      sealSvg(seal, height * FLAPS[envelope.shape].seal),
    ]));
  return svg('svg', { xmlns: SVG_NS, ...bounds }, defs, ...shareBackground(defs, background, bounds), front);
}

async function inlineImage(path, media, loadSticker) {
  try {
    const input = builtInArt.has(path) ? fileURLToPath(new URL('../../../web' + path, import.meta.url))
      : media.has(path) ? await loadSticker?.(media.get(path)) : null;
    if (!input) return '';
    const png = await sharp(input).resize(512, 512, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    return 'data:image/png;base64,' + png.toString('base64');
  } catch {
    // A retired or unavailable sticker must not prevent the rest of the preview.
    return '';
  }
}

function serialize(node, images) {
  if (typeof node === 'string') return escapeHtml(node);
  const { tag, attrs, children } = node;
  if (tag === 'image' && !images.get(attrs.href)) return '';
  const properties = Object.entries(attrs).map(([key, value]) =>
    ` ${key}="${key === 'href' ? images.get(value) : escapeHtml(value)}"`).join('');
  return `<${tag}${properties}>${children.map(child => serialize(child, images)).join('')}</${tag}>`;
}

async function jpeg(gift, loadSticker) {
  const media = new Map(), images = new Map();
  const root = envelopeSvg(closedDesign(gift), media);
  function visit(node) {
    if (node.tag === 'image') images.set(node.attrs.href, null);
    node.children?.forEach(visit);
  }
  visit(root);
  await Promise.all([...images.keys()].map(async path => images.set(path, await inlineImage(path, media, loadSticker))));
  return sharp(Buffer.from(serialize(root, images))).jpeg({ quality: 90 }).toBuffer();
}

export async function sendGiftSharePreview(req, res, gift, loadSticker) {
  const headers = {
    'content-type': 'image/jpeg', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, noarchive',
  };
  const image = req.method === 'HEAD' ? null : await jpeg(gift, loadSticker);
  if (image) headers['content-length'] = image.length;
  res.writeHead(200, headers);
  res.end(image);
}
