import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { localizedError } from '../../shared/http.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { hash } from '../designs/document-hash.mjs';
import { fields } from '../designs/errors.mjs';
import { artworkCover, validArtwork } from './media/artwork.mjs';
import { assetRestriction, claimedByAnother, verifiedBytes } from './media/assets.mjs';
import { costFor, salesConfigured } from './ledger.mjs';
import { seller } from './subscription.mjs';

const invalid = () => { throw localizedError(422, 'errors.validation'); };
const conflict = () => { throw localizedError(409, 'errors.validation'); };
const denied = () => { throw localizedError(403, 'errors.forbidden'); };
const missing = () => { throw localizedError(404, 'errors.notFound'); };
const scope = 'one-design-per-item-v1';

function label(value, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max ||
      /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) invalid();
  return value.trim();
}

function enabled(state) {
  const flags = state.flags;
  return salesConfigured(flags) && flags.assets === true && flags.accepting !== false && flags.publicationIntake !== false;
}

export function requireBundleSeller(state, ownerId) {
  if (!enabled(state) || !seller(state, ownerId).canSell) denied();
}

export function ownedBundle(state, actor, id, revision) {
  if (actor?.role !== 'sender' || !state.flags?.profiles) denied();
  const row = state.bundles?.find(bundle => bundle.id === id && bundle.ownerId === actor.sub);
  if (!row) missing();
  if (row.revision !== revision) conflict();
  return row;
}

// Only the source owner can select an item. Approval of a bundle never publishes
// a library file to /community/stickers or changes a work's own publication.
function sourcePin(state, ownerId, kind, row) {
  if (!row || row.ownerId !== ownerId || row.blockedAt || row.status === 'blocked') return null;
  const id = row.id;
  const revision = row.revision ?? 1;
  if (kind === 'work') {
    if (row.status !== 'approved' || !state.works.some(work => work.id === row.workId && work.ownerId === ownerId) ||
        !validArtwork(state, row) || row.digest !== hash(row.document)) return null;
    return { kind, id, revision, workId: row.workId, title: row.title, mode: row.mode,
      digest: row.digest, artworkDigest: hash(row.artwork ?? []), scope };
  }
  if (kind === 'sticker') {
    if (row.kind === 'effect' || row.archivedAt || assetRestriction(state, row) ||
        state.stickers.some(s => s.assetId === id && s.status === 'hidden' && s.reason)) return null;
  } else if (row.status !== 'approved' || kind !== (row.effect ? 'effect' : 'image') || claimedByAnother(state, row)) return null;
  if (!/^[a-f0-9]{64}$/.test(row.hash)) return null;
  return { kind, id, revision, hash: row.hash, width: row.width, height: row.height, scope,
    title: kind === 'sticker' ? row.name : '',
    ...(row.effect ? { effect: structuredClone(row.effect) } : {}) };
}

function resolvePin(state, ownerId, { kind, id }) {
  const rows = kind === 'work' ? state.versions : kind === 'sticker' ? state.assets : state.artworks;
  return sourcePin(state, ownerId, kind, rows.find(item => item.id === id));
}

function itemView({ kind, id, revision, title, mode, effect }) {
  return { kind, id, revision, title, mode, effect };
}

export function bundleView(row) {
  const { id, revision, title, description, topic, style, priceVnd, status, reason, versionId, publishedVersionId,
    scope, itemReviews, rightsAt } = row;
  return { id, revision, title, description, topic, style, priceVnd, status, reason, versionId, publishedVersionId,
    scope, rightsAt, itemReviews, items: row.items.map(itemView) };
}

export function bundleLibrary(state, actor) {
  if (actor?.role !== 'sender' || !state.flags?.profiles ||
      !state.profiles.some(row => row.userId === actor.sub)) denied();
  const bundles = (state.bundles ?? []).filter(row => row.ownerId === actor.sub).map(bundleView);
  const candidates = [];
  const canEdit = enabled(state) && seller(state, actor.sub).canSell;
  if (canEdit) {
    const add = (kind, row) => {
      const pin = sourcePin(state, actor.sub, kind, row);
      if (pin) candidates.push(itemView(pin));
    };
    for (const row of state.versions) add('work', row);
    for (const row of state.assets) add('sticker', row);
    for (const row of state.artworks) add(row.effect ? 'effect' : 'image', row);
  }
  return { bundles, candidates, canEdit };
}

export function saveBundle(state, actor, input) {
  if (actor?.role !== 'sender') denied();
  requireBundleSeller(state, actor.sub);
  fields(input, ['id', 'expectedRevision', 'title', 'description', 'topic', 'style', 'priceVnd', 'items', 'rights']);
  const { id, expectedRevision, priceVnd } = input;
  if (input.rights !== true || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 0xFFFFFFFF ||
      (id === null && expectedRevision !== 0) || !Number.isSafeInteger(priceVnd) || priceVnd < 0 || priceVnd > 999_999_999 ||
      !Array.isArray(input.items)) invalid();
  const prior = id === null ? null : ownedBundle(state, actor, id, expectedRevision);
  const seen = new Set();
  const items = input.items.map(item => {
    fields(item, ['kind', 'id', 'revision']);
    const pin = resolvePin(state, actor.sub, item);
    if (!pin) denied();
    if (pin.revision !== item.revision) conflict();
    const key = pin.kind === 'work' ? pin.workId : pin.hash;
    if (seen.has(key)) invalid();
    seen.add(key);
    return pin;
  });
  const row = { kind: 'bundle', id: prior?.id ?? randomUUID(), ownerId: actor.sub, revision: expectedRevision + 1,
    title: label(input.title, 2, 80), description: label(input.description, 0, 600), topic: label(input.topic, 0, 50),
    style: label(input.style, 0, 50), priceVnd, items, scope, rightsAt: new Date().toISOString(), status: 'draft',
    versionId: null, publishedVersionId: prior?.publishedVersionId ?? null, reason: '', itemReviews: [] };
  if (prior) Object.assign(prior, row);
  else (state.bundles ??= []).unshift(row);
  return { bundle: bundleView(row) };
}

