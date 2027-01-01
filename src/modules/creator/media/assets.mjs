import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { prepareEffect } from './effects.mjs';
import { cardStudioAssetIds, CARD_MUSIC_LIMITS } from '../../../../web/js/shared/card-studio/model.js';
import { AUDIO_LIMITS } from '../../../../web/js/shared/canvas/resources/audio-pcm.js';
import { HttpError, localizedError } from '../../../shared/http.mjs';
import { validatePcmWav } from '../../designs/audio.service.mjs';
import { revision, uuid } from '../../designs/errors.mjs';
import { LOCAL_VIDEO_LIMITS, requireLocalVideo, validateLocalWebm } from '../../designs/local-video.service.mjs';
import { sniffMusic } from '../../designs/music.service.mjs';
import { requirePersonalAssets } from '../profiles.mjs';

const maxBytes = 2 * 1024 * 1024;
const maxPixels = 16_000_000;
const preparedImages = new WeakSet();
const hashOf = bytes => createHash('sha256').update(bytes).digest('hex');
let processing = 0;

function fail(status, code) {
  const key = { 403: 'errors.forbidden', 404: 'errors.notFound', 409: 'errors.validation', 413: 'errors.payloadTooLarge',
    422: 'errors.validation', 503: 'errors.unavailable' }[status];
  throw Object.assign(localizedError(status, key), { code });
}
const invalid = () => fail(422, 'CREATOR_ASSET_INVALID');
const tooLarge = () => fail(413, 'CREATOR_ASSET_TOO_LARGE');
const unavailable = () => fail(503, 'CREATOR_ASSET_UNAVAILABLE');
const restricted = () => fail(403, 'CREATOR_ASSET_RESTRICTED');
const missing = () => fail(404, 'CREATOR_ASSET_NOT_FOUND');
const conflict = () => fail(409, 'CREATOR_REVISION_CONFLICT');

export const mediaExtensions = Object.freeze({
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'video/webm': 'webm',
});

function label(value, min, max) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) invalid();
  const clean = value.trim().normalize('NFC');
  if (clean.length < min || clean.length > max) invalid();
  return clean;
}

// Check signatures before invoking any image loader (in particular the SVG loader).
function unpack(image) {
  if (typeof image !== 'string') invalid();
  if (image.length > Math.ceil(maxBytes / 3) * 4 + 32) tooLarge();
  const header = /^data:image\/(png|jpeg|webp);base64,/.exec(image);
  if (!header) invalid();
  const encoded = image.slice(header[0].length);
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > maxBytes) tooLarge();
  if (bytes.length < 16 || bytes.toString('base64') !== encoded) invalid();
  const format = header[1];
  if (format === 'png') {
    if (bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') invalid();
    // Some PNG loaders return only the first frame of an animated PNG.
    for (let pos = 8; pos + 12 <= bytes.length; pos += bytes.readUInt32BE(pos) + 12) {
      const type = bytes.toString('latin1', pos + 4, pos + 8);
      if (type === 'acTL') invalid();
      if (type === 'IDAT') break;
    }
  }
  if (format === 'jpeg' && bytes.toString('hex', 0, 3) !== 'ffd8ff') invalid();
  if (format === 'webp' && (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP')) invalid();
  return { format, bytes };
}

// Preserve even a single faint stroke. Erase hidden RGB and retain up to two clear pixels around the drawing.
function alphaBounds(data, { width, height }) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0, offset = 0; y < height; y++) {
    for (let x = 0; x < width; x++, offset += 4) {
      if (!data[offset + 3]) {
        data[offset] = data[offset + 1] = data[offset + 2] = 0;
        continue;
      }
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = y;
    }
  }
  if (right < 0) invalid();
  left = Math.max(0, left - 2);
  top = Math.max(0, top - 2);
  return { left, top, width: Math.min(width, right + 3) - left, height: Math.min(height, bottom + 3) - top };
}

async function checkedImage({ format, bytes }) {
  const image = sharp(bytes, { limitInputPixels: maxPixels, failOn: 'warning' });
  const meta = await image.metadata();
  if (meta.format !== format || (meta.pages ?? 1) !== 1 || !meta.width || !meta.height) invalid();
  if (meta.width > 8192 || meta.height > 8192 || meta.width * meta.height > maxPixels) tooLarge();
  return image.autoOrient().toColourspace('srgb').ensureAlpha();
}

