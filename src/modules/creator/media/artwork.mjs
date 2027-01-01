import { renderCover } from './cover.mjs';
import { randomUUID, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { dataPath } from '../../../shared/paths.mjs';
import { localizedError } from '../../../shared/http.mjs';
import { requireAdminPermission } from '../../admin-audit/index.mjs';
import { fields, uuid } from '../../designs/errors.mjs';
import { eligibleImageIds, copyArtwork } from './attachments.mjs';
import { claimedByAnother, isDraftUpload, normalizeImage, processCreatorImage, storeBytes, verifiedBytes } from './assets.mjs';

const dir = () => dataPath('designs', 'creator-artwork');
const missing = () => localizedError(404, 'errors.notFound');
const forbidden = () => localizedError(403, 'errors.forbidden');
const conflict = () => localizedError(409, 'errors.validation');
const invalid = () => localizedError(422, 'errors.validation');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function owner(state, actor) {
  if (actor.role !== 'sender' || !state.profiles.some(p => p.userId === actor.sub && p.status === 'active')) throw forbidden();
}

export function effectPreview(document) {
  const effect = document?.cardStudio?.backgroundEffect;
  if (!effect?.frameDelays) return undefined;
  const { assetId, frameDelays, frameSpeed } = effect;
  return { assetId, frameDelays, frameSpeed };
}

export async function draftArtworkIds(designs, actor, design) {
  if (actor.sub !== design.ownerId) throw missing();
  const ids = eligibleImageIds(design.document.cardStudio);
  if (!ids.length) return [];
  const assets = await designs.repository.draftImages(actor.sub, design.id, ids);
  const uploaded = new Set(assets.filter(asset => isDraftUpload(asset, design)).map(asset => asset.id));
  return ids.filter(id => uploaded.has(id));
}

export function artworkView(state, actor, design, ids) {
  if (actor.sub !== design.ownerId) throw missing();
  const images = ids.map(assetId => {
    const row = state.artworks.find(a => a.ownerId === actor.sub && a.designId === design.id && a.assetId === assetId);
    const effect = effectPreview(design.document);
    return { assetId, id: row?.id, status: row?.status || 'private', reason: row?.reason,
      effect: effect?.assetId === assetId ? effect : undefined };
  });
  return { revision: design.revision, images };
}

export async function prepareArtwork(designs, actor, design, input) {
  fields(input, ['assetId', 'designRevision', 'confirmed']);
  if (input.confirmed !== true) throw invalid();
  if (design.ownerId !== actor.sub || !eligibleImageIds(design.document.cardStudio).includes(input.assetId)) throw missing();
  if (input.designRevision !== design.revision) throw conflict();
  const asset = await designs.repository.getAsset(actor.sub, uuid(input.assetId));
  if (!asset || asset.status !== 'ready' || !isDraftUpload(asset, design) ||
      (asset.mediaKind && asset.mediaKind !== 'image')) throw forbidden();
  const preview = effectPreview(design.document);
  const effect = preview?.assetId === asset.id
    ? { frameDelays: preview.frameDelays, frameSpeed: preview.frameSpeed } : undefined;
  if (effect && (asset.width !== 96 || asset.height !== 96 * effect.frameDelays.length)) throw invalid();
  const bytes = await readFile(designs.assetPath(asset));
  if ('sha256:' + digest(bytes) !== asset.contentHash) throw conflict();
  // Preserve the dimensions of the artwork; cropping transparent borders would move the placement.
  const image = await processCreatorImage('data:' + asset.mime + ';base64,' + bytes.toString('base64'), async decoded => {
    const { hash: stickerHash } = await normalizeImage(decoded.clone());
    const { data, info } = await decoded.raw().toBuffer({ resolveWithObject: true });
    let visible = false;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]) visible = true;
      else data.fill(0, i, i + 3);
    }
    if (!visible) throw invalid();
    const result = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png().toBuffer({ resolveWithObject: true });
    return { ...result, stickerHash };
  });
  if (image.data.length > 2097152) throw localizedError(413, 'errors.payloadTooLarge');
  return { assetId: asset.id, designId: design.id, designRevision: design.revision, ownerId: actor.sub,
    effect, stickerHash: image.stickerHash, width: image.info.width, height: image.info.height, hash: digest(image.data), bytes: image.data };
}