function content(row) {
  const { kind, ownerId, title, description, topic, style, priceVnd, items, scope, rightsAt } = row;
  return { kind, ownerId, title, description, topic, style, priceVnd, items, scope, rightsAt };
}

export function intactBundle(version) {
  return version?.kind === 'bundle' && version.scope === scope && Number.isSafeInteger(version.priceVnd) &&
    version.priceVnd > 0 && version.priceVnd <= 999_999_999 && version.items.length > 0 &&
    version.digest === hash(content(version));
}

export function validBundle(state, version) {
  return intactBundle(version) && version.items.every(pin => {
    const current = resolvePin(state, version.ownerId, pin);
    if (!current) return false;
    // Renaming a private library entry changes its revision. Keep enforcing
    // the reviewed bytes and rights without tying a live offer to that name.
    if (version.status === 'approved' && pin.kind === 'sticker') {
      current.title = pin.title;
      current.revision = pin.revision;
    }
    return hash(current) === hash(pin);
  });
}

export function bundleSnapshot(state, bundle) {
  requireBundleSeller(state, bundle.ownerId);
  if (!bundle.priceVnd || !bundle.items.length) invalid();
  const version = { ...structuredClone(content(bundle)), id: randomUUID(), workId: bundle.id, workRevision: bundle.revision,
    revision: 1, status: 'pending', reason: '', digest: hash(content(bundle)), submittedAt: new Date().toISOString() };
  if (!validBundle(state, version)) conflict();
  return version;
}

export function checkBundlePublication(state, bundle, version) {
  requireBundleSeller(state, bundle.ownerId);
  if (costFor(state, bundle.id)?.ownerId !== bundle.ownerId) denied();
  if (version.digest !== hash(content(bundle)) || !validBundle(state, version)) conflict();
}

export function publishedBundle(state, bundle, version) {
  const flags = state.flags;
  return salesConfigured(flags) && (flags.assets || flags.assetDistribution) &&
    bundle?.kind === 'bundle' && version?.status === 'approved' &&
    bundle.publishedVersionId === version.id && version.ownerId === bundle.ownerId && version.workId === bundle.id &&
    seller(state, bundle.ownerId).canSell && costFor(state, bundle.id)?.ownerId === bundle.ownerId && validBundle(state, version);
}

export function liveBundle(state, id) {
  const bundle = state.bundles?.find(row => row.id === id);
  const version = state.bundleVersions?.find(row => row.id === bundle?.publishedVersionId);
  if (!publishedBundle(state, bundle, version)) missing();
  return version;
}

// Private library names, source IDs, fingerprints, and raw files stay off the public listing.
export function publicBundle(version) {
  const { kind, title, description, topic, style, priceVnd, scope } = version;
  const items = version.items.map(({ kind, title }) => ({ kind, title: kind === 'work' ? title : '' }));
  return { kind, title, description, topic, style, priceVnd, scope, items,
    mode: version.items.find(pin => pin.mode)?.mode, fields: [], collection: '' };
}

export function bundleMediaDir(kind) {
  return dataPath('designs', kind === 'sticker' ? 'creator-assets' : 'creator-artwork');
}

export async function checkBundleMedia(state, version, checkResources) {
  for (const pin of version.items) {
    if (pin.kind === 'work') {
      const work = state.versions.find(row => row.id === pin.id);
      if (!work || work.ownerId !== version.ownerId || work.digest !== pin.digest) conflict();
      await checkResources(work.document);
      for (const link of work.artwork ?? []) await verifiedBytes(bundleMediaDir('image'), link.hash);
    } else await verifiedBytes(bundleMediaDir(pin.kind), pin.hash);
  }
}

export async function bundleItemPreview(state, pin, publicCover = false) {
  if (!pin) missing();
  if (pin.kind === 'work') {
    const work = state.versions.find(row => row.id === pin.id && row.digest === pin.digest);
    if (!work || hash(work.document) !== pin.digest) missing();
    return artworkCover(work);
  }
  const bytes = await verifiedBytes(bundleMediaDir(pin.kind), pin.hash);
  if (!publicCover) return bytes;
  const image = sharp(bytes, { limitInputPixels: 16_000_000 });
  if (pin.effect) image.extract({ left: 0, top: 0, width: 96, height: 96 });
  return image.resize(240, 240, { fit: 'contain', background: '#fff8ef' }).flatten({ background: '#fff8ef' })
    .png({ palette: true }).toBuffer();
}

export function candidatePreview(state, actor, params) {
  if (actor?.role !== 'sender') denied();
  requireBundleSeller(state, actor.sub);
  return bundleItemPreview(state, resolvePin(state, actor.sub, params));
}
