import { validArtwork, attachToDesign } from './media/artwork.mjs';
import { randomUUID } from 'node:crypto';
import { createDocument } from '../../../web/js/shared/canvas/index.js';
import { createCardDesign, UPLOADED_STICKER } from '../../../web/js/shared/card-studio/index.js';
import { localizedError } from '../../shared/http.mjs';
import { fields, uuid } from '../designs/errors.mjs';
import { hash } from '../designs/document-hash.mjs';
import { paymentReference } from '../payments/settlement-evidence.mjs';
import { live } from './community.mjs';
import { costFor, recordSale, salesConfigured } from './ledger.mjs';
import { checkoutFields, seller } from './subscription.mjs';
import { bundleMediaDir, intactBundle, liveBundle, publicBundle, validBundle } from './bundles.mjs';
import { copyArtwork } from './media/attachments.mjs';

const invalid = () => { throw localizedError(422, 'errors.validation'); };
const conflict = () => { throw localizedError(409, 'errors.validation'); };
const denied = () => { throw localizedError(403, 'errors.forbidden'); };
const missing = () => { throw localizedError(404, 'errors.notFound'); };
const expired = row => !(Date.now() < Date.parse(row.expiresAt));
const amount = value => Number.isSafeInteger(value) && value > 0 && value <= 999_999_999;

export function orderView(row) {
  const { id, title, status, amountVnd, expiresAt, refundedVnd } = row;
  const view = { id, title, amountVnd, refundedVnd, expiresAt, status: status === 'pending' && expired(row) ? 'expired' : status };
  Object.assign(view, checkoutFields(row, view.status));
  if (row.kind === 'bundle') Object.assign(view, { kind: row.kind, scope: row.scope,
    items: row.items.map(({ kind, title, id, license }) => ({ kind, title, id, used: Boolean(license?.designId) })) });
  return view;
}

export function purchase(state, actor, id) {
  if (actor.role !== 'sender') denied();
  return state.orders.find(order => order.id === id && order.buyerId === actor.sub && order.environment === 'payos') ?? missing();
}

function bundleOffer(state, buyerId, version) {
  const owned = new Set();
  for (const row of state.orders) {
    if (row.buyerId !== buyerId || row.status !== 'paid' || row.environment !== 'payos') continue;
    if (row.kind === 'bundle') {
      const prior = state.bundleVersions.find(v => v.id === row.versionId && v.digest === row.bundleDigest);
      for (const item of prior?.items ?? []) owned.add(item.hash ?? item.id);
    } else owned.add(row.versionId);
  }
  const items = publicBundle(version).items.map((item, index) => {
    const pin = version.items[index];
    return { ...item, owned: owned.has(pin.hash ?? pin.id) };
  });
  return { kind: 'bundle', scope: version.scope, items };
}

export function quote(state, actor, input) {
  const bundle = input && Object.hasOwn(input, 'bundleId');
  fields(input, [bundle ? 'bundleId' : 'workId', 'versionId']);
  if (!salesConfigured(state.flags) || actor.role !== 'sender') denied();
  const version = bundle ? liveBundle(state, input.bundleId) : live(state, input.workId);
  if (!amount(version.priceVnd) || version.ownerId === actor.sub || !seller(state, version.ownerId).canSell) denied();
  const existing = state.orders.find(item => item.buyerId === actor.sub && item.versionId === version.id &&
    item.environment === 'payos' && item.status === 'paid');
  if (existing && version.id === input.versionId) return { existing: orderView(existing) };
  if (state.flags.accepting === false || state.flags.publicationIntake === false) throw localizedError(403, 'creator.settings.pausedError');
  if (bundle && !state.flags.assets) denied();
  const cost = costFor(state, version.workId);
  if (version.id !== input.versionId || cost?.ownerId !== version.ownerId) conflict();
  const row = { id: randomUUID(), buyerId: actor.sub, ownerId: version.ownerId, versionId: version.id,
    title: version.title, workId: version.workId, amountVnd: version.priceVnd, feeBps: state.flags.feeBps,
    costRevision: cost.revision, expiresAt: new Date(Date.now() + 300000).toISOString() };
  const details = bundle ? bundleOffer(state, actor.sub, version) : {};
  if (bundle) Object.assign(row, { ...details, bundleDigest: version.digest });
  state.quotes = state.quotes.filter(item => !expired(item));
  state.quotes.push(row);
  return { quote: { id: row.id, amountVnd: row.amountVnd, expiresAt: row.expiresAt, ...structuredClone(details) } };
}