// Sticker uploads and profile photos share one decoder budget, including attempts before registration.
export async function processCreatorImage(uri, convert) {
  if (processing >= 2) fail(503, 'CREATOR_ASSET_BUSY');
  processing++;
  try {
    return await convert(await checkedImage(unpack(uri)));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (/pixel limit/i.test(error.message)) tooLarge();
    invalid();
  } finally { processing--; }
}

export function claimedByAnother(state, row) {
  const hashes = new Set([row.hash, row.stickerHash].filter(Boolean));
  const claimed = other => other.ownerId !== row.ownerId && ['approved', 'hidden'].includes(other.status);
  return [state.artworks, state.stickers].some(rows => rows?.some(other => claimed(other) &&
    (hashes.has(other.hash) || hashes.has(other.stickerHash)))) ||
    Boolean(state.bundleVersions?.some(version => claimed(version) &&
      version.items.some(item => item.kind === 'sticker' && hashes.has(item.hash))));
}

export async function normalizeImage(image) {
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 4) invalid();
  const bounds = alphaBounds(data, info);
  const out = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extract(bounds).resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true })
    .png().toBuffer({ resolveWithObject: true });
  if (out.data.length > maxBytes) tooLarge();
  return { bytes: out.data, hash: hashOf(out.data), width: out.info.width, height: out.info.height };
}

export async function prepareAsset(input) {
  const animated = input && Object.hasOwn(input, 'animation');
  const fields = ['name', 'collection', 'source', animated ? 'animation' : 'image'];
  if (animated && Object.hasOwn(input, 'playback')) fields.push('playback');
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || Object.keys(input).length !== fields.length ||
    !fields.every(field => Object.hasOwn(input, field)) || !['upload', 'ink'].includes(input.source)) invalid();
  const name = label(input.name, 1, 80);
  const collection = label(input.collection, 0, 60);
  let media;
  if (animated) {
    if (input.source !== 'upload') invalid();
    const { png, frameDelays, frameSpeed = 1 } = await prepareEffect(input.animation, input.playback);
    const bytes = Buffer.from(png, 'base64');
    media = { kind: 'effect', frameDelays: Object.freeze(frameDelays), frameSpeed, bytes, hash: hashOf(bytes), width: 96, height: 96 };
  } else media = await processCreatorImage(input.image, normalizeImage);
  const result = Object.freeze({ name, collection, source: input.source, ...media });
  preparedImages.add(result);
  return result;
}

export function assetRestriction(state, row) {
  if (row.blockedAt || row.status === 'blocked') return 'blocked';
  if (!['ink', 'upload'].includes(row.source) || claimedByAnother(state, row)) return 'restricted_source';
  return null;
}

function metadata(state, row) {
  const { id, name, collection, source, width, height, revision = 1, kind, frameDelays, frameSpeed = 1 } = row;
  const downloadReason = assetRestriction(state, row);
  return { id, name, collection, source, width, height, revision, canUse: downloadReason !== 'blocked',
    canDownload: !downloadReason, downloadReason, ...(kind === 'effect' ? { kind, frameDelays, frameSpeed } : {}) };
}

function owned(state, actor) {
  requirePersonalAssets(actor, state.flags);
  return state.assets.filter(asset => asset.ownerId === actor.sub);
}

function activeAsset(state, actor, id) {
  const row = owned(state, actor).find(asset => asset.id === id && !asset.archivedAt);
  if (!row) missing();
  return row;
}

export async function verifiedBytes(dir, hash) {
  if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) unavailable();
  try {
    const file = path.join(dir, hash + '.png');
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.size > maxBytes) unavailable();
    const bytes = await fs.readFile(file);
    if (hashOf(bytes) !== hash) unavailable();
    return bytes;
  } catch { unavailable(); }
}

// Link a complete file atomically without overwriting anything already pinned by a design.
export async function storeBytes(dir, hash, bytes) {
  const pending = path.join(dir, randomUUID() + '.pending');
  try {
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    await fs.writeFile(pending, bytes, { flag: 'wx', mode: 0o600 });
    try { await fs.link(pending, path.join(dir, hash + '.png')); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await verifiedBytes(dir, hash);
    }
  } catch { unavailable(); }
  finally { await fs.rm(pending, { force: true }); }
}

