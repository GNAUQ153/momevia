import sharp from 'sharp';
import { CARD_LIMITS, CARD_SIZE, STICKERS } from '../../../../web/js/shared/card-studio/index.js';
import { darken, lighten, luminance } from '../../../../web/js/shared/card-studio/render/paint.js';
import { escapeHtml } from '../../../../web/js/shared/locale.js';

const stock = new Map(STICKERS.map(item => [item.id, item]));
const hex = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
const number = (value, min, max, fallback) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const list = (items, max) => Array.isArray(items) ? items.slice(0, max).filter(item => item && !item.hidden) : [];

// Only internal markup and local paint references. No external fonts, images, linked resources or draft strings.
function surface(id, base, gradient, pattern, accent, width, height, opacity = 100) {
  const end = hex(gradient?.end, null);
  const angle = number(gradient?.angle, 0, 360, 90) - 90;
  const ink = hex(accent, darken(base, .18));
  let tile = '';
  if (pattern === 'dots') tile = '<circle cx="12" cy="12" r="2.4"/>';
  if (pattern === 'gingham') tile = '<path d="M0 0h14v28H0z"/><path d="M0 0h28v14H0z"/>';
  if (pattern === 'stripe' || pattern === 'vertical-stripes') tile = '<path d="M0 0h10v28H0z"/>';
  return `<defs>
    <linearGradient id="${id}" gradientTransform="rotate(${angle} .5 .5)">
      <stop stop-color="${base}"/><stop offset="1" stop-color="${end ?? base}"/>
    </linearGradient>
    <pattern id="${id}-tile" width="28" height="28" patternUnits="userSpaceOnUse">
      <g fill="${ink}" fill-opacity=".32">${tile}</g>
    </pattern></defs>
    <rect width="${width}" height="${height}" fill="${end ? 'url(#' + id + ')' : base}"/>
    ${tile ? `<rect width="${width}" height="${height}" fill="url(#${id}-tile)" opacity="${number(opacity, 0, 100, 100) / 100}"/>` : ''}`;
}

function sampleText(props, w, h, invitation, fallback) {
  const title = invitation ? 'Trân trọng kính mời' : 'Gửi bạn yêu';
  let sample = title;
  if (props.binding === 'message') sample = invitation ? 'Hẹn gặp bạn trong ngày vui!' : 'Chúc bạn một ngày thật vui!';
  if (props.binding === 'senderName') sample = 'Thân mến, Mây';
  if (props.binding === 'recipientName') sample = 'Minh An';
  if (props.uppercase === true) sample = sample.toUpperCase();
  const size = Math.min(number(props.size, 8, 200, 32), h * .76, w / (sample.length * .67));
  const x = props.align === 'left' ? 0 : props.align === 'right' ? w : w / 2;
  const face = ['sans', 'grotesk'].includes(props.font) ? 'sans-serif' : 'serif';
  const italic = props.italic === true || props.font === 'italic';
  return `<text x="${x}" y="${h / 2 + size * .32}" text-anchor="${x === 0 ? 'start' : x === w ? 'end' : 'middle'}"
    font-family="${face}" font-size="${size}" font-weight="${number(props.weight, 300, 900, 500)}"
    font-style="${italic ? 'italic' : 'normal'}" fill="${hex(props.color, fallback)}">${escapeHtml(sample)}</text>`;
}

function photo(props, w, h, index) {
  const mask = props.frame === 'circle' ? '<circle cx="50" cy="50" r="50"/>'
    : props.frame === 'arch' ? '<path d="M0 100V50a50 50 0 0 1 100 0v50Z"/>'
    : '<rect width="100" height="100" rx="2"/>';
  return `<g transform="scale(${w / 100} ${h / 100})">
    <clipPath id="photo${index}">${mask}</clipPath>
    <g clip-path="url(#photo${index})">
      <rect width="100" height="100" fill="#d2e6ec"/>
      <circle cx="68" cy="30" r="11" fill="#ffe8a9"/>
      <path d="M0 70Q20 38 50 63T100 55V100H0Z" fill="#a4c4bb"/>
      <path d="M0 82Q34 87 56 69T100 66V100H0Z" fill="#6e9e90"/>
      ${props.frame === 'polaroid' ? `<path d="M0 0H100V100H0Z M5 5V82H95V5Z" fill="${hex(props.frameColor, '#fffaf0')}" fill-rule="evenodd"/>` : ''}
    </g></g>`;
}

