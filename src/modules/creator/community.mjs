import { validArtwork } from './media/artwork.mjs';
import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { hash } from '../designs/document-hash.mjs';
import { publicProfile } from './profiles.mjs';
import { costFor, salesConfigured } from './ledger.mjs';
import { seller } from './subscription.mjs';
import { ownedWork, workSummary } from './works.mjs';
import { bundleSnapshot, bundleView, checkBundlePublication, liveBundle, ownedBundle, publicBundle,
  publishedBundle, requireBundleSeller, validBundle } from './bundles.mjs';

function fail(status, code) {
  const key = { 401: 'errors.unauthorized', 403: 'errors.forbidden', 404: 'errors.notFound' }[status] ?? 'errors.validation';
  throw Object.assign(localizedError(status, key), { code });
}
const invalid = () => fail(422, 'COMMUNITY_INVALID');
const forbidden = () => fail(403, 'COMMUNITY_FORBIDDEN');
const missing = () => fail(404, 'COMMUNITY_NOT_FOUND');
const conflict = () => fail(409, 'WORK_CONFLICT');
const now = () => new Date().toISOString();

function requireRole(actor, role) {
  if (typeof actor?.sub !== 'string' || !actor.sub.trim()) fail(401, 'CREATOR_AUTH_REQUIRED');
  if (actor.role !== role) forbidden();
}

function exact(input, keys) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype) invalid();
  if (Object.hasOwn(input, 'priceVnd')) fail(403, 'CREATOR_PRICE');
  if (Object.keys(input).length !== keys.length || !keys.every(key => Object.hasOwn(input, key))) invalid();
  if (keys.includes('expectedRevision') && (!Number.isSafeInteger(input.expectedRevision) ||
      input.expectedRevision < 1 || input.expectedRevision >= 0xFFFFFFFF)) invalid();
}

function text(value, min, max) {
  if (typeof value !== 'string' || value.length > max || value.trim().length < min || /[\u0000-\u001f\u007f]/u.test(value)) invalid();
  return value.trim();
}

function activeOwner(state, ownerId) {
  return state.profiles.find(profile => profile.userId === ownerId && profile.status === 'active');
}

function checkOffer(state, row) {
  if (row.priceVnd !== 0 && (!salesConfigured(state.flags) || !Number.isSafeInteger(row.priceVnd) ||
      row.priceVnd < 1 || row.priceVnd > 999_999_999 || !seller(state, row.ownerId).canSell)) fail(403, 'CREATOR_PRICE');
  if (!validArtwork(state, row) || row.digest !== hash(row.document)) conflict();
}

function workDetails({ title, topic, style, collection, fields, mode, priceVnd }) {
  return { title, topic, style, collection, fields: [...fields], mode, priceVnd };
}

function result(work) {
  return work.kind === 'bundle' ? { bundle: structuredClone(bundleView(work)) } : { work: structuredClone(workSummary(work)) };
}

export function submit(state, actor, id, input, bundle = false) {
  requireRole(actor, 'sender');
  exact(input, ['expectedRevision', 'confirmed']);
  if (input.confirmed !== true) invalid();
  const work = (bundle ? ownedBundle : ownedWork)(state, actor, id, input.expectedRevision);
  if (!activeOwner(state, actor.sub)) forbidden();
  if (work.status !== 'draft') conflict();
  const version = bundle ? bundleSnapshot(state, work) : workSnapshot(state, work);
  const versions = bundle ? (state.bundleVersions ??= []) : state.versions;
  versions.unshift(version);
  if (bundle) state.audit.push({ type: 'bundle', decision: 'submit', actorId: actor.sub, targetId: version.id,
    workId: work.id, revision: work.revision, priceVnd: version.priceVnd, at: version.submittedAt });
  Object.assign(work, { status: 'pending', reason: '', versionId: version.id, revision: work.revision + 1 });
  return { versionId: version.id, ...result(work) };
}

function workSnapshot(state, work) {
  checkOffer(state, work);
  const studio = work.document.cardStudio;
  const elements = [studio.card, ...(studio.pages || []).map(page => page.card).filter(Boolean)].flatMap(page => page.elements);
  for (const field of work.fields) {
    const slot = elements.some(item => field === 'photo' ? item.type === 'image' :
      item.type === 'text' && item.props.binding === field);
    if (!slot) fail(422, 'CREATOR_MISSING_' + field);
  }
  return { ...workDetails(work), id: randomUUID(), workId: work.id, ownerId: work.ownerId,
    artwork: structuredClone(work.artwork ?? []), document: structuredClone(work.document), digest: work.digest, workRevision: work.revision, revision: 1,
    rightsAt: work.rightsAt, submittedAt: now(), status: 'pending', reason: '' };
}

