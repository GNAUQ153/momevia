import sharp from 'sharp';
import { HttpError, localizedError } from '../../../shared/http.mjs';

const maxBytes = 2 * 1024 * 1024;
const maxPixels = 16_000_000;
const maxFrames = 80;
const edge = 96;
let processing = 0;

const invalid = () => localizedError(422, 'errors.validation');
const tooLarge = () => localizedError(413, 'errors.payloadTooLarge');

// The normal Designs pipeline only stores still images. Pack a vertical sequence of
// square, transparent frames so asset ownership and snapshots use that same pipeline.
async function frameStrip(image, count) {
  const { data, info } = await image.resize(edge, edge, { fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, pageHeight, channels, height } = info;
  if (channels !== 4 || width > edge || pageHeight > edge || pageHeight * count !== height) throw invalid();
  const strip = Buffer.alloc(edge * edge * count * 4);
  const left = Math.floor((edge - width) / 2);
  const top = Math.floor((edge - pageHeight) / 2);
  let visible = false;
  for (let y = 0; y < height; y++) {
    const targetY = Math.floor(y / pageHeight) * edge + top + y % pageHeight;
    for (let x = 0; x < width; x++) {
      const source = 4 * (y * width + x);
      if (!data[source + 3]) continue;
      visible = true;
      strip.writeUInt32LE(data.readUInt32LE(source), 4 * (targetY * edge + left + x));
    }
  }
  if (!visible) throw invalid();
  const png = await sharp(strip, { raw: { width: edge, height: edge * count, channels: 4 } }).png().toBuffer();
  if (png.length > maxBytes) throw tooLarge();
  return png.toString('base64');
}

export async function prepareEffect(encoded, playback) {
  if (typeof encoded !== 'string' || encoded.length > 4 * Math.ceil(maxBytes / 3)) throw invalid();
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > maxBytes) throw tooLarge();
  if (bytes.length < 16 || bytes.toString('base64') !== encoded) throw invalid();
  const header = bytes.toString('latin1', 0, 12);
  const gif = header.startsWith('GIF89a') || header.startsWith('GIF87a');
  if (!gif && !(header.startsWith('RIFF') && header.endsWith('WEBP'))) throw invalid();
  if (processing >= 2) throw localizedError(503, 'errors.unavailable');
  processing++;
  try {
    const image = sharp(bytes, { animated: true, limitInputPixels: maxPixels, failOn: 'warning' });
    const { format, width, height, pages, pageHeight, delay } = await image.metadata();
    if (format !== (gif ? 'gif' : 'webp') || !pages || pages < 2 || delay?.length !== pages ||
        !width || !pageHeight || height !== pageHeight * pages) throw invalid();
    if (pages > maxFrames || width > 2048 || pageHeight > 2048 || width * height > maxPixels) throw tooLarge();
    if (playback !== undefined) {
      const { frameDelays, frameSpeed } = playback ?? {};
      if (!webpTiming(format, delay, frameDelays, frameSpeed)) throw invalid();
      return { png: await frameStrip(image, pages), frameDelays: [...frameDelays], frameSpeed };
    }
    const frameDelays = delay.map(ms => Math.max(30, Math.min(5000, ms || 100)));
    return { png: await frameStrip(image, pages), frameDelays };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (/pixel limit/i.test(error.message)) throw tooLarge();
    throw invalid();
  } finally {
    processing--;
  }
}

function webpTiming(format, delay, original, speed) {
  return format === 'webp' && Number.isFinite(speed) && speed >= .5 && speed <= 2 &&
    Array.isArray(original) && original.length === delay.length && original.every((ms, index) =>
      Number.isInteger(ms) && ms >= 30 && ms <= 5000 && Math.round(ms / speed) === delay[index]);
}
