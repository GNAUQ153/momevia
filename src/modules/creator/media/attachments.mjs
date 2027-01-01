import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { cardStudioAssetIds, enclosedStickerKeys, envelopeLayers, ITEM_LAYER_MAX, remapCardMedia, STICKER_IDS, stickerById, UPLOADED_STICKER, validateCardStudio } from '../../../../web/js/shared/card-studio/index.js';
import { localizedError } from '../../../shared/http.mjs';
import { stableAssetId, artworkStorageKey } from '../../designs/assets.service.mjs';
import { setLayoutFromDraft } from '../../studio-catalog/set-layout.mjs';
import { verifiedBytes } from './assets.mjs';

const stock = new Set(STICKER_IDS);
const surfaceKeys = ['imageOpacity', 'imageZoom', 'focusX', 'focusY'];
const position = ['x', 'y', 'packagePosition', 'rotation', 'layer'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pick = (item, keys) => Object.fromEntries(keys.filter(key => Object.hasOwn(item, key)).map(key => [key, item[key]]));
const invalid = () => { throw Object.assign(localizedError(422, 'errors.validation'), { code: 'CREATOR_ARTWORK_INVALID' }); };
const conflict = () => { throw Object.assign(localizedError(409, 'errors.validation'), { code: 'CREATOR_ARTWORK_CONFLICT' }); };

function checkLinks(links) {
  if (!Array.isArray(links) || links.length > 20) invalid();
  const ids = new Set();
  for (const link of links) {
    if (typeof link?.id !== 'string' || !uuid.test(link.id) || ids.has(link.id) ||
      typeof link.hash !== 'string' || !/^[a-f0-9]{64}$/.test(link.hash) ||
      ![link.width, link.height].every(n => Number.isInteger(n) && n > 0 && n <= 8192) ||
      link.width * link.height > 16_000_000) invalid();
    ids.add(link.id);
  }
  return ids;
}

function elementImages(items) {
  return items.flatMap(({ hidden, type, props }) => {
    if (hidden) return [];
    if (type === 'image' || (type === 'sticker' && props.sticker === UPLOADED_STICKER)) return [props.assetId];
    if (type === 'sticker' && stock.has(props.sticker)) return props.photoAssetIds ?? [];
    return [];
  });
}

function pageImages(card) {
  return [card.assetId, ...elementImages(card.elements)];
}

export function eligibleImageIds(studio) {
  if (!studio) return [];
  const { envelope, background, backgroundEffect, liner, card, items, pages } = studio;
  const ids = [envelope.assetId, liner.assetId, background.assetId, backgroundEffect?.assetId,
    ...elementImages(envelope.stickers), ...pageImages(card)];
  for (const page of pages ?? []) if (page.card) ids.push(...pageImages(page.card));
  if (items.paper) ids.push(...pageImages(items.paper.card));
  if (items.photo) ids.push(items.photo.assetId, ...(items.photo.photoAssetIds ?? []));
  for (const key of enclosedStickerKeys(items)) {
    if (items[key].stickerId === UPLOADED_STICKER) ids.push(items[key].assetId);
  }
  for (const item of items.decor?.stickers ?? []) if (item.stickerId === UPLOADED_STICKER) ids.push(item.assetId);
  return [...new Set(ids.filter(Boolean))];
}

function restoreSurface(target, source, selected, keys = surfaceKeys) {
  if (!source || !selected.has(source.assetId)) return;
  if (!target) invalid();
  Object.assign(target, pick(source, keys), { assetId: selected.get(source.assetId) });
}

// Walk the original stacking order, consuming only the elements kept by setLayoutFromDraft.
// Never copy an entire draft element or use its private id as a public identifier.
function restoreElements(clean, originals, selected, nextId) {
  const output = [];
  let index = 0;
  for (const item of originals) {
    const { type, props, hidden } = item;
    if (type === 'sticker' && props.sticker === UPLOADED_STICKER) {
      const assetId = selected.get(props.assetId);
      if (!hidden && assetId) output.push({ id: nextId(), type, ...pick(item, ['x', 'y', 'width', 'height', 'rotation', 'surface']),
        props: { sticker: UPLOADED_STICKER, assetId, ...pick(props, ['color', 'accent', 'tint', 'opacity', 'animate', 'flipX']) } });
      continue;
    }
    if (!['image', 'text', 'shape', 'sticker'].includes(type)) continue;
    const target = clean[index];
    if (type === 'sticker' && (!stock.has(props.sticker) || target?.props.sticker !== stickerById(props.sticker)?.id)) continue;
    if (target?.type !== type) invalid();
    if (!hidden && type === 'image' && selected.has(props.assetId)) target.props.assetId = selected.get(props.assetId);
    if (!hidden && type === 'sticker' && props.photoAssetIds) {
      const photos = props.photoAssetIds.map(id => selected.get(id)).filter(Boolean);
      if (photos.length) target.props.photoAssetIds = photos;
    }
    output.push(target);
    index++;
  }
  if (index !== clean.length) invalid();
  return output;
}

function restoreInserts(target, studio, selected, nextId) {
  const { decor, photo, paper } = studio.items;
  for (const key of enclosedStickerKeys(studio.items)) {
    const sticker = studio.items[key];
    if (sticker.stickerId !== UPLOADED_STICKER || !selected.has(sticker.assetId)) continue;
    target[key] = { kind: 'sticker', stickerId: UPLOADED_STICKER, assetId: selected.get(sticker.assetId),
      ...pick(sticker, [...position, 'size', 'tint', 'opacity', 'flipX', 'animate']) };
  }
  const stickers = (decor?.stickers ?? []).filter(row => row.stickerId === UPLOADED_STICKER && selected.has(row.assetId))
    .map(row => ({ id: nextId(), stickerId: UPLOADED_STICKER, assetId: selected.get(row.assetId),
      ...pick(row, ['x', 'y', 'packagePosition', 'layer', 'tint', 'opacity', 'effect']) }));
  if (stickers.length) target.decor = { kind: 'decor', stickers };
  if (photo) {
    const photos = (photo.photoAssetIds ?? [photo.assetId]).map(id => selected.get(id)).filter(Boolean);
    if (photos.length) target.photo = { kind: 'photo', assetId: photos[0], ...pick(photo, [...position, 'frame']),
      ...(photos.length > 1 ? { photoAssetIds: photos } : {}) };
  }
  if (paper && pageImages(paper.card).some(id => selected.has(id))) {
    const source = { ...studio, card: paper.card, pages: undefined };
    const { card } = setLayoutFromDraft({ cardStudio: source }, stock);
    delete card.ink;
    for (const item of card.elements) item.id = nextId();
    card.elements = restoreElements(card.elements, paper.card.elements, selected, nextId).filter(item => item.type !== 'text');
    restoreSurface(card, paper.card, selected);
    target.paper = { kind: 'paper', ...pick(paper, position), card };
  }
}

// The caller resolves ownership, consent and approval against server records before passing these links.
export function attachArtwork(layout, originalCardStudio, links) {
  const ids = checkLinks(links);
  if (!links.length) return [];
  const studio = originalCardStudio;
  const eligible = new Set(eligibleImageIds(studio));
  const originalIds = new Set(cardStudioAssetIds(studio));
  const selected = new Map();
  for (const { assetId, id } of links) {
    if (!eligible.has(assetId) || selected.has(assetId) || originalIds.has(id)) invalid();
    selected.set(assetId, id);
  }
  const clean = structuredClone(layout);
  delete clean.envelope.letter;
  let serial = 0;
  const nextId = () => 'artwork_' + ++serial;
  for (const key of ['envelope', 'liner', 'background']) restoreSurface(clean[key], studio[key], selected);
  restoreSurface(clean.backgroundEffect, studio.backgroundEffect, selected, ['imageSize', 'motion', 'frameDelays', 'frameSpeed']);
  clean.envelope.stickers = restoreElements(clean.envelope.stickers, studio.envelope.stickers, selected, nextId);
  function restorePage(target, card) {
    if (!target) invalid();
    delete target.ink;
    for (const element of target.elements) {
      if (element.type !== 'text') continue;
      delete element.props.suffix;
      delete element.props.emphasis;
    }
    restoreSurface(target, card, selected);
    target.elements = restoreElements(target.elements, card.elements, selected, nextId);
  }
  restorePage(clean.card, studio.card);
  for (const [index, page] of (studio.pages ?? []).entries()) {
    if (page.card) restorePage(clean.pages?.[index]?.card, page.card);
  }
  restoreInserts(clean.items, studio, selected, nextId);
  // Nếu mọi lớp đã dành cho vật phẩm, giữ thẻ chính ẩn như trong bản nháp.
  if (!studio.items.card.enabled && envelopeLayers(clean).length > ITEM_LAYER_MAX) clean.items.card.enabled = false;
  validateCardStudio(clean, { assetIds: ids });
  const refs = new Set(cardStudioAssetIds(clean));
  if (refs.size !== ids.size || [...ids].some(id => !refs.has(id))) invalid();
  Object.assign(layout, clean);
  return [...ids].map(assetId => ({ assetId, kind: 'image' }));
}

async function pin(staged, final, bytes) {
  try { await fs.link(staged, final); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const stat = await fs.lstat(final);
    if (!stat.isFile() || stat.size !== bytes.length || !(await fs.readFile(final)).equals(bytes)) conflict();
  }
}

export async function copyArtwork(document, links, record, mediaRoot, mutationId, dir, remaining = Infinity) {
  const ids = checkLinks(links);
  const refs = new Set(cardStudioAssetIds(document.cardStudio));
  if (refs.size !== ids.size || [...refs].some(id => !ids.has(id)) ||
    document.assets.length !== ids.size || new Set(document.assets.map(ref => ref.assetId)).size !== ids.size ||
    document.assets.some(ref => ref.kind !== 'image' || !ids.has(ref.assetId))) invalid();
  if (!ids.size) return [];
  const mapping = new Map();
  const files = [];
  try {
    await fs.mkdir(mediaRoot, { recursive: true });
    for (const link of links) {
      const bytes = await verifiedBytes(dir, link.hash);
      if (bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') invalid();
      const meta = await sharp(bytes, { limitInputPixels: 16_000_000 }).metadata().catch(() => null);
      if (meta?.format !== 'png' || meta.width !== link.width || meta.height !== link.height || (meta.pages ?? 1) !== 1) invalid();
      const id = stableAssetId(record.ownerId, mutationId, 'community-artwork:' + link.id);
      remaining -= bytes.length;
      if (remaining < 0) throw Object.assign(localizedError(413, 'errors.payloadTooLarge'), { code: 'ASSET_QUOTA' });
      const storageKey = artworkStorageKey(record.ownerId, id);
      const final = path.join(mediaRoot, storageKey);
      const staged = final + '.' + randomUUID() + '.pending';
      const asset = { id, mediaKind: 'image', mime: 'image/png', storageKey, status: 'ready', bytes: bytes.length,
        width: meta.width, height: meta.height, contentHash: 'sha256:' + link.hash, ownerId: record.ownerId,
        designId: record.id, createdAt: record.createdAt };
      mapping.set(link.id, id);
      const handle = await fs.open(staged, 'wx', 0o600);
      files.push({ staged, final, asset, bytes });
      try { await handle.writeFile(bytes); } finally { await handle.close(); }
    }
    // The staging file is a separate copy, never a hard link back to the Creator's private media.
    for (const file of files) await pin(file.staged, file.final, file.bytes);
  } finally {
    for (const file of files) await fs.rm(file.staged, { force: true });
  }
  remapCardMedia(document.cardStudio, mapping);
  document.assets = document.assets.map(({ assetId, kind }) => ({ assetId: mapping.get(assetId), kind }));
  return files.map(file => file.asset);
}