function shape(props, w, h) {
  const stroke = hex(props.stroke, 'none');
  const paint = `fill="${hex(props.fill, 'none')}" stroke="${stroke}" stroke-width="${number(props.strokeWidth, 0, 40, 2)}"`;
  if (props.shape === 'ellipse') return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" ${paint}/>`;
  if (props.shape === 'rect') return `<rect width="${w}" height="${h}" ${paint}/>`;
  if (!['line', 'divider'].includes(props.shape)) return '';
  return `<path d="M0 ${h / 2}H${w}" ${paint}/>` +
    (props.shape === 'divider' ? `<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(5, h / 2)}" fill="${stroke}"/>` : '');
}

function sticker(props, w, h) {
  const item = stock.get(props.sticker);
  const color = hex(props.tint, hex(props.color, hex(item?.color, '#ce5070')));
  const tones = { color, accent: hex(props.accent, hex(item?.accent, '#f5c45b')), paper: '#fffcf5', ink: '#372431' };
  const tone = value => value === 'none' ? 'none' : hex(value, tones[value] ?? tones.ink);
  // Only built-in vector paths. Photo or bitmap stickers get a small illustrative substitute.
  const parts = item?.parts ?? stock.get('daisy').parts;
  const art = parts.map(part => `<path d="${escapeHtml(part.d)}" transform="${escapeHtml(part.transform ?? '')}"
    fill="${tone(part.fill)}" stroke="${tone(part.stroke)}" stroke-width="${number(part.width, 0, 20, 2)}"/>`).join('');
  const scale = Math.min(w, h) / 112;
  return `<g transform="translate(${w / 2} ${h / 2}) scale(${props.flipX === true ? -scale : scale} ${scale}) translate(-50 -50)"
    stroke-linejoin="round" stroke-linecap="round">${art}</g>`;
}

// The only raster sources are verified, downsampled PNGs from this immutable snapshot.
function artworkRenderer(images) {
  const definitions = [], refs = new Map();
  function image(props, width, height, contain = false) {
    const source = images.get(props?.assetId);
    if (!source) return '';
    let ref = refs.get(source);
    if (!ref) {
      ref = 'art' + refs.size;
      refs.set(source, ref);
      definitions.push(`<image id="${ref}" width="${source.width}" height="${source.height}" xlink:href="data:image/png;base64,${source.bytes.toString('base64')}"/>`);
    }
    const fit = contain ? Math.min : Math.max;
    const scale = fit(width / source.width, height / source.height) * number(props.imageZoom, 1, 5, 1);
    const x = (width - source.width * scale) * number(props.focusX, 0, 1, .5);
    const y = (height - source.height * scale) * number(props.focusY, 0, 1, .5);
    return `<svg width="${width}" height="${height}" overflow="hidden" opacity="${number(props.imageOpacity, 0, 100, 100) / 100}">
      <use xlink:href="#${ref}" transform="translate(${x} ${y}) scale(${scale})"/></svg>`;
  }
  return { definitions, image };
}

function element(item, index, invitation, fallback, image) {
  const x = number(item.x, -2000, 2000, 0), y = number(item.y, -2000, 2000, 0);
  const w = number(item.width, 4, 2000, 100), h = number(item.height, 4, 2000, 100);
  const props = item.props ?? {};
  let content;
  switch (item.type) {
    case 'text': content = sampleText(props, w, h, invitation, fallback); break;
    case 'shape': content = shape(props, w, h); break;
    case 'image': content = image(props, w, h) || photo(props, w, h, index); break;
    case 'sticker': content = image(props, w, h, true) || sticker(props, w, h); break;
    default: return '';
  }
  const opacity = item.type === 'sticker' ? number(props.opacity, 0, 100, 100) / 100 : 1;
  return `<g opacity="${opacity}" transform="translate(${x} ${y}) rotate(${number(item.rotation, -180, 180, 0)} ${w / 2} ${h / 2})">${content}</g>`;
}

