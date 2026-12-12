import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { escapeHtml } from '../../../web/js/shared/locale.js';
import { ENVELOPE_POCKET_PATHS, FLAPS, SEAL_MARKS } from '../../../web/js/features/card-studio/render/envelope.js';
import { createPatternPaint, darken, lighten } from '../../../web/js/features/card-studio/render/paint.js';
import { ANIMAL_SKINS, skinAsset } from '../../../web/js/shared/card-studio/paper-prints.js';

const defaultPalette = { paper: '#e7a6bc', background: '#f9e8ef', seal: '#b54d76' };
const legacyPalettes = {
  sunshine: ['#efbc79', '#fff1d6'], amber: ['#e4ae67', '#fff1d6'], coral: ['#e3998f', '#fce9e4'],
  sage: ['#a4b99b', '#edf2e7'], mint: ['#9fcbb7', '#e8f6ef'],
  navy: ['#627093', '#e7eaf4'], sky: ['#91b6d7', '#eaf5ff'],
};
const builtInArt = new Map([
  ...Object.keys(ANIMAL_SKINS).map(skinAsset),
  '/assets/momevia-mark.webp', '/assets/card-studio/seals/rose-relief.webp',
  '/assets/card-studio/patterns/leopard.webp', '/assets/card-studio/patterns/leopard-bold.webp',
  '/assets/card-studio/patterns/leopard-wine.webp', '/assets/envelope-studio/original-seven/birthday-dinner/dinner-liner.svg',
].map(url => [url, new URL(`../../../web${url}`, import.meta.url)]));
const embeddedArt = new Map();

function imageDataUrl(path) {
  if (!embeddedArt.has(path)) {
    const png = sharp(fileURLToPath(builtInArt.get(path)))
      .resize(384, 384, { fit: 'inside', withoutEnlargement: true }).png().toBuffer()
      .then(bytes => `data:image/png;base64,${bytes.toString('base64')}`)
      .catch(() => { embeddedArt.delete(path); return ''; });
    embeddedArt.set(path, png);
  }
  return embeddedArt.get(path);
}

function svg(tag, attrs, ...children) {
  const properties = Object.entries(attrs).filter(([, value]) => value != null)
    .map(([key, value]) => ` ${key}="${escapeHtml(value)}"`).join('');
  return `<${tag}${properties}>${children.join('')}</${tag}>`;
}

const color = (value, fallback) => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value) ? value : fallback;

function sealSvg(seal, y, tone) {
  if (seal?.kind === 'none') return '';
  if (seal?.kind === 'wax') return `<image x="262" y="${y - 38}" width="76" height="76" href="/assets/momevia-mark.webp"/>`;
  if (seal?.kind === 'rose-relief') return `<image x="265" y="${y - 43}" width="70" height="86" href="/assets/card-studio/seals/rose-relief.webp"/>`;
  if (seal?.kind === 'ribbon') return `<g transform="translate(237 ${y - 45}) scale(.9)">
    <path d="M70 50C52 26 22 26 24 44C26 60 52 58 70 50ZM70 50C88 26 118 26 116 44C114 60 88 58 70 50Z
      M66 54L54 90L62 85L67 94L72 56ZM74 54L86 90L78 85L73 94L68 56Z"
      fill="${tone}" stroke="${darken(tone, .25)}" stroke-width="2"/>
    <rect x="62" y="42" width="16" height="16" rx="4" fill="${darken(tone, .08)}"/>
  </g>`;
  const mark = Object.hasOwn(SEAL_MARKS, seal?.mark) ? seal.mark : 'heart';
  const ink = darken(tone, .35);
  return `<g transform="translate(265 ${y - 35}) scale(.7)">
    <circle cx="50" cy="52" r="46" fill="${ink}" opacity=".24"/>
    <circle cx="50" cy="50" r="44" fill="${lighten(tone, .25)}"/>
    <circle cx="50" cy="50" r="38" fill="${tone}"/>
    <circle cx="50" cy="50" r="30" fill="none" stroke="${ink}" stroke-width="2"/>
    <path d="${SEAL_MARKS[mark]}" fill="${mark === 'bow' ? 'none' : ink}" stroke="${ink}" stroke-width="2"/>
  </g>`;
}

