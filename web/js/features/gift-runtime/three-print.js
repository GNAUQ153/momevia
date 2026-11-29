import { previewSvg } from '../../shared/canvas/cover-svg.js';
import { EVENT_MEDIA, eventMediaUrl } from '../../shared/canvas/event-media.js';
import { resolveText } from './renderer.js';

function readImage(source, signal) {
  if (!source || signal.aborted) return Promise.resolve(null);
  const image = new Image();
  const cancel = () => image.removeAttribute('src');
  signal.addEventListener('abort', cancel, { once: true });
  image.src = source;
  return image.decode().then(() => signal.aborted ? null : image, () => null)
    .finally(() => signal.removeEventListener('abort', cancel));
}

async function printPhoto(assetId, assetUrl, signal) {
  const url = Object.hasOwn(EVENT_MEDIA, assetId) ? eventMediaUrl(assetId) : assetUrl?.(assetId);
  if (!url || new URL(url, location.href).origin !== location.origin) return null;
  const image = await readImage(url, signal);
  if (!image) return null;
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, 448 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const ink = canvas.getContext('2d');
  if (!ink) return null;
  ink.drawImage(image, 0, 0, canvas.width, canvas.height);
  return [assetId, { url: canvas.toDataURL('image/webp', .82), width: canvas.width, height: canvas.height }];
}

export async function loadThreePrint({ document: draft, sceneId, assetUrl }, signal) {
  const copy = structuredClone(draft);
  const scene = copy.scenes.find(item => item.id === sceneId);
  const ids = new Set(scene.elementIds);
  const images = new Set();
  for (const element of copy.elements) {
    if (!ids.has(element.id) || element.visible === false) continue;
    const props = element.props;
    if (element.type === 'text') {
      props.text = resolveText(element, draft);
      delete props.textBinding;
    } else if (element.type === 'image' && props.assetId) images.add(props.assetId);
    else if (['button', 'envelope', 'gift-box', 'sound-button', 'reply', 'interaction'].includes(element.type) ||
      (element.type === 'image' && props.optional)) element.visible = false;
  }
  let media = new Map();
  if (images.size) {
    const jobs = await Promise.allSettled([...images].map(id => printPhoto(id, assetUrl, signal)));
    media = new Map(jobs.flatMap(job => job.status === 'fulfilled' && job.value ? [job.value] : []));
  }
  if (signal.aborted) return null;
  const svg = previewSvg(copy, sceneId, media, { validationMode: 'draft' });
  return readImage('data:image/svg+xml,' + encodeURIComponent(svg), signal);
}
