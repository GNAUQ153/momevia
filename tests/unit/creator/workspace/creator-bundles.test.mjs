import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { claimedByAnother, storeBytes, updateAssetMetadata } from '../../../../src/modules/creator/media/assets.mjs';
import { bundleLibrary, bundleMediaDir, liveBundle, saveBundle } from '../../../../src/modules/creator/bundles.mjs';
import { registerCommerce } from '../../../../src/modules/creator/commerce-routes.mjs';
import { browse, decide, hide, interact, live, publish, resolveReport, submit } from '../../../../src/modules/creator/community.mjs';
import { approveCost, statement } from '../../../../src/modules/creator/ledger.mjs';
import { orderView, placeOrder, quote, settleOrder, useLicense } from '../../../../src/modules/creator/orders.mjs';
import { registerCommunity, reviewItems } from '../../../../src/modules/creator/public-routes.mjs';
import { approveSeller, settleSubscription, subscribe } from '../../../../src/modules/creator/subscription.mjs';
import { hash } from '../../../../src/modules/designs/document-hash.mjs';
import { createCardDesign } from '../../../../web/js/shared/card-studio/index.js';
import { createDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';

const payos = { sub: 'payos', role: 'system' };
const author = { sub: 'private-author', role: 'sender' };
const reader = { sub: 'private-reader', role: 'sender' };
const moderator = { sub: 'private-moderator', role: 'admin' };
const reference = ({ kind, id, revision }) => ({ kind, id, revision });
const approve = ({ id }) => ({ id, decision: 'approve', reason: '' });

function fixture() {
  const ownerId = author.sub;
  const state = { flags: { profiles: true, subscription: true, paymentReady: true, accepting: true, sales: true,
    assets: true, publish: true, feeBps: 500 },
    profiles: [{ userId: ownerId, name: 'Mây', handle: 'may', status: 'active', avatar: 'cat', bio: '' }],
    works: [], versions: [], assets: [], stickers: [], artworks: [], audit: [], approvals: [], memberships: [], subscriptions: [],
    usage: [], saves: [], follows: [], reports: [], costs: [], orders: [], quotes: [], ledger: [], payouts: [] };
  for (const mode of ['greeting', 'invitation']) {
    const document = createDocument({ presetId: 'envelope-basic' });
    document.cardStudio = createCardDesign({ mode });
    const version = { id: randomUUID(), workId: randomUUID(), ownerId, title: 'Mẫu ' + mode, mode, revision: 2,
      priceVnd: 0, fields: ['photo', 'message'], status: 'approved', document, digest: hash(document) };
    state.versions.push(version);
    state.works.push({ id: version.workId, ownerId, publishedVersionId: mode === 'greeting' ? version.id : null,
      publishedAt: new Date().toISOString() });
  }
  for (const key of ['a', 'b', 'c']) state.assets.push({ id: randomUUID(), ownerId, hash: key.repeat(64),
    width: 96, height: 96, revision: 1, name: 'PRIVATE-' + key, source: 'upload' });
  state.artworks.push({ id: randomUUID(), ownerId, hash: 'd'.repeat(64), width: 96, height: 192,
    revision: 2, status: 'approved', effect: { frameDelays: [50, 100], frameSpeed: 1.5 } });
  approveSeller(state, moderator, { userId: ownerId, expectedRevision: 0, decision: 'approve', reason: 'QA' });
  const { order } = subscribe(state, author, { mutationId: randomUUID(), amountVnd: 100 }, 100);
  settleSubscription(state, payos, { orderId: order.id, eventId: randomUUID(), reference: order.reference,
    amountVnd: 100, currency: 'VND', environment: 'payos', status: 'paid' });
  const items = bundleLibrary(state, author).candidates.map(reference);
  const input = { id: null, expectedRevision: 0, title: 'Gói Nắng', description: 'Một bộ thiệp', topic: 'Hè',
    style: 'Sáng', priceVnd: 20000, items, rights: true };
  const save = (patch = {}) => saveBundle(state, author, { ...input, ...patch }).bundle;
  const send = row => submit(state, author, row.id, { expectedRevision: row.revision, confirmed: true }, true).versionId;
  const review = (versionId, patch = {}) => decide(state, moderator, versionId, { expectedRevision: 1, decision: 'approve',
    reason: '', items: state.bundleVersions.find(v => v.id === versionId).items.map(approve), ...patch }, true);
  const release = (row, versionId) => publish(state, author, row.id,
    { expectedRevision: state.bundles.find(b => b.id === row.id).revision, versionId }, true).bundle;
  const publishFirst = (patch = {}) => {
    const row = save(patch);
    const id = send(row);
    review(id);
    approveCost(state, moderator, { workId: row.id, costVnd: 8000, sourceId: randomUUID(), expectedRevision: 0, reason: 'QA' });
    return release(row, id);
  };
  return { state, input, items, save, send, review, release, publishFirst };
}

test('S08 bundle drafts can be incomplete but require owner, enabled sales, seller rights and source consent', () => {
  const { state, save, send, input, items } = fixture();
  const empty = save({ items: [], priceVnd: 0 });
  assert.throws(() => send(empty), { status: 422 });
  assert.throws(() => saveBundle(state, reader, input), { status: 403 });
  assert.throws(() => bundleLibrary(state, moderator), { status: 403 });
  assert.throws(() => save({ rights: false }), { status: 422 });
  assert.throws(() => save({ ownerId: reader.sub }), { status: 422 });
  assert.throws(() => save({ priceVnd: 1.5 }), { status: 422 });
  assert.throws(() => save({ items: [items[1], items[1]] }), { status: 422 });
  assert.throws(() => save({ items: [{ ...items[2], revision: 999 }] }), { status: 409 });
  assert.throws(() => save({ items: [{ ...items[2], kind: 'image' }] }), { status: 403 });
  assert.throws(() => save({ items: [{ ...items[2], hash: 'forged' }] }), { status: 422 });
  for (const patch of [{ ownerId: reader.sub }, { archivedAt: 'now' }, { blockedAt: 'now' }, { source: 'purchased' },
    { kind: 'effect', frameDelays: [80, 160] }]) {
    const original = state.assets[0];
    state.assets[0] = { ...original, ...patch };
    assert.throws(() => save(), { status: 403 });
    state.assets[0] = original;
  }
  for (const key of ['sales', 'profiles', 'assets', 'publish', 'accepting', 'paymentReady']) {
    state.flags[key] = false;
    assert.throws(() => save(), { status: 403 });
    if (key !== 'profiles') assert.equal(bundleLibrary(state, author).canEdit, false);
    state.flags[key] = true;
  }
  assert.equal(bundleLibrary(state, author).canEdit, true);
  state.approvals[0].status = 'suspended';
  assert.throws(() => save(), { status: 403 });
  assert.equal(bundleLibrary(state, author).canEdit, false);
  assert.equal(state.bundles.length, 1);
  assert.equal(state.orders.length, 0);
});

test('S08 Bundle endpoints use the current flags after toggling sales without restarting the server', async () => {
  const { state, input } = fixture();
  const routes = new Map();
  const router = { on(method, path, action) { routes.set(method + path, action); } };
  const post = (path, action) => router.on('POST', path, action);
  state.flags.sales = false;
  registerCommunity(router, { publicationRouter: router, store: { read: action => action(state) }, resolveUser: () => author,
    post, publicationPost: post, publicationIntake: post, assetPublicationIntake: post });
  const submit = () => routes.get('POST/creator/bundles')(state, author, input);
  const library = async () => {
    let data;
    await routes.get('GET/creator/bundles')({ res: {
      writeHead(code) { assert.equal(code, 200); }, end(body) { data = JSON.parse(body); },
    } });
    return data;
  };
  assert.throws(submit, { status: 403 });
  assert.equal((await library()).canEdit, false);
  state.flags.sales = true;
  assert.equal((await library()).canEdit, true);
  const { bundle } = submit();
  state.flags.feeBps = null;
  const paused = await library();
  assert.equal(paused.canEdit, false);
  assert.deepEqual(paused.candidates, []);
  assert.equal(paused.bundles[0].id, bundle.id);
});

test('S09 mixed bundle needs a decision for each exact pin, whole approval, approved cost and explicit publication', () => {
  const { state, save, send, review, release, items } = fixture();
  const row = save();
  const versionId = send(row);
  const snapshot = reviewItems(state, state.flags).bundles[0];
  assert.deepEqual(snapshot.items.map(reference), items);
  assert.deepEqual(snapshot.items.map(item => item.kind), ['work', 'work', 'sticker', 'sticker', 'sticker', 'effect']);
  assert.deepEqual(snapshot.items.at(-1).effect.frameDelays, [50, 100]);
  assert.throws(() => decide(state, { ...moderator, sub: author.sub }, versionId,
    { expectedRevision: 1, decision: 'approve', reason: '', items: items.map(approve) }, true), { status: 403 });
  assert.throws(() => review(versionId, { items: items.slice(1).map(approve) }), { status: 422 });
  assert.throws(() => review(versionId, { items: items.map(approve).reverse() }), { status: 422 });
  state.assets[0].revision++;
  assert.throws(() => review(versionId), { status: 409 });
  state.assets[0].revision--;
  review(versionId);
  assert.throws(() => review(versionId), { status: 409 });
  assert.throws(() => liveBundle(state, row.id), { status: 404 });
  assert.throws(() => release(row, versionId), { status: 403 });
  approveCost(state, moderator, { workId: row.id, costVnd: 8000, sourceId: randomUUID(), expectedRevision: 0, reason: 'QA' });
  release(row, versionId);
  assert.throws(() => live(state, row.id), { status: 404 });
  assert.equal(liveBundle(state, row.id).priceVnd, 20000);
  assert.equal(state.stickers.length, 0);
  const publicRows = browse(state, reader, { kind: 'bundle', q: 'goi nang', mode: 'invitation' });
  assert.equal(publicRows.total, 1);
  assert.equal(publicRows.works[0].items.length, 6);
  for (const value of [...items.map(item => item.id), author.sub, 'PRIVATE-', 'artworkDigest', 'frameDelays', 'rightsAt'])
    assert(!JSON.stringify(publicRows).includes(value));
  assert.equal(browse(state, null, { price: 'free' }).total, 1);
  assert.equal(browse(state, null, { kind: 'bundle' }, new Set([author.sub])).total, 0);
  assert.equal(browse(JSON.parse(JSON.stringify(state)), null, { handle: 'may' }).total, 2);
  interact(state, reader, 'saves', { workId: row.id, enabled: true, collection: '' });
  assert.equal(browse(state, reader, { saved: '1' }).total, 1);
  state.artworks[0].status = 'hidden';
  assert.equal(browse(state, null, { kind: 'bundle' }).total, 0);
  assert.throws(() => liveBundle(state, row.id), { status: 404 });
});

test('S09 a private rename cannot change V1, resale blocks still apply and disabling the seller preserves free works', () => {
  const { state, publishFirst } = fixture();
  const published = publishFirst();
  const before = structuredClone(liveBundle(state, published.id));
  const asset = state.assets[0];
  updateAssetMetadata(state, author, asset.id, { name: 'New private label', collection: 'Private', expectedRevision: 1 });
  assert.deepEqual(liveBundle(state, published.id), before);
  assert.equal(browse(state, reader, { q: 'private' }).total, 0);
  const offer = { bundleId: published.id, versionId: published.versionId };
  assert.equal(quote(state, reader, offer).quote.items.length, 6);
  const hashBefore = asset.hash;
  asset.hash = 'e'.repeat(64);
  assert.throws(() => quote(state, reader, offer), { status: 404 });
  asset.hash = hashBefore;
  asset.archivedAt = new Date().toISOString();
  assert.throws(() => liveBundle(state, published.id), { status: 404 });
  asset.archivedAt = null;
  assert.equal(liveBundle(state, published.id).id, published.versionId);
  state.approvals[0].status = 'suspended';
  assert.equal(browse(state, reader, { kind: 'bundle' }).total, 0);
  assert.equal(browse(state, reader, { price: 'free' }).total, 1);
  assert.equal(bundleLibrary(state, author).bundles[0].priceVnd, published.priceVnd);
});

test('S09 finance sees submitted bundle metadata only, even after a newer private edit', async () => {
  const { state, save, send } = fixture();
  const row = save();
  let route;
  registerCommerce({ on(method, path, action) { if (path.endsWith('/finance')) route = action; } },
    { flags: state.flags, store: { read: task => task(state) }, principal: () => moderator, post() {} });
  const list = async () => {
    let data;
    await route({ res: { writeHead(code) { assert.equal(code, 200); }, end(body) { data = JSON.parse(body); } } });
    return data.works.find(work => work.id === row.id);
  };
  assert.equal(await list(), undefined);
  const cost = () => approveCost(state, moderator, { workId: row.id, costVnd: 8000, sourceId: randomUUID(), expectedRevision: 0, reason: 'QA' });
  assert.throws(cost, { status: 404 });
  send(row);
  const draft = save({ id: row.id, expectedRevision: 2, title: 'PRIVATE EDIT' });
  assert.equal(draft.title, 'PRIVATE EDIT');
  assert.equal((await list()).title, row.title);
  assert.equal(cost().revision, 1);
});

function checkout(state, row) {
  const request = { bundleId: row.id, versionId: row.versionId };
  const { quote: offer } = quote(state, reader, request);
  const create = () => placeOrder(state, reader, { quoteId: offer.id, mutationId: randomUUID() }).order;
  const order = create();
  const event = { orderId: order.id, eventId: randomUUID(), reference: state.orders[0].reference,
    amountVnd: offer.amountVnd, currency: 'VND', status: 'paid', environment: 'payos' };
  const settle = () => settleOrder(state, payos, event, true).order;
  return { request, offer, create, order, event, settle };
}

function refunds(state, order) {
  let postRefund;
  registerCommerce({ on() {} }, { flags: {}, post: (url, handler) => {
    if (url.endsWith('/refunds')) postRefund = handler;
  } });
  return (amountVnd, eventId = randomUUID()) => postRefund(state, moderator,
    { orderId: order.id, amountVnd, eventId, reason: 'QA', bankReference: 'bank-' + eventId });
}

test('S10 An unset fee or a paused feature blocks new orders without changing an existing order', () => {
  const { state, publishFirst } = fixture();
  const row = publishFirst();
  const { create, request, order, settle } = checkout(state, row);
  for (const feeBps of [null, undefined, '500', 500.1, -1, 501]) {
    state.flags.feeBps = feeBps;
    assert.throws(() => quote(state, reader, request), { status: 403 });
    assert.throws(create, { status: 403 });
    assert.equal(state.orders.length, 1);
  }
  state.flags.feeBps = 0;
  assert.equal(quote(state, reader, request).quote.amountVnd, order.amountVnd);
  assert.throws(create, { status: 409 });
  Object.assign(state.flags, { profiles: false, assets: false, publish: false, sales: false, accepting: false, feeBps: null });
  assert.equal(placeOrder(state, reader, state.orders[0].requests[0]).order.id, order.id);
  assert.equal(settle().status, 'paid');
  assert.equal(statement(state, author.sub).feeVnd, 600);
});

test('S10 A payOS transaction is posted once and cannot be reused for another order or subscription', () => {
  const { state, publishFirst } = fixture();
  const { event } = checkout(state, publishFirst());
  const row = state.orders[0];
  assert.equal(row.environment, 'payos');
  row.providerPaymentId = 'private-id';
  row.checkoutUrl = 'https://pay.payos.vn.invalid/web/id';
  assert.equal(orderView(row).checkoutUrl, undefined);
  row.checkoutUrl = 'https://pay.payos.vn/web/id';
  assert.equal(orderView(row).checkoutUrl, row.checkoutUrl);
  assert.equal(orderView(row).providerPaymentId, undefined);
  assert.throws(() => settleOrder(state, moderator, event, true), { status: 403 });
  assert.throws(() => settleOrder(state, reader, event, true), { status: 403 });
  assert.throws(() => settleOrder(state, { ...payos, sub: 'other' }, event, true), { status: 403 });
  for (const patch of [{ currency: 'USD' }, { environment: 'simulation' }, { amountVnd: String(event.amountVnd) },
    { amountVnd: 0.5 }, { eventId: ' ' }, { eventId: ' leading' }, { providerPaymentId: 'fake' }])
    assert.throws(() => settleOrder(state, payos, { ...event, ...patch }, true), { status: 422 });
  for (const patch of [{ reference: randomUUID() }, { amountVnd: event.amountVnd - 1 },
    { eventId: state.subscriptions[0].evidence.eventId }])
    assert.throws(() => settleOrder(state, payos, { ...event, ...patch }, true), { status: 409 });
  assert.equal(state.ledger.length, 0);
  event.eventId = 'Bank/1234 +5678';
  assert.equal(settleOrder(state, payos, event, true).order.status, 'paid');
  assert.equal(settleOrder(state, payos, event, true).order.checkoutUrl, undefined);
  const second = checkout(state, publishFirst());
  assert.throws(() => settleOrder(state, payos, { ...second.event, eventId: event.eventId }, true), { status: 409 });
  assert.equal(state.ledger.length, 1);
  assert.equal(state.orders[0].status, 'pending');
  state.audit.push({ type: 'ledger', decision: 'refund', bankReference: 'private-reference', reason: 'private-note' });
  assert.doesNotMatch(JSON.stringify(reviewItems(state, state.flags).audit), /private-reference|private-note|Bank\/1234/);
});

test('S10 Late bank confirmations are kept for review without issuing any grant', () => {
  const { state, publishFirst } = fixture();
  const { settle } = checkout(state, publishFirst());
  state.orders[0].expiresAt = new Date(Date.now() - 1).toISOString();
  assert.equal(settle().status, 'review');
  assert.equal(settle().status, 'review');
  assert.equal(state.orders[0].evidence.status, 'paid');
  assert.equal(state.orders[0].items.some(item => item.license), false);
  assert.equal(state.ledger.length, 0);
});

test('S10 A single paid work retains its grant after sales close and the seller subscription expires', async () => {
  const { state } = fixture();
  const version = state.versions[0];
  const { workId } = version;
  version.priceVnd = 20000;
  approveCost(state, moderator, { workId, costVnd: 8000, sourceId: randomUUID(), expectedRevision: 0, reason: 'Approved' });
  assert.equal(browse(state, reader, { price: 'paid' }, new Set([author.sub])).total, 0);
  const { quote: offer } = quote(state, reader, { workId, versionId: version.id });
  const { order } = placeOrder(state, reader, { quoteId: offer.id, mutationId: randomUUID() });
  const event = { orderId: order.id, eventId: 'Bank reference/001', reference: state.orders[0].reference,
    amountVnd: order.amountVnd, currency: 'VND', status: 'paid', environment: 'payos' };
  state.flags.sales = state.flags.accepting = false;
  const { order: paid } = settleOrder(state, payos, event, true);
  assert.equal(paid.status, 'paid');
  assert.equal(statement(state, author.sub).feeVnd, 600);
  state.memberships = [];
  state.works[0].publishedVersionId = null;
  let created = 0;
  const designs = { create() { created++; return { design: { id: 'saved' } }; } };
  const use = () => useLicense({ update: action => action(state) }, designs, reader, paid.id);
  assert.deepEqual(await use(), { designId: 'saved' });
  assert.deepEqual(await use(), { designId: 'saved' });
  assert.equal(created, 1);
});

test('S10 Settlement leaves the pending order untouched if the ledger cannot accept the credit', () => {
  const { state, publishFirst } = fixture();
  checkout(state, publishFirst()).settle();
  const { settle } = checkout(state, publishFirst());
  state.ledger[0].creditedVnd++;
  const snapshot = structuredClone(state);
  assert.throws(settle, { status: 409, code: 'LEDGER_UNBALANCED' });
  assert.deepEqual(state, snapshot);
});

test('S10 one payOS order, six grants, one 600 VND fee and idempotent partial and final refunds', async () => {
  const { state, publishFirst } = fixture();
  const row = publishFirst();
  const { request, create, offer, settle } = checkout(state, row);
  assert.throws(() => quote(state, author, request), { status: 403 });
  assert.throws(() => quote(state, reader, { ...request, workId: row.id }), { status: 422 });
  assert.throws(() => quote(state, reader, { ...request, priceVnd: 1 }), { status: 422 });
  assert.throws(() => approveCost(state, moderator, { workId: state.works[0].id, costVnd: 8000,
    sourceId: state.costs[0].sourceId, expectedRevision: 0, reason: 'QA' }), { status: 409 });
  assert.equal(offer.amountVnd, 20000);
  assert.equal(offer.items.length, 6);
  assert(offer.items.every(item => !item.owned));
  assert.equal(create().id, state.orders[0].id);
  const savedRequest = state.orders[0].requests[0];
  state.flags.accepting = false;
  assert.throws(() => quote(state, reader, request), { status: 403 });
  assert.throws(() => placeOrder(state, reader, { ...savedRequest, mutationId: randomUUID() }), { status: 403 });
  assert.equal(placeOrder(state, reader, savedRequest).order.id, state.orders[0].id);
  const paid = settle();
  assert.deepEqual(settle(), paid);
  assert.deepEqual(quote(state, reader, request), { existing: paid });
  Object.assign(state.flags, { assets: false, assetDistribution: true });
  assert.equal(liveBundle(state, row.id).id, row.versionId);
  assert.deepEqual(quote(state, reader, request), { existing: paid });
  assert.equal(state.orders.length, 1);
  assert.equal(state.ledger.length, 1);
  assert.equal(state.ledger[0].versionId, row.versionId);
  assert.equal(new Set(state.orders[0].items.map(item => item.license.mutationId)).size, 6);
  assert.equal(new Set(paid.items.map(item => item.id)).size, 6);
  assert(!JSON.stringify(paid).includes('PRIVATE-'));
  assert(!JSON.stringify(paid).includes('pinId'));
  assert(claimedByAnother(state, { ownerId: reader.sub, hash: state.assets[0].hash }));
  const balance = () => statement(state, author.sub);
  const { revenueVnd, feeVnd, creditedVnd, balanced } = balance();
  assert.deepEqual([revenueVnd, feeVnd, creditedVnd, creditedVnd - 8000, balanced], [20000, 600, 19400, 11400, true]);
  const refund = refunds(state, paid);
  const first = randomUUID(), last = randomUUID();
  assert.deepEqual(refund(10000, first), refund(10000, first));
  assert.equal(balance().feeVnd, 100);
  assert.equal(state.orders[0].status, 'paid');
  assert.deepEqual(refund(10000, last), refund(10000, last));
  assert.equal(state.orders[0].status, 'refunded');
  assert.throws(() => refund(1), { status: 409 });
  assert.deepEqual([balance().revenueVnd, balance().feeVnd, balance().creditedVnd, balance().balanced], [0, 0, 0, true]);
  await assert.rejects(useLicense({ update: task => task(state) }, {}, reader, paid.id, paid.items[0].id), { status: 403 });
});

test('S10 a stale quote cannot create a bundle order when assets are off, while an existing payment is still settled', () => {
  const { state, publishFirst } = fixture();
  const row = publishFirst();
  const { quote: offer } = quote(state, reader, { bundleId: row.id, versionId: row.versionId });
  const request = { quoteId: offer.id, mutationId: randomUUID() };
  state.flags.assets = false;
  assert.throws(() => placeOrder(state, reader, request), { status: 403 });
  assert.equal(state.orders.length, 0);
  state.flags.assets = true;
  const { settle } = checkout(state, row);
  state.flags.assets = state.flags.sales = false;
  assert.equal(settle().status, 'paid');
  assert.equal(state.ledger.length, 1);
});

test('S11 the order route rechecks the principal inside the reservation transaction before issuing any draft', async () => {
  const { state, publishFirst } = fixture();
  const paid = checkout(state, publishFirst()).settle();
  const tx = {};
  let route, checks = 0;
  registerCommerce({ on(method, path, action) { if (path.endsWith('/use')) route = action; } }, {
    flags: {}, post() {}, limit: { consume: () => true }, principal: () => reader,
    store: { update: task => task(state, tx) },
    currentAccount: (request, connection) => {
      assert.equal(connection, tx);
      checks++;
      return { id: author.sub, role: 'sender' };
    },
  });
  const req = [Buffer.from(JSON.stringify({ expectedOwnerId: reader.sub, itemId: paid.items[0].id }))];
  req.headers = { 'content-type': 'application/json' };
  await assert.rejects(route({ req, params: { id: paid.id } }), { status: 403 });
  assert.equal(checks, 1);
  assert.equal(state.orders[0].items[0].license.reservedAt, undefined);
  assert.equal(state.usage.length, 0);
});

test('S10 changed costs or lost eligibility stop new orders and send a stale paid event to review without any grants', () => {
  const { state, publishFirst } = fixture();
  const row = publishFirst();
  const { create, settle } = checkout(state, row);
  approveCost(state, moderator, { workId: row.id, costVnd: 9000, sourceId: randomUUID(), expectedRevision: 1, reason: 'QA' });
  assert.throws(create, { status: 409 });
  state.artworks[0].status = 'hidden';
  assert.equal(settle().status, 'review');
  assert.equal(settle().status, 'review');
  assert.equal(state.orders[0].items.some(item => item.license), false);
  assert.equal(state.ledger.some(entry => entry.type === 'sale'), false);
});

test('S10/S11 duplicate use, quota, ambiguous delivery and retries retain the original grants after sales end', async t => {
  const root = path.resolve(tmpdir());
  const dir = await fs.mkdtemp(path.join(root, 'momevia-creator-bundle-'));
  const prior = process.env.MOMEVIA_DATA_DIR;
  process.env.MOMEVIA_DATA_DIR = dir;
  t.after(async () => {
    if (prior === undefined) delete process.env.MOMEVIA_DATA_DIR;
    else process.env.MOMEVIA_DATA_DIR = prior;
    assert.equal(path.dirname(dir), root);
    assert.match(path.basename(dir), /^momevia-creator-bundle-[a-zA-Z0-9]+$/);
    await fs.rm(dir, { recursive: true, force: true });
  });
  const { state, publishFirst } = fixture();
  const image = { id: randomUUID(), ownerId: author.sub, width: 96, height: 96, status: 'approved', revision: 2 };
  state.artworks.push(image);
  for (const [index, item] of [...state.assets, ...state.artworks].entries()) {
    const bytes = await sharp({ create: { width: item.width, height: item.height, channels: 4,
      background: { r: 100, g: 20, b: index * 30, alpha: 1 } } }).png().toBuffer();
    item.hash = createHash('sha256').update(bytes).digest('hex');
    const mediaDir = bundleMediaDir(item.source ? 'sticker' : 'image');
    assert.equal(path.dirname(mediaDir), path.join(dir, 'designs'));
    await storeBytes(mediaDir, item.hash, bytes);
  }
  const row = publishFirst({ items: bundleLibrary(state, author).candidates.map(reference) });
  const paid = checkout(state, row).settle();
  const overlapping = publishFirst({ items: bundleLibrary(state, author).candidates.slice(2).map(reference) });
  const next = quote(state, reader, { bundleId: overlapping.id, versionId: overlapping.versionId }).quote;
  assert(next.items.every(item => item.owned));
  assert.equal(next.amountVnd, row.priceVnd);
  hide(state, author, row.id, { expectedRevision: row.revision }, true);
  state.flags.sales = false;
  state.memberships = [];
  state.assets[1].archivedAt = new Date().toISOString();
  const store = { update: task => task(state) };
  const saved = new Map();
  let remaining = 0, loseResponse = false;
  const designs = { async create(actor, input, options) {
    const { document, provenance } = options.sourceFor();
    assert.equal(provenance.paidCommunity, true);
    assert.equal(provenance.communityVersion, row.versionId);
    validateDocument(document);
    if (!saved.has(input.mutationId)) {
      const record = { id: randomUUID(), ownerId: actor.sub, createdAt: new Date().toISOString() };
      if (options.copyAssets) {
        const [copy] = await options.copyAssets(document, record, path.join(dir, 'copies'), input.mutationId, remaining);
        validateDocument(document);
        assert.equal(copy.designId, record.id);
        assert.equal(copy.id, document.assets[0].assetId);
        assert.equal(copy.ownerId, reader.sub);
        assert(!row.items.some(item => item.id === copy.id));
      }
      saved.set(input.mutationId, record);
    }
    if (loseResponse) throw new Error('response lost');
    return { design: saved.get(input.mutationId) };
  } };
  const use = index => useLicense(store, designs, reader, paid.id, paid.items[index].id);
  await assert.rejects(useLicense(store, designs, reader, paid.id), { status: 403 });
  await assert.rejects(useLicense(store, designs, reader, paid.id, row.items[0].id), { status: 403 });
  await assert.rejects(useLicense(store, designs, author, paid.id, paid.items[0].id), { status: 404 });
  const [one, two] = await Promise.all([use(0), use(0)]);
  assert.deepEqual(one, two);
  assert.equal(state.usage.length, 1);
  await assert.rejects(use(2), { status: 413, code: 'ASSET_QUOTA' });
  assert.equal(state.orders[0].items[2].license.reservedAt, undefined);
  remaining = 1000000;
  loseResponse = true;
  await assert.rejects(use(2), /response lost/);
  assert.throws(() => refunds(state, paid)(100), { status: 409 });
  loseResponse = false;
  for (const index of [1, 2, 3, 4, 5, 6]) assert.deepEqual(await use(index), await use(index));
  assert.equal(saved.size, 7);
  assert.equal(state.usage.length, 7);
  assert(orderView(state.orders[0]).items.every(item => item.used));
});

test('S09 private edits, rejection, V2 release and moderation of V1 cannot switch the reviewed snapshot', () => {
  const { state, save, send, review, release, publishFirst, items } = fixture();
  const first = publishFirst({ items: items.slice(0, 2) });
  const report = interact(state, reader, 'reports', { workId: first.id, versionId: first.versionId, reason: 'QA' });
  const patch = { id: first.id, expectedRevision: first.revision, priceVnd: 12000, items: items.slice(2) };
  const second = save(patch);
  assert.throws(() => save(patch), { status: 409 });
  const versionId = send(second);
  const verdicts = second.items.map(approve);
  verdicts[0] = { ...verdicts[0], decision: 'changes', reason: 'Please revise' };
  assert.throws(() => review(versionId, { items: verdicts }), { status: 422 });
  review(versionId, { decision: 'changes', reason: 'QA', items: verdicts });
  const returned = bundleLibrary(state, author).bundles[0];
  assert.equal(returned.itemReviews[0].reason, 'Please revise');
  assert.equal(liveBundle(state, first.id).id, first.versionId);
  const fixed = save({ ...patch, expectedRevision: returned.revision });
  const v2 = send(fixed);
  review(v2);
  const published = release(fixed, v2);
  resolveReport(state, moderator, report.reportId, { expectedRevision: 1, decision: 'hide', reason: 'QA' });
  assert.equal(liveBundle(state, first.id).priceVnd, 12000);
  const old = state.bundleVersions.find(v => v.id === first.versionId);
  assert.equal(old.priceVnd, 20000);
  assert.deepEqual(old.items.map(reference), items.slice(0, 2));
  hide(state, author, first.id, { expectedRevision: published.revision }, true);
  assert.throws(() => liveBundle(state, first.id), { status: 404 });
  release(fixed, v2);
  decide(state, moderator, v2, { expectedRevision: 2, decision: 'hide', reason: 'QA' }, true);
  assert.throws(() => release(fixed, v2), { status: 409 });
  assert.equal(browse(state, null, { kind: 'work' }).total, 1);
});