function matches(state, row) {
  const bundle = row.kind === 'bundle';
  const work = (bundle ? state.bundles : state.works)?.find(w => w.id === row.workId);
  const version = (bundle ? state.bundleVersions : state.versions)?.find(v => v.id === row.versionId);
  const cost = costFor(state, row.workId);
  return work?.publishedVersionId === row.versionId && work.ownerId === row.ownerId && version?.status === 'approved' &&
    amount(row.amountVnd) && row.ownerId !== row.buyerId &&
    version.ownerId === row.ownerId && version.workId === row.workId && version.priceVnd === row.amountVnd &&
    (bundle ? row.bundleDigest === version.digest &&
      row.scope === version.scope && validBundle(state, version) && row.items.length === version.items.length :
      validArtwork(state, version) && version.digest === hash(version.document)) && seller(state, row.ownerId).canSell &&
    cost?.ownerId === row.ownerId && cost.revision === row.costRevision;
}

export function placeOrder(state, actor, input) {
  fields(input, ['quoteId', 'mutationId']);
  if (actor.role !== 'sender') denied();
  const mutationId = uuid(input.mutationId);
  const own = state.orders.filter(row => row.buyerId === actor.sub && row.environment === 'payos');
  const previous = own.find(row => row.requests.some(request => request.mutationId === mutationId));
  if (previous) {
    if (!previous.requests.some(request => request.mutationId === mutationId && request.quoteId === input.quoteId)) conflict();
    return { order: orderView(previous) };
  }
  if (!salesConfigured(state.flags)) denied();
  if (state.flags.accepting === false || state.flags.publicationIntake === false) throw localizedError(403, 'creator.settings.pausedError');
  const offer = state.quotes.find(row => row.buyerId === actor.sub && row.id === input.quoteId);
  if (offer?.kind === 'bundle' && (!state.flags.assets || !state.flags.publish)) denied();
  if (!offer || expired(offer) || offer.feeBps !== state.flags.feeBps || !matches(state, offer)) conflict();
  const request = { mutationId, quoteId: offer.id };
  const open = own.find(row => row.versionId === offer.versionId && ['pending','paid','review','expired'].includes(row.status));
  if (open) {
    if (open.status === 'review' || (open.status !== 'paid' && (expired(open) || open.costRevision !== offer.costRevision ||
        open.feeBps !== offer.feeBps))) conflict();
    open.requests.push(request);
    return { order: orderView(open) };
  }
  if (offer.kind === 'bundle') {
    const version = state.bundleVersions.find(v => v.id === offer.versionId);
    if (hash(offer.items) !== hash(bundleOffer(state, actor.sub, version).items)) conflict();
  }
  const row = { ...offer, id: randomUUID(), reference: randomUUID(), status: 'pending', environment: 'payos', currency: 'VND',
    requests: [request], createdAt: new Date().toISOString(), refundedVnd: 0,
    expiresAt: new Date(Date.now() + 1800000).toISOString() };
  if (offer.kind === 'bundle') row.items = offer.items.map(item => ({ ...item, id: randomUUID() }));
  state.orders.unshift(row);
  state.audit.push({ type: 'purchase', orderId: row.id, actorId: actor.sub, decision: 'created', at: row.createdAt });
  return { order: orderView(row) };
}

export function settleOrder(state, actor, input, accountsActive) {
  if (actor?.role !== 'system' || actor.sub !== 'payos') denied();
  fields(input, ['orderId','eventId','reference','amountVnd','status','currency','environment']);
  const order = state.orders.find(row => row.id === input.orderId);
  if (!order) missing();
  if (input.currency !== 'VND' || input.environment !== 'payos' || !['paid','failed'].includes(input.status) ||
      !amount(input.amountVnd) || !paymentReference(input.eventId)) invalid();
  uuid(input.reference, 'reference');
  if (order.reference !== input.reference || order.amountVnd !== input.amountVnd ||
      order.environment !== 'payos' || order.currency !== 'VND') conflict();
  if (state.subscriptions.some(row => row.reference === input.reference || row.evidence?.eventId === input.eventId)) conflict();
  if (order.evidence && hash(order.evidence) === hash(input)) return { order: orderView(order) };
  if (!['pending', 'expired', 'review'].includes(order.status) || order.evidence || order.reconciliation ||
      state.orders.some(row => row.evidence?.eventId === input.eventId)) conflict();
  const settlement = { evidence: { ...input }, settledAt: new Date().toISOString(), status: input.status };
  if (input.status === 'paid') {
    if (order.status !== 'pending' || accountsActive !== true || expired(order) || !matches(state, order)) settlement.status = 'review';
    else {
      const grant = () => ({ mutationId: randomUUID(), grantedAt: settlement.settledAt, designId: null });
      if (order.kind === 'bundle') {
        // The aggregate transaction commits the single ledger entry and all grants together.
        const version = state.bundleVersions.find(v => v.id === order.versionId);
        settlement.items = order.items.map((item, index) => ({ ...item,
          license: { ...grant(), pinId: version.items[index].id } }));
      } else settlement.license = grant();
      recordSale(state, { ...order, ...settlement });
    }
  }
  Object.assign(order, settlement);
  state.audit.push({ type: 'purchase', actorId: actor.sub, orderId: order.id, decision: order.status, at: order.settledAt });
  return { order: orderView(order) };
}

function grantFor(order, itemId) {
  if (order.kind === 'bundle') return order.items.find(item => item.id === itemId)?.license;
  if (itemId !== undefined) invalid();
  return order.license;
}