function envelope(paper, seal, image) {
  const base = hex(paper?.color, '#eac3be');
  const edge = darken(base, .25);
  const tip = paper?.shape === 'pointed' ? 300 : paper?.shape === 'square' ? 162 : 245;
  const wax = hex(seal?.color, '#a83d59');
  const art = list(paper?.stickers, CARD_LIMITS.envelopeStickers).filter(item => item.type === 'sticker');
  return `<g transform="translate(246 728) scale(.38) rotate(-4 300 200)">
    <rect y="12" width="600" height="400" rx="10" fill="#38231f" opacity=".14"/>
    <rect width="600" height="400" rx="8" fill="${base}" stroke="${edge}" stroke-width="2"/>
    <path d="M0 0L300 215L600 0" fill="${darken(base, .1)}"/>
    <path d="M0 400L300 155L600 400" fill="${lighten(base, .08)}" stroke="${edge}" stroke-width="2"/>
    <path d="M0 0L300 ${tip}L600 0" fill="${lighten(base, .16)}" stroke="${edge}" stroke-width="3"/>
    ${image(paper, 600, 400)}
    ${art.map(item => element(item, 0, false, edge, image)).join('')}
    ${seal?.kind && seal.kind !== 'none' ? `<circle cx="300" cy="${tip}" r="43" fill="${wax}" stroke="${darken(wax, .2)}" stroke-width="6"/>
      <path transform="translate(300 ${tip})" d="M0 19C-50 -13 -12 -28 0 -10C12 -28 50 -13 0 19Z" fill="${lighten(wax, .8)}"/>` : ''}
  </g>`;
}

export async function renderCover(document, images = new Map()) {
  const { definitions, image } = artworkRenderer(images);
  const design = document?.cardStudio ?? {};
  const first = design.pages?.[0]?.card;
  const invitation = design.mode === 'invitation';
  const card = (invitation ? design.card : first ?? design.card) ?? {};
  const items = list((first ?? card).elements, CARD_LIMITS.elements);
  const bg = design.background;
  const paper = hex(card.paper, '#fffcf5');
  const ink = luminance(paper) > .5 ? '#462b38' : '#fffaf5';
  const border = hex(card.borderColor, ink);
  const borderOpacity = number(card.borderOpacity, 0, 100, 100) / 100;
  const { width, height } = CARD_SIZE;
  if (!items.some(item => item.type === 'text')) {
    items.push({ type: 'text', x: 50, y: 352, width: 500, height: 136, props: { size: 66, italic: true } });
  }
  const drawing = `
    ${surface('back', hex(bg?.color, '#f4ede9'), bg?.gradient, bg?.kind, bg?.accent, 720, 900)}
    ${image(bg, 720, 900)}
    <g transform="translate(114 30) scale(.82)">
      <rect x="4" y="10" width="600" height="840" rx="9" fill="#3d2a38" opacity=".10"/>
      <rect x="-1" y="-1" width="602" height="842" fill="#3d2a38" opacity=".12"/>
      <clipPath id="sheet"><rect width="600" height="840" rx="4"/></clipPath>
      <g clip-path="url(#sheet)">
        ${surface('page', paper, card.gradient, card.pattern, card.patternColor, width, height, card.patternOpacity)}
        ${image(first ?? card, width, height)}
        ${card.border && card.border !== 'none' ? `<rect x="18" y="18" width="564" height="804" fill="none" stroke="${border}" stroke-opacity="${borderOpacity}"
          stroke-width="${number(card.borderThickness, 2, 8, 2)}"/>` : ''}
        ${card.border === 'double' ? `<rect x="26" y="26" width="548" height="788" fill="none" stroke="${border}" stroke-opacity="${borderOpacity}"/>` : ''}
        ${items.map((item, index) => element(item, index, invitation, ink, image)).join('')}
      </g>
    </g>
    ${envelope(design.envelope, design.seal, image)}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="720" height="900">
    <defs>${definitions.join('')}</defs>${drawing}</svg>`;
  return sharp(Buffer.from(svg), { limitInputPixels: 720 * 900 }).png().toBuffer();
}