// The caller holds the owner store's write transaction across quota, deduplication and insertion.
export async function saveAsset(state, actor, prepared, dir) {
  const rows = owned(state, actor);
  if (!preparedImages.has(prepared)) invalid();
  const { name, collection, source, hash, width, height, kind, frameDelays, frameSpeed = 1 } = prepared;
  const bytes = Buffer.from(prepared.bytes);
  if (hashOf(bytes) !== hash) invalid();
  const existing = rows.find(row => row.hash === hash && row.kind === kind && (row.frameSpeed ?? 1) === frameSpeed &&
    JSON.stringify(row.frameDelays) === JSON.stringify(frameDelays));
  // Archived media remains on disk and counts towards the owner's storage quota.
  if (!existing && (rows.length >= 100 || rows.reduce((total, row) => total + row.bytes, bytes.length) > 32 * 1024 * 1024))
    fail(413, 'CREATOR_ASSET_QUOTA');
  await storeBytes(dir, hash, bytes);
  if (existing) {
    if (existing.archivedAt) Object.assign(existing, { name, collection, archivedAt: null, revision: (existing.revision ?? 1) + 1 });
    return { asset: metadata(state, existing) };
  }
  const row = { id: randomUUID(), ownerId: actor.sub, name, collection, source, hash, width, height,
    bytes: bytes.length, revision: 1, createdAt: new Date().toISOString(), archivedAt: null,
    ...(kind === 'effect' ? { kind, frameDelays: [...frameDelays], frameSpeed } : {}) };
  state.assets.push(row);
  return { asset: metadata(state, row) };
}

export function listAssets(state, actor) {
  return { assets: owned(state, actor).filter(row => !row.archivedAt).map(row => metadata(state, row)) };
}

export async function readAsset(state, actor, id, dir) {
  const row = activeAsset(state, actor, id);
  if (row.blockedAt || row.status === 'blocked') restricted();
  return verifiedBytes(dir, row.hash);
}

export async function downloadAsset(state, actor, id, dir) {
  const row = activeAsset(state, actor, id);
  if (assetRestriction(state, row)) restricted();
  const bytes = await verifiedBytes(dir, row.hash);
  if (row.kind === 'effect') {
    const output = await designImage(bytes, { mime: 'image/png' }, row);
    return { bytes: output.bytes, name: row.name, mime: output.mime };
  }
  return { bytes, name: row.name, mime: 'image/png' };
}

async function designImage(bytes, asset, effect) {
  return processCreatorImage('data:' + asset.mime + ';base64,' + bytes.toString('base64'), async image => {
    const { hash: stickerHash } = await normalizeImage(image.clone());
    if (!effect?.frameDelays) return { bytes: await image.png().toBuffer(), mime: 'image/png', stickerHash };
    // The stored PNG is an implementation detail. Reconstruct the frame timing of the saved effect.
    const { frameDelays, frameSpeed = 1 } = effect;
    if (!Array.isArray(frameDelays) || frameDelays.length < 2 || frameDelays.length > 80 ||
        frameDelays.some(ms => !Number.isInteger(ms) || ms < 30 || ms > 5000) ||
        !Number.isFinite(frameSpeed) || frameSpeed < .5 || frameSpeed > 2) invalid();
    const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
    if (info.channels !== 4 || info.width !== 96 || info.height !== 96 * frameDelays.length) invalid();
    const raw = { width: info.width, height: info.height, channels: info.channels, pageHeight: 96 };
    const delay = frameDelays.map(ms => Math.round(ms / frameSpeed));
    const animated = await sharp(data, { raw }).webp({ lossless: true, delay, loop: 0 }).toBuffer();
    return { bytes: animated, mime: 'image/webp', stickerHash };
  });
}

async function uploadedMedia(designs, asset, kind, req) {
  const { id, mime, storageKey } = asset;
  const max = { image: maxBytes, music: CARD_MUSIC_LIMITS.bytes, audio: AUDIO_LIMITS.uploadBytes, video: LOCAL_VIDEO_LIMITS.bytes };
  if (!Object.hasOwn(max, kind) || !Object.hasOwn(mediaExtensions, mime) || storageKey !== id + '.' + mediaExtensions[mime]) restricted();
  if (kind === 'video') requireLocalVideo(req);
  const file = designs.assetPath(asset);
  const stat = await fs.lstat(file).catch(unavailable);
  if (!stat.isFile() || stat.size !== asset.bytes || stat.size > max[kind]) unavailable();
  const bytes = await fs.readFile(file).catch(unavailable);
  if ('sha256:' + hashOf(bytes) !== asset.contentHash) unavailable();
  if (kind === 'audio') {
    if (mime !== 'audio/wav') invalid();
    validatePcmWav(bytes);
  } else if (kind === 'music') {
    if (sniffMusic(bytes).mime !== mime) invalid();
  } else if (kind === 'video') {
    if (mime !== 'video/webm') invalid();
    validateLocalWebm(bytes);
  }
  return bytes;
}