function envelopeSvg(gift) {
  const design = gift?.documentSnapshot?.cardStudio;
  const envelope = design?.envelope;
  const olderEnvelope = gift?.documentSnapshot?.envelopeStudio;
  const legacy = Object.hasOwn(legacyPalettes, gift?.theme) ? legacyPalettes[gift.theme] : [];
  const paper = color(envelope?.color ?? olderEnvelope?.customEnv, legacy[0] ?? defaultPalette.paper);
  const background = color(design?.background?.color, legacy[1] ?? defaultPalette.background);
  const seal = color(design?.seal?.color, defaultPalette.seal);
  const flap = Object.hasOwn(FLAPS, envelope?.shape) ? FLAPS[envelope.shape] : FLAPS.classic;
  const rules = [];
  const defs = { append: entry => rules.push(entry) };
  let id = 0;
  const paint = createPatternPaint(svg, prefix => `${prefix}-${++id}`);
  const paperPattern = paint(defs, envelope?.pattern, color(envelope?.patternColor, '#ffffff'), { size: 32, bounds: { width: 600, height: 400 } });
  const backgroundPattern = paint(defs, design?.background?.kind, color(design?.background?.accent, '#ffffff'), { size: 56, bounds: { width: 1200, height: 630 } });
  const pattern = (fill, attrs) => fill ? svg(attrs.d ? 'path' : 'rect', { ...attrs, fill }) : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <defs>
      ${rules.join('')}
      <radialGradient id="room"><stop stop-color="${lighten(background, .32)}"/><stop offset="1" stop-color="${background}"/></radialGradient>
      <linearGradient id="paper" x2=".83" y2="1">
        <stop stop-color="${lighten(paper, .24)}"/><stop offset=".57" stop-color="${paper}"/><stop offset="1" stop-color="${darken(paper, .12)}"/>
      </linearGradient>
      <linearGradient id="flap" x2=".3" y2="1">
        <stop stop-color="${lighten(paper, .28)}"/><stop offset="1" stop-color="${lighten(paper, .12)}"/>
      </linearGradient>
      <filter id="shadow" x="-25%" y="-30%" width="150%" height="165%">
        <feGaussianBlur stdDeviation="16"/>
      </filter>
    </defs>
    <rect width="1200" height="630" fill="url(#room)"/>
    ${pattern(backgroundPattern, { width: 1200, height: 630, opacity: .7 })}
    <g transform="translate(270 95) scale(1.1)">
      <rect x="5" y="18" width="590" height="390" rx="18" fill="${darken(paper, .67)}" opacity=".27" filter="url(#shadow)"/>
      <rect width="600" height="400" rx="8" fill="url(#paper)"/>
      ${pattern(paperPattern, { width: 600, height: 400, rx: 8 })}
      ${ENVELOPE_POCKET_PATHS.map(d => `<path d="${d}" fill="none" stroke="${darken(paper, .30)}" stroke-opacity=".36"/>`).join('')}
      <path d="${flap.d}" fill="${darken(paper, .40)}" opacity=".20" transform="translate(0 4)"/>
      <path d="${flap.d}" fill="url(#flap)" stroke="${darken(paper, .23)}" stroke-width="1.5" stroke-opacity=".5"/>
      ${pattern(paperPattern, { d: flap.d, opacity: .76 })}
      ${sealSvg(design?.seal, 400 * flap.seal, seal)}
    </g>
  </svg>`;
}

async function jpeg(gift) {
  let art = envelopeSvg(gift);
  const paths = [...builtInArt.keys()].filter(path => art.includes(`href="${path}"`));
  const images = await Promise.all(paths.map(imageDataUrl));
  for (const [index, path] of paths.entries()) art = art.replaceAll(`href="${path}"`, `href="${images[index]}"`);
  return sharp(Buffer.from(art)).jpeg({ quality: 87 }).toBuffer();
}

export async function sendGiftSharePreview(req, res, gift) {
  const headers = {
    'content-type': 'image/jpeg', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, noarchive',
  };
  const image = req.method === 'HEAD' ? null : await jpeg(gift);
  if (image) headers['content-length'] = image.length;
  res.writeHead(200, headers);
  res.end(image);
}