function decision(state, actor, row, input, type, status) {
  if (!row) missing();
  if (actor.sub === row.ownerId || actor.sub === row.userId) forbidden();
  const required = type === 'bundle' && input.decision === 'hide' ? 'approved' : 'pending';
  if (row.status !== required || row.revision !== input.expectedRevision) conflict();
  const reason = text(input.reason, input.decision === 'approve' ? 0 : 1, 300);
  const revision = row.revision + 1;
  const at = now();
  state.audit.push({ type, targetId: row.id, workId: row.workId, actorId: actor.sub, decision: input.decision,
    reason, from: row.status, to: status, revision, at });
  Object.assign(row, { revision, status, reviewedAt: at, reviewedBy: actor.sub, reviewReason: reason });
}

function bundleReviews(state, version, input) {
  if (input.decision === 'approve') {
    requireBundleSeller(state, version.ownerId);
    if (!validBundle(state, version)) conflict();
  }
  if (!Array.isArray(input.items) || input.items.length !== version.items.length) invalid();
  return input.items.map((item, index) => {
    exact(item, ['id', 'decision', 'reason']);
    if (item.id !== version.items[index].id || !['approve', 'reject', 'changes'].includes(item.decision) ||
        (input.decision === 'approve' && item.decision !== 'approve')) invalid();
    return { id: item.id, decision: item.decision, reason: text(item.reason, item.decision === 'approve' ? 0 : 1, 300) };
  });
}

export function decide(state, actor, versionId, input, bundle = false) {
  requireRole(actor, 'admin');
  const block = bundle && input?.decision === 'hide';
  exact(input, ['expectedRevision', 'decision', 'reason', ...(bundle && !block ? ['items'] : [])]);
  if (!block && !['approve', 'changes', 'reject'].includes(input.decision)) invalid();
  const version = (bundle ? state.bundleVersions : state.versions)?.find(row => row.id === versionId);
  if (!version) missing();
  const work = (bundle ? state.bundles : state.works)?.find(row => row.id === version.workId && row.ownerId === version.ownerId);
  if (!work || (input.decision === 'approve' && !activeOwner(state, version.ownerId))) missing();
  if (actor.sub === version.ownerId) forbidden();
  const reviews = bundle && !block ? bundleReviews(state, version, input) : null;
  if (!bundle) {
    if (input.decision === 'approve') checkOffer(state, version);
    else if (version.digest !== hash(version.document)) conflict();
  }
  const status = { approve: 'approved', changes: 'changes', reject: 'rejected', hide: 'hidden' }[input.decision];
  decision(state, actor, version, input, bundle ? 'bundle' : 'version', status);
  version.reason = version.reviewReason;
  if (reviews) version.itemReviews = reviews;
  if (block) withdrawBlocked(work, version, version.reason);
  // A decision on a previous snapshot must never replace the current draft or publication.
  if (work.versionId === version.id && work.status === 'pending') {
    Object.assign(work, { status, reason: version.reason, revision: work.revision + 1, ...(reviews ? { itemReviews: reviews } : {}) });
  }
  return { versionId, status };
}

export function publish(state, actor, workId, input, bundle = false) {
  requireRole(actor, 'sender');
  exact(input, ['versionId', 'expectedRevision']);
  const work = (bundle ? ownedBundle : ownedWork)(state, actor, workId, input.expectedRevision);
  if (!activeOwner(state, actor.sub)) forbidden();
  const version = (bundle ? state.bundleVersions : state.versions)?.find(row => row.id === input.versionId && row.ownerId === actor.sub && row.workId === workId);
  if (!version) missing();
  if (work.versionId !== version.id || !['approved', 'hidden'].includes(work.status) || version.status !== 'approved') conflict();
  if (bundle) checkBundlePublication(state, work, version);
  else {
    if (version.digest !== work.digest || hash(work.artwork ?? []) !== hash(version.artwork ?? []) || hash(workDetails(work)) !== hash(workDetails(version))) conflict();
    checkOffer(state, work);
    checkOffer(state, version);
    if (work.priceVnd && costFor(state, work.id)?.ownerId !== actor.sub) forbidden();
  }
  Object.assign(work, { publishedVersionId: version.id, publishedAt: now(), status: 'published', revision: work.revision + 1 });
  return result(work);
}

function unpublish(work) {
  if (work.status === 'published') work.status = 'hidden';
  work.publishedVersionId = null;
  work.revision++;
}