export async function submitArtwork(state, actor, upload) {
  owner(state, actor);
  const { bytes, ...meta } = upload;
  if (meta.ownerId !== actor.sub || digest(bytes) !== meta.hash) throw forbidden();
  const existing = state.artworks.find(a => a.assetId === meta.assetId && a.ownerId === actor.sub);
  if (existing && !['changes', 'rejected'].includes(existing.status)) throw conflict();
  // A Sender's copy of an approved image never grants resale rights.
  if (claimedByAnother(state, meta)) throw forbidden();
  const owned = state.artworks.filter(a => a.ownerId === actor.sub);
  if (owned.length >= 100 || owned.reduce((sum, a) => sum + a.size, bytes.length) > 32 * 1024 * 1024)
    throw localizedError(413, 'errors.payloadTooLarge');
  await storeBytes(dir(), meta.hash, bytes);
  const row = { ...meta, id: randomUUID(), submittedAt: new Date().toISOString(), status: 'pending', revision: 1, size: bytes.length };
  state.artworks.unshift(row);
  state.audit.push({ type: 'artwork', targetId: row.id, actorId: actor.sub, decision: 'submit', at: row.submittedAt });
  return { id: row.id, status: row.status };
}

export async function artworkBytes(state, actor, id) {
  const row = state.artworks.find(a => a.id === id);
  if (!row || (row.ownerId !== actor.sub && actor.role !== 'admin')) throw missing();
  return verifiedBytes(dir(), row.hash);
}

export async function reviewArtwork(state, actor, id, input) {
  requireAdminPermission(actor, 'moderation');
  fields(input, ['expectedRevision','decision','reason']);
  const row = state.artworks.find(a => a.id === id);
  if (!row) throw missing();
  if (row.ownerId === actor.sub) throw forbidden();
  if (row.revision !== input.expectedRevision || row.status !== 'pending') throw conflict();
  if (!['approve','changes','reject'].includes(input.decision) || typeof input.reason !== 'string' ||
      input.reason.length > 300 || (input.decision !== 'approve' && !input.reason.trim())) throw invalid();
  if (input.decision === 'approve') {
    owner(state, { sub: row.ownerId, role: 'sender' });
    if (claimedByAnother(state, row)) throw forbidden();
    await artworkBytes(state, actor, id);
  }
  const at = new Date().toISOString();
  row.status = { approve: 'approved', changes: 'changes', reject: 'rejected' }[input.decision];
  Object.assign(row, { reviewedAt: at, reviewedBy: actor.sub, revision: row.revision + 1, reason: input.reason.trim() });
  state.audit.push({ type: 'artwork', actorId: actor.sub, targetId: row.id, decision: input.decision, revision: row.revision, at, reason: row.reason });
  return { id: row.id, status: row.status, revision: row.revision };
}

export function selectedArtwork(state, actor, design, ids = []) {
  if (!Array.isArray(ids) || ids.length > 20 || new Set(ids).size !== ids.length) throw invalid();
  if (!ids.length) return [];
  owner(state, actor);
  const available = new Set(eligibleImageIds(design.document.cardStudio));
  return ids.map(id => {
    const row = state.artworks.find(a => a.id === id && a.status === 'approved' && a.ownerId === actor.sub &&
      a.designId === design.id && available.has(a.assetId));
    if (!row) throw forbidden();
    const effect = effectPreview(design.document);
    if (effect?.assetId === row.assetId && (row.width !== 96 || row.height !== 96 * effect.frameDelays.length ||
        !row.effect || row.effect.frameDelays.length !== effect.frameDelays.length)) throw invalid();
    const { hash, width, height, assetId } = row;
    return { id, hash, width, height, assetId };
  });
}

export function validArtwork(state, row) {
  const links = row.artwork ?? [];
  return (row.document.assets?.length ?? 0) === links.length && links.every(link =>
    row.document.assets.some(ref => ref.assetId === link.id && ref.kind === 'image') &&
    state.artworks?.some(a => a.id === link.id && a.ownerId === row.ownerId && a.status === 'approved' && a.hash === link.hash));
}

export async function artworkCover(snapshot) {
  const images = new Map();
  for (const link of snapshot.artwork ?? []) {
    const bytes = await verifiedBytes(dir(), link.hash);
    const thumb = await sharp(bytes, { limitInputPixels: 16_000_000 })
      .resize(320, 320, { fit: 'inside', withoutEnlargement: true }).png({ palette: true, effort: 1 }).toBuffer();
    images.set(link.id, { width: link.width, height: link.height, bytes: thumb });
  }
  return renderCover(snapshot.document, images);
}

export function attachToDesign(version) {
  if (!version.artwork?.length) return undefined;
  return (document, record, mediaRoot, mutationId, remaining) =>
    copyArtwork(document, version.artwork, record, mediaRoot, mutationId, dir(), remaining);
}
