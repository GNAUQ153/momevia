import { currentLocale, t } from '../../core/i18n.js';
import { displayLayerText } from '../../shared/recipient-naming.js';
import { escapeHtml as escape } from '../../shared/locale.js';
import { previewSvg } from '../../shared/canvas/cover-svg.js';
import { eventMediaUrl } from '../../shared/canvas/event-media.js';
import { photoSlots } from '../../shared/canvas/interactions.js';
import { scenePresentation } from '../../shared/canvas/scene-presentation.js';
import { dataUrl, embedCoverFonts } from './cover-fonts.js';

const multiple = mode => mode === 'self' || mode === 'list';

async function decoded(source) {
  const image = new Image();
  // SVG decode can finish before its embedded fonts load. Drawing at that point
  // can permanently omit text from the first PNG in a fresh browser session.
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error('IMAGE_UNAVAILABLE'));
    image.src = source;
  });
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('IMAGE_UNAVAILABLE');
  return image;
}

async function coverImage(url) {
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw new Error('IMAGE_UNAVAILABLE');
  const blob = await response.blob();
  if (!['image/webp','image/png','image/jpeg'].includes(blob.type)) throw new Error('IMAGE_UNAVAILABLE');
  const source = await dataUrl(blob);
  const photo = await decoded(source);
  return { url: source, width: photo.naturalWidth, height: photo.naturalHeight };
}

export function coverSources(doc, endpoint) {
  const scene = doc.scenes.find(s => s.id === doc.entrySceneId);
  const sources = new Map();
  for (const el of scenePresentation(doc, scene).elements) {
    for (const slot of photoSlots(el)) {
      if (slot.assetId) sources.set(slot.assetId, endpoint + '/assets/' + encodeURIComponent(slot.assetId));
    }
    for (const part of el.assembly?.parts || []) {
      if (!part.image) continue;
      // Published overrides must read the pinned media, including for assemblies
      // whose original design used an illustration from the built-in library.
      const id = part.image.mediaId;
      if (el.props.assetId) continue;
      const url = eventMediaUrl(id);
      if (!url) throw new Error('IMAGE_UNAVAILABLE');
      sources.set(id, url);
    }
  }
  return sources;
}

async function canvasCover(cover, endpoint) {
  const doc = cover.document;
  if (multiple(cover.recipientMode)) {
    doc.bindings.recipientName.value = t('gift.cover.recipient');
    doc.personalization = { version: 1, mode: cover.recipientMode, resolved: true };
  }
  const sources = coverSources(doc, endpoint);
  const images = new Map();
  const byUrl = new Map();
  for (const [id, url] of sources) {
    if (!byUrl.has(url)) byUrl.set(url, await coverImage(url));
    images.set(id, byUrl.get(url));
  }
  const scene = doc.scenes.find(s => s.id === doc.entrySceneId);
  const svg = previewSvg(doc, scene.id, images, {
    canvasFonts: true, locale: currentLocale(), resolveText: (layer, source) => displayLayerText(layer, source, t),
  });
  return { svg, ...doc.artboard.baseSize, background: scene.background.color };
}

// The responsive legacy reader has no stored artboard. Use its desktop card
// dimensions and sealed envelope, with the published photo as the insert.
async function legacyCover(cover, endpoint) {
  const { legacy } = cover;
  const name = multiple(cover.recipientMode) ? t('gift.cover.recipient') : legacy.recipientName;
  const photo = legacy.hasPhoto ? await coverImage(endpoint + '/photo') : null;
  const theme = document.createElement('div');
  theme.hidden = true;
  theme.className = 'recipient-page recipient-page--' + legacy.theme;
  document.body.append(theme);
  const ink = getComputedStyle(theme).getPropertyValue('--gift-ink').trim() || '#543f69';
  theme.remove();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="590" viewBox="0 0 700 590">
    <rect width="700" height="590" rx="29" fill="#fffdfa"/>
    <g fill="${escape(ink)}" text-anchor="middle"><text x="350" y="80" font-family="Be Vietnam Pro" font-size="14" font-weight="700">${escape(t('gift.legacy.dedicated'))}</text>
    <text x="350" y="147" font-family="Bricolage Grotesque" font-style="italic" font-size="${Math.min(61, 780 / Math.max(1, [...name].length))}">${escape(name)}</text></g>
    <rect x="241" y="202" width="218" height="171" rx="5" fill="#fff8f1"/>
    ${photo ? `<image x="249" y="210" width="202" height="150" preserveAspectRatio="xMidYMid slice" href="${photo.url}"/>` : ''}
    <rect x="203" y="294" width="294" height="175" rx="8" fill="#ddafb9"/>
    <path d="M203 294h294l-147 101Z" fill="#edc8cd"/>
    <circle cx="350" cy="389" r="24" fill="#b66d89"/><path d="M350 401l-11-11c-8-9 3-19 11-9 8-10 19 0 11 9Z" fill="#fce9e7"/>
    <text x="350" y="530" text-anchor="middle" fill="${escape(ink)}" font-size="20" font-family="Be Vietnam Pro">${escape(legacy.senderName)}</text></svg>`;
  return { svg, width: 700, height: 590, background: '#fffdfa' };
}

export async function downloadPublishedCover(api, slug, isCurrent = () => true) {
  const route = '/gifts/gifts/mine/' + encodeURIComponent(slug) + '/cover';
  const { cover } = await api.get(route);
  let png;
  try {
    const picture = await (cover.document ? canvasCover : legacyCover)(cover, '/api' + route);
    const svg = await embedCoverFonts(picture.svg);
    const image = await decoded('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    const canvas = document.createElement('canvas');
    canvas.width = picture.width * 2;
    canvas.height = picture.height * 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = picture.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png || png.type !== 'image/png') throw new Error('PNG_UNAVAILABLE');
  } catch { throw new Error(t('gift.cover.failed')); }
  if (!isCurrent()) return null;
  const status = await api.get(route + '/status');
  if (status.contentRevision !== cover.contentRevision) throw new Error(t('gift.contentEdit.conflict'));
  if (status.eventVersion !== cover.eventVersion) throw new Error(t('gift.correction.conflict'));
  if (!isCurrent()) return null;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(png);
  link.download = 'momevia-cover.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  return cover.id;
}
