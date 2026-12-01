import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { stationeryArtwork } from '../../../web/js/shared/canvas/stationery-artwork.js';
import { EVENT_MEDIA } from '../../../web/js/shared/canvas/event-media.js';
import { photoSlots } from '../../../web/js/shared/canvas/interactions.js';
import { canvasError } from './errors.mjs';
export function builtinMedia(id) {
  const spec = Object.hasOwn(EVENT_MEDIA,id)?EVENT_MEDIA[id]:null;
  if (!spec) return null;
  const file = fileURLToPath(new URL(`../../../web/assets/event-cards/${spec.file}`, import.meta.url));
  const bytes = fs.readFileSync(file);
  if (createHash('sha256').update(bytes).digest('hex') !== spec.sha256)
    throw canvasError(503, 'BUILTIN_MEDIA_UNAVAILABLE', 'Ảnh của mẫu chưa sẵn sàng.');
  return { ...spec, bytes };
}
export function builtinCoverImages() {
  return new Map(Object.keys(EVENT_MEDIA).map(id => {
    let media = builtinMedia(id);
    if(media.cover){
      const source=media.cover,bytes=fs.readFileSync(new URL('../../../web/assets/event-cards/'+source.file,import.meta.url));
      if(createHash('sha256').update(bytes).digest('hex')!==source.sha256)throw canvasError(503,'BUILTIN_MEDIA_UNAVAILABLE','Cover artwork integrity mismatch');
      media={...source,bytes};
    }
    return [id, { url: `data:image/webp;base64,${media.bytes.toString('base64')}`, width: media.width, height: media.height }];
  }));
}
const stationeryCoverCache = new Map();
export function stationeryCoverImages(elements, images) {
  const ids = new Set(elements.flatMap(({props}) => [props.sourceArtwork, props.sourceMask, props.stationerySealSource, props.stationeryLinerSource]).filter(Boolean));
  if (!ids.size) return images;
  const combined = new Map(images);
  for (const id of ids) {
    if (!stationeryCoverCache.has(id)) {
      const media = stationeryArtwork(id);
      if (!media) continue;
      const bytes = fs.readFileSync(new URL('../../../web/assets/envelope-studio/original-seven/' + media.file, import.meta.url));
      if (createHash('sha256').update(bytes).digest('hex') !== media.sha256)
        throw canvasError(503, 'BUILTIN_MEDIA_UNAVAILABLE', 'Cover artwork integrity mismatch');
      stationeryCoverCache.set(id, { url: 'data:' + media.mime + ';base64,' + bytes.toString('base64'), width: media.width, height: media.height });
    }
    combined.set(id, stationeryCoverCache.get(id));
  }
  return combined;
}

export function builtinCoverResources() {
  // Static exports and DB-backed covers must use the same verified artwork
  // and embedded typeface. SVG images do not inherit the app's loaded fonts.
  return { images: builtinCoverImages(), serifWoff2: fs.readFileSync(new URL('../../../web/assets/fonts/lora-cover.woff2', import.meta.url)).toString('base64') };
}
export function materializeBuiltinMedia(document, { ownerId, designId, mediaRoot, createdAt }) {
  const assets = [];
  for (const ref of document.assets) {
    const original = ref.assetId, media = builtinMedia(original);
    if (!media) continue;
    const id = randomUUID(), storageKey = `${id}.webp`;
    fs.mkdirSync(mediaRoot, { recursive: true });
    // Metadata and refs commit together in the existing repository transaction.
    // Uncommitted bytes are retained for reconciliation, like normal uploads.
    fs.writeFileSync(path.join(mediaRoot, storageKey), media.bytes, { flag: 'wx' });
    assets.push({ id, ownerId, designId, status: 'ready', mime: 'image/webp', bytes: media.bytes.length,
      width: media.width, height: media.height, contentHash: `sha256:${media.sha256}`, storageKey, createdAt });
    ref.assetId = id;
    for (const element of document.elements) for (const photo of photoSlots(element)) if (photo.assetId === original) photo.assetId = id;
  }
  return assets;
}