export function hide(state, actor, workId, input, bundle = false) {
  requireRole(actor, 'sender');
  exact(input, ['expectedRevision']);
  const work = (bundle ? ownedBundle : ownedWork)(state, actor, workId, input.expectedRevision);
  if (!activeOwner(state, actor.sub)) forbidden();
  if (!work.publishedVersionId) conflict();
  unpublish(work);
  return result(work);
}

function published(state, work, version) {
  return version && validArtwork(state, version) && version.workId === work.id && version.ownerId === work.ownerId &&
    version.id === work.publishedVersionId && version.status === 'approved' && (version.priceVnd === 0 ||
      (salesConfigured(state.flags) && Number.isSafeInteger(version.priceVnd) && version.priceVnd > 0 && version.priceVnd <= 999_999_999 &&
      seller(state, work.ownerId).canSell && costFor(state, work.id)?.ownerId === work.ownerId));
}

export function live(state, workId) {
  const work = state.works.find(row => row.id === workId);
  if (!work || !activeOwner(state, work.ownerId)) missing();
  const version = state.versions.find(row => row.id === work.publishedVersionId);
  if (!published(state, work, version) || hash(version.document) !== version.digest) missing();
  return version;
}

function fold(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

function pageNumber(value, min, max) {
  if (typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value)) value = Number(value);
  if (!Number.isSafeInteger(value) || value < min || value > max) invalid();
  return value;
}

function filters(query, actor) {
  const keys = ['id', 'handle', 'q', 'kind', 'mode', 'price', 'following', 'saved', 'offset', 'limit'];
  if (!query || Object.getPrototypeOf(query) !== Object.prototype || Object.keys(query).some(key => !keys.includes(key))) invalid();
  const { id, handle, q = '', kind, mode, price, following, saved, offset = 0, limit = 24 } = query;
  if (kind && !['bundle', 'work'].includes(kind)) invalid();
  if (mode && !['greeting', 'invitation'].includes(mode)) invalid();
  if (price && !['free', 'paid'].includes(price)) invalid();
  for (const value of [following, saved]) if (value !== undefined && value !== '1') invalid();
  if (following || saved) requireRole(actor, 'sender');
  return { id: id === undefined ? null : text(id, 1, 100), handle: handle === undefined ? null : text(handle, 1, 30).toLowerCase(),
    q: fold(text(q, 0, 120)), kind, mode, price, following, saved,
    offset: pageNumber(offset, 0, 1_000_000), limit: pageNumber(limit, 1, 100) };
}

function groupIds(rows, key, value) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[key])) groups.set(row[key], new Set());
    groups.get(row[key]).add(row[value]);
  }
  return groups;
}

export function browse(state, actor, query = {}, inactive = new Set()) {
  const filter = filters(query, actor);
  const profiles = new Map(state.profiles.filter(row => row.status === 'active').map(row => [row.userId, row]));
  const author = filter.handle && state.profiles.find(row => row.status === 'active' && row.handle === filter.handle);
  if (filter.handle && !author) missing();
  const products = [...state.works, ...(state.bundles ?? [])];
  const versions = new Map([...state.versions, ...(state.bundleVersions ?? [])].map(row => [row.id, row]));
  const owners = new Map(products.map(row => [row.id, row.ownerId]));
  const uses = groupIds(state.usage.filter(row => row.designId && row.userId !== owners.get(row.workId) &&
    versions.get(row.versionId)?.workId === row.workId), 'workId', 'designId');
  const savedBy = groupIds(state.saves.filter(row => row.userId !== owners.get(row.workId)), 'workId', 'userId');
  const followers = groupIds(state.follows.filter(row => row.userId !== row.ownerId), 'ownerId', 'userId');
  const matches = [];
  let authorUses = 0;
  for (const work of products) {
    const profile = profiles.get(work.ownerId);
    const version = versions.get(work.publishedVersionId);
    const bundle = work.kind === 'bundle';
    if (!profile || (author && profile !== author) || (version?.priceVnd && inactive.has(work.ownerId)) ||
        !(bundle ? publishedBundle : published)(state, work, version)) continue;
    const count = uses.get(work.id)?.size ?? 0;
    authorUses += count;
    if (filter.kind && filter.kind !== (bundle ? 'bundle' : 'work')) continue;
    if (filter.id && work.id !== filter.id || filter.mode && (bundle
      ? !version.items.some(item => item.mode === filter.mode) : filter.mode !== version.mode) ||
        filter.price === 'paid' && !version.priceVnd || filter.price === 'free' && version.priceVnd) continue;
    const saves = savedBy.get(work.id);
    const saved = saves?.has(actor?.sub) ?? false;
    if (filter.saved && !saved || filter.following && !followers.get(work.ownerId)?.has(actor.sub)) continue;
    const terms = [version.title, version.topic, version.style, version.collection, version.description, profile.name, profile.handle];
    if (filter.q && !fold(terms.join(' ')).includes(filter.q)) continue;
    matches.push({ work, version, profile, count, saved, saves: saves?.size ?? 0 });
  }
  matches.sort((a, b) => b.work.publishedAt.localeCompare(a.work.publishedAt) || a.work.id.localeCompare(b.work.id));
  const works = matches.slice(filter.offset, filter.offset + filter.limit).map(({ work, version, profile, count, saved, saves }) =>
    ({ id: work.id, versionId: version.id, ...(work.kind === 'bundle' ? publicBundle(version) : workDetails(version)),
      author: publicProfile(profile), following: followers.get(work.ownerId)?.has(actor?.sub) ?? false, saved, saves, uses: count }));
  return { works, total: matches.length, author: author ? { ...publicProfile(author),
    following: followers.get(author.userId)?.has(actor?.sub) ?? false,
    followers: followers.get(author.userId)?.size ?? 0, uses: authorUses } : null };
}