// Ảnh sao chép từ bộ mẫu có cùng thời điểm tạo với bản nháp.
export function isDraftUpload(asset, origin) {
  return Boolean(origin && origin.ownerId === asset.ownerId && origin.id === asset.designId &&
    Date.parse(asset.createdAt) > Date.parse(origin.createdAt) && !origin.provenance?.artworkIds?.includes(asset.id));
}

export async function downloadDesignAsset({ designs, store, flags, actor, req, designId, id, expectedRevision }) {
  requirePersonalAssets(actor, flags);
  uuid(id, 'assetId');
  revision(expectedRevision);
  const design = await designs.get(actor, designId);
  if (design.ownerId !== actor.sub || design.id !== designId) missing();
  if (design.revision !== expectedRevision) conflict();
  const { cardStudio, assets } = design.document;
  const ref = assets.find(item => item.assetId === id);
  if (!ref || !cardStudioAssetIds(cardStudio).includes(id)) missing();
  const asset = await designs.repository.getAsset(actor.sub, id);
  if (!asset || asset.ownerId !== actor.sub || asset.id !== id || asset.status !== 'ready' ||
      (asset.mediaKind || 'image') !== ref.kind) missing();
  // Copies of catalog media have the same storage key format as uploads. Both catalog and
  // community imports are created with the source draft, never as a later owner upload.
  const origin = asset.designId === design.id ? design :
    await designs.repository.get(actor.sub, asset.designId, { includeArchived: true });
  if (!isDraftUpload(asset, origin)) restricted();
  const bytes = await uploadedMedia(designs, asset, ref.kind, req);
  const effect = cardStudio.backgroundEffect?.assetId === id ? cardStudio.backgroundEffect : null;
  const output = ref.kind === 'image' ? await designImage(bytes, asset, effect) : { bytes, mime: asset.mime };
  // Read outside a Designs transaction and recheck after decoding, even with a one-connection pool.
  if ((await designs.get(actor, designId)).revision !== expectedRevision) conflict();
  await store.read(state => {
    const row = { ownerId: actor.sub, hash: hashOf(bytes), stickerHash: output.stickerHash };
    if (claimedByAnother(state, row) || state.assets.some(item => item.ownerId === actor.sub &&
        (item.hash === row.hash || item.hash === row.stickerHash) && (item.blockedAt || item.status === 'blocked'))) restricted();
  });
  return { bytes: output.bytes, mime: output.mime, name: 'Momevia-' + ref.kind + '-' + id.slice(0, 8),
    ...(effect?.frameDelays ? { playback: { frameDelays: effect.frameDelays, frameSpeed: effect.frameSpeed ?? 1 } } : {}) };
}

export function updateAssetMetadata(state, actor, id, input) {
  const row = activeAsset(state, actor, id);
  const fields = ['name', 'collection', 'expectedRevision'];
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || Object.keys(input).length !== fields.length ||
    !fields.every(field => Object.hasOwn(input, field)) || !Number.isSafeInteger(input.expectedRevision) ||
    input.expectedRevision < 1 || input.expectedRevision >= Number.MAX_SAFE_INTEGER) invalid();
  if (input.expectedRevision !== (row.revision ?? 1)) conflict();
  const name = label(input.name, 1, 80);
  const collection = label(input.collection, 0, 60);
  Object.assign(row, { name, collection, revision: input.expectedRevision + 1, updatedAt: new Date().toISOString() });
  return { asset: metadata(state, row) };
}

export function archiveAsset(state, actor, id, expectedRevision) {
  const row = activeAsset(state, actor, id);
  if (expectedRevision !== undefined && expectedRevision !== (row.revision ?? 1)) conflict();
  row.archivedAt = new Date().toISOString();
  return { archived: true };
}