// Start one personal draft per purchased item. Never import
// the Creator's file into the buyer's library or expose the source identifier.
function elementDraft(pin) {
  const document = createDocument({ presetId: 'envelope-basic' });
  const studio = document.cardStudio = createCardDesign();
  const assetId = pin.id;
  document.assets = [{ assetId, kind: 'image' }];
  if (pin.kind === 'effect') {
    studio.backgroundEffect = { kinds: [], intensity: 1, assetId, motion: 'float', imageSize: 48, ...pin.effect };
  } else {
    const sticker = pin.kind === 'sticker';
    studio.card.elements.push({ id: 'licensed_image', type: sticker ? 'sticker' : 'image',
      x: 70, y: 80, width: 180, height: 180, rotation: 0,
      props: sticker ? { sticker: UPLOADED_STICKER, assetId } : { assetId, frame: 'rect' } });
  }
  return { document, artwork: [pin], dir: bundleMediaDir(pin.kind) };
}

function licensedSource(state, order, license) {
  let pin;
  if (order.kind === 'bundle') {
    const version = state.bundleVersions?.find(v => v.id === order.versionId && v.workId === order.workId && v.ownerId === order.ownerId);
    if (!intactBundle(version) || version.digest !== order.bundleDigest ||
        version.scope !== order.scope || version.items.length !== order.items.length) conflict();
    pin = version.items.find(item => item.id === license.pinId);
    if (!pin) conflict();
    if (pin.kind !== 'work') return elementDraft(pin);
  }
  const version = state.versions.find(v => v.id === (pin?.id ?? order.versionId) &&
    v.workId === (pin?.workId ?? order.workId) && v.ownerId === order.ownerId);
  if (!version || hash(version.document) !== version.digest || (pin &&
      (pin.digest !== version.digest || pin.artworkDigest !== hash(version.artwork ?? [])))) conflict();
  return version;
}

// Already granted licenses are independent of later publication, pricing and subscription status.
export async function useLicense(store, designs, actor, id, itemId, recheck) {
  const { order, version, license } = await store.update(async (state, tx) => {
    if (recheck) await recheck(tx);
    const order = purchase(state, actor, id);
    const license = grantFor(order, itemId);
    if (order.status !== 'paid' || !license) denied();
    const version = licensedSource(state, order, license);
    // Reserve before releasing the lock. A retry after a lost Designs response uses the same mutation.
    if (!license.designId && version.artwork?.length) {
      // An older reservation with no count has an unknown outcome. Never clear it on a later quota error.
      license.inFlight = (license.inFlight ?? (license.reservedAt ? 1 : 0)) + 1;
    }
    if (!license.designId && !license.reservedAt) {
      license.reservedAt = new Date().toISOString();
      state.audit.push({ type: 'license', decision: 'reserved', orderId: id, itemId, actorId: actor.sub, at: license.reservedAt });
    }
    return { order, version, license };
  });
  if (license.designId) return { designId: license.designId };
  const source = { kind: 'blank' };
  let design;
  try {
    ({ design } = await designs.create(actor, { source, title: order.title, mutationId: license.mutationId }, {
      copyAssets: version.dir ? (document, record, root, mutation, remaining) =>
        copyArtwork(document, version.artwork, record, root, mutation, version.dir, remaining) : attachToDesign(version),
      requestHash: hash({ license: order.id, version: order.versionId, ...(itemId ? { itemId } : {}) }),
      sourceFor: () => ({ source, provenance: { adapter: 'blank', communityVersion: order.versionId, paidCommunity: true },
        document: structuredClone(version.document) }),
    }));
  } catch (error) {
    // Only this denial is known to precede promotion of any file and the creation of a draft.
    if (version.artwork?.length && error.status === 413 && error.code === 'ASSET_QUOTA') await store.update(state => {
      const current = grantFor(purchase(state, actor, id), itemId);
      if (current?.designId || current?.mutationId !== license.mutationId || !current.inFlight) return;
      if (--current.inFlight === 0) {
        delete current.inFlight;
        delete current.reservedAt;
        state.audit.push({ type: 'license', decision: 'quota_denied', orderId: id, itemId, actorId: actor.sub, at: new Date().toISOString() });
      }
    });
    throw error;
  }
  return store.update(state => {
    const granted = purchase(state, actor, id);
    const current = grantFor(granted, itemId);
    if (granted.status !== 'paid' || current?.mutationId !== license.mutationId) conflict();
    if (current.designId && current.designId !== design.id) conflict();
    if (!current.designId) {
      current.designId = design.id;
      delete current.reservedAt;
      delete current.inFlight;
      state.audit.push({ type: 'license', decision: 'issued', orderId: id, itemId, actorId: actor.sub, at: new Date().toISOString() });
      state.usage.push({ designId: design.id, versionId: order.versionId, workId: order.workId, userId: actor.sub });
    }
    return { designId: design.id };
  });
}
