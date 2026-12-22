import { randomUUID } from 'node:crypto';
import { localizedError } from '../../../shared/http.mjs';
import { assetRestriction, verifiedBytes } from './assets.mjs';
import { me, publicProfile } from '../profiles.mjs';

function fail(status, code) {
  const key = { 401: 'errors.unauthorized', 403: 'errors.forbidden', 404: 'errors.notFound' }[status] ?? 'errors.validation';
  throw Object.assign(localizedError(status, key), { code });
}
const invalid = () => fail(422, 'CREATOR_STICKER_INVALID');
const missing = () => fail(404, 'CREATOR_STICKER_NOT_FOUND');
const forbidden = () => fail(403, 'CREATOR_FORBIDDEN');
const conflict = () => fail(409, 'CREATOR_STICKER_CONFLICT');

function check(input, fields) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype) invalid();
  if (Object.hasOwn(input, 'priceVnd')) fail(403, 'CREATOR_PRICE');
  if (Object.keys(input).length !== fields.length || !fields.every(key => Object.hasOwn(input, key))) invalid();
  if (fields.includes('expectedRevision') && (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1)) invalid();
}

function response({ id, name, status, revision, distributedAt }) {
  return { sticker: { id, name, status, revision, published: status === 'approved' && distributedAt !== null } };
}

function author(state, row) {
  return publicProfile(state.profiles.find(profile => profile.userId === row.ownerId));
}

function distributable(state, row) {
  const source = state.assets.find(item => item.id === row.assetId && item.ownerId === row.ownerId);
  return source && source.hash === row.hash && !assetRestriction(state, source);
}

export function isPublicSticker(state, row) {
  return row?.status === 'approved' && row.distributedAt !== null && Boolean(author(state, row)) && distributable(state, row);
}

export function submitSticker(state, actor, assetId, input) {
  if (me(state, actor).profile?.status !== 'active') forbidden();
  const pinned = Object.hasOwn(input ?? {}, 'expectedRevision');
  check(input, pinned ? ['confirmed', 'expectedRevision'] : ['confirmed']);
  if (input.confirmed !== true) invalid();
  const source = state.assets.find(item => item.id === assetId && item.ownerId === actor.sub && !item.archivedAt);
  if (!source || !/^[a-f0-9]{64}$/.test(source.hash)) missing();
  if (pinned && input.expectedRevision !== (source.revision ?? 1)) conflict();
  if (source.kind === 'effect') forbidden();
  if (assetRestriction(state, source)) forbidden();
  if (state.stickers.some(row => row.assetId === assetId && ['pending', 'approved'].includes(row.status))) conflict();
  // Freeze the consented title, collection and normalized bytes independently of later library edits.
  const row = { id: randomUUID(), assetId, ownerId: actor.sub, name: source.name, collection: source.collection,
    hash: source.hash, status: 'pending', revision: 1, reason: '', distributedAt: null, submittedAt: new Date().toISOString() };
  state.stickers.unshift(row);
  return response(row);
}

function transition(state, actor, row, decision, status, reason) {
  const revision = row.revision + 1;
  const at = new Date().toISOString();
  state.audit.push({ type: 'sticker', targetId: row.id, actorId: actor.sub, decision, reason,
    from: row.status, to: status, revision, at });
  Object.assign(row, { status, revision, reason, updatedAt: at });
  return response(row);
}

export function decideSticker(state, actor, id, input) {
  if (typeof actor?.sub !== 'string' || !actor.sub.trim()) fail(401, 'CREATOR_AUTH_REQUIRED');
  if (actor.role !== 'admin') forbidden();
  check(input, ['expectedRevision', 'decision', 'reason']);
  const { decision, expectedRevision, reason } = input;
  if (!['approve', 'changes', 'reject', 'hide'].includes(decision) || typeof reason !== 'string' ||
    reason.length > 300 || /[\u0000-\u001f\u007f]/u.test(reason) || (decision !== 'approve' && !reason.trim())) invalid();
  const row = state.stickers.find(item => item.id === id);
  if (!row) missing();
  if (row.ownerId === actor.sub) forbidden();
  if (row.revision !== expectedRevision || row.status !== (decision === 'hide' ? 'approved' : 'pending')) conflict();
  if (decision === 'approve' && (!author(state, row) || !distributable(state, row))) forbidden();
  if (decision === 'approve') row.distributedAt = null;
  const status = { approve: 'approved', changes: 'changes', reject: 'rejected', hide: 'hidden' }[decision];
  return transition(state, actor, row, decision, status, reason.trim());
}

export function publishSticker(state, actor, id, input) {
  if (me(state, actor).profile?.status !== 'active') forbidden();
  check(input, ['expectedRevision']);
  const row = state.stickers.find(item => item.id === id && item.ownerId === actor.sub);
  if (!row) missing();
  if (row.revision !== input.expectedRevision || row.status !== 'approved' || row.distributedAt !== null) conflict();
  if (!distributable(state, row)) forbidden();
  row.distributedAt = new Date().toISOString();
  return transition(state, actor, row, 'publish', 'approved', '');
}

export function hideSticker(state, actor, id, input) {
  if (me(state, actor).profile?.status !== 'active') forbidden();
  check(input, ['expectedRevision']);
  const row = state.stickers.find(item => item.id === id && item.ownerId === actor.sub);
  if (!row) missing();
  if (row.revision !== input.expectedRevision || row.status !== 'approved') conflict();
  return transition(state, actor, row, 'hide', 'hidden', '');
}

export function publicStickers(state) {
  const profiles = new Map(state.profiles.map(profile => [profile.userId, publicProfile(profile)]));
  return { stickers: state.stickers.flatMap(row => {
    const { ownerId, id, name, collection } = row;
    const profile = profiles.get(ownerId);
    return isPublicSticker(state, row) && profile ? [{ id, name, collection, author: profile }] : [];
  }) };
}

export async function stickerBytes(state, id, dir, admin = null) {
  const row = state.stickers.find(item => item.id === id);
  if (!row || !author(state, row)) missing();
  const reviewing = ['pending', 'approved'].includes(row.status) && admin?.role === 'admin' &&
    typeof admin.sub === 'string' && admin.sub.trim() && admin.sub !== row.ownerId;
  if (!isPublicSticker(state, row) && !reviewing) missing();
  if (!distributable(state, row)) forbidden();
  return verifiedBytes(dir, row.hash);
}