function toggle(rows, index, input, row) {
  if (typeof input.enabled !== 'boolean') invalid();
  if (!input.enabled && index >= 0) rows.splice(index, 1);
  if (input.enabled && index < 0) rows.push(row);
  return input.enabled;
}

export function interact(state, actor, kind, input) {
  requireRole(actor, 'sender');
  const userId = actor.sub;
  if (kind === 'follows') {
    exact(input, ['handle', 'enabled']);
    const handle = text(input.handle, 1, 30).toLowerCase();
    const profile = state.profiles.find(row => row.handle === handle && row.status === 'active');
    if (!profile) missing();
    const ownerId = profile.userId;
    if (ownerId === userId) forbidden();
    const index = state.follows.findIndex(row => row.ownerId === ownerId && row.userId === userId);
    return { following: toggle(state.follows, index, input, { userId, ownerId }) };
  }
  if (!['saves', 'reports'].includes(kind)) invalid();
  exact(input, kind === 'saves' ? ['workId', 'enabled', 'collection'] : ['workId', 'versionId', 'reason']);
  const workId = text(input.workId, 1, 100);
  const version = state.bundles?.some(row => row.id === workId) ? liveBundle(state, workId) : live(state, workId);
  if (version.ownerId === userId) forbidden();
  if (kind === 'saves') {
    const collection = text(input.collection, 0, 50);
    const index = state.saves.findIndex(row => row.workId === workId && row.userId === userId);
    const saved = toggle(state.saves, index, input, { userId, workId, collection });
    if (saved && index >= 0) state.saves[index].collection = collection;
    return { saved, collection: saved ? collection : '' };
  }
  if (typeof input.versionId !== 'string' || !input.versionId.trim()) invalid();
  if (input.versionId !== version.id) conflict();
  const reason = text(input.reason, 1, 300);
  const previous = state.reports.find(row => row.versionId === version.id && row.userId === userId);
  if (previous) return { reportId: previous.id, status: previous.status };
  const report = { id: randomUUID(), userId, workId, versionId: version.id, ownerId: version.ownerId,
    reason, revision: 1, status: 'pending', createdAt: now() };
  state.reports.unshift(report);
  return { reportId: report.id, status: report.status };
}

export function resolveReport(state, actor, id, input) {
  requireRole(actor, 'admin');
  exact(input, ['expectedRevision', 'decision', 'reason']);
  if (!['hide', 'dismiss'].includes(input.decision)) invalid();
  const report = state.reports.find(row => row.id === id);
  if (!report) missing();
  const work = [...state.works, ...(state.bundles ?? [])].find(row => row.id === report.workId && row.ownerId === report.ownerId);
  const version = [...state.versions, ...(state.bundleVersions ?? [])].find(row => row.id === report.versionId && row.workId === report.workId && row.ownerId === report.ownerId);
  if (!version || !work) missing();
  const status = input.decision === 'hide' ? 'hidden' : 'dismissed';
  decision(state, actor, report, input, 'report', status);
  if (status === 'hidden' && version.status !== 'hidden') {
    version.status = 'hidden';
    version.revision++;
    withdrawBlocked(work, version, report.reviewReason);
  }
  return { reportId: id, status };
}

// Owner-hidden versions can be republished. A moderation block requires a fresh review.
function withdrawBlocked(work, version, reason) {
  const publishedHere = work.publishedVersionId === version.id;
  if (publishedHere) unpublish(work);
  if (work.versionId === version.id && (work.status === 'hidden' || work.status === 'approved')) {
    work.status = 'rejected';
    work.reason = reason;
    if (!publishedHere) work.revision++;
  }
}
