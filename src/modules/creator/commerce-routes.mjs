import { localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { fields, uuid } from '../designs/errors.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { approveCost, costFor, refund, release, statement } from './ledger.mjs';
import { orderView, placeOrder, purchase, quote, useLicense } from './orders.mjs';
import { creatorPayments } from './payments.mjs';
import { creatorPayouts } from './payouts.mjs';
import { checkBundleMedia } from './bundles.mjs';
import { checkResources } from './public-routes.mjs';

const admin = '/admin/community/';
const forbid = () => { throw localizedError(403, 'errors.forbidden'); };

function refundReceipt(state, eventId, reference, purpose, orderId) {
  if (typeof reference !== 'string' || !/^[^\x00-\x1f\x7f]{3,100}$/.test(reference) || reference.trim() !== reference)
    throw localizedError(422, 'errors.validation');
  const receipts = state.refundReceipts ??= [];
  const prior = receipts.find(row => row.eventId === eventId || row.reference === reference);
  if (prior && (prior.reference !== reference || prior.eventId !== eventId || prior.purpose !== purpose || prior.orderId !== orderId)) throw localizedError(409, 'errors.validation');
  if (!prior) receipts.push({ eventId, reference, purpose, orderId });
}

export function registerCommerce(router, options) {
  const { post, store, activeSender, principal, currentAccount, designs, limit } = options;
  const checkMedia = async (state, row, tx) => {
    if (row?.kind !== 'bundle') return;
    const version = state.bundleVersions?.find(v => v.id === row.versionId && v.ownerId === row.ownerId);
    if (!version) throw localizedError(409, 'errors.validation');
    await checkBundleMedia(state, version, document => checkResources(designs, document, tx));
  };
  const payments = creatorPayments({ ...options, checkMedia });
  const payouts = creatorPayouts(options);
  payments.register(router, post);
  const get = (path, read, finance = false) => router.on('GET', path, async ({ req, res, params }) => {
    const actor = await principal(req);
    if (finance) requireAdminPermission(actor, 'finance');
    else if (actor.role !== 'sender') forbid();
    sendJson(res, 200, { ...await store.read(state => read(state, actor, params)), viewerId: actor.sub });
  });
  get('/creator/statement', (state, actor) => ({
    ...statement(state, actor.sub), payoutEnabled: state.flags.payouts && state.flags.accepting, payoutReady: state.flags.payoutReady,
    purchases: state.orders.filter(row => row.buyerId === actor.sub).map(orderView),
  }));
  get(admin + 'finance', state => ({
    works: [...state.works, ...(state.bundles ?? []).flatMap(({ id, ownerId, kind }) => {
      const submitted = state.bundleVersions?.find(v => v.workId === id && v.ownerId === ownerId);
      return submitted ? [{ id, title: submitted.title, ownerId, kind }] : [];
    })].map(({ id, title, ownerId, kind }) => {
      const cost = costFor(state, id);
      return { id, title, ownerId, kind, costVnd: cost?.costVnd ?? null, costRevision: cost?.revision ?? 0 };
    }),
    orders: state.orders.map(row => {
      const details = orderView(row);
      delete details.checkoutUrl;
      return { ...details, ownerId: row.ownerId, reference: row.reference };
    }),
    owners: state.profiles.map(({ userId, handle }) => {
      const { pendingVnd, balanced } = statement(state, userId);
      return { ownerId: userId, handle, pendingVnd, balanced };
    }),
    reviews: [...state.subscriptions, ...state.orders].filter(row =>
      row.status === 'review' || (row.status === 'pending' && Date.parse(row.expiresAt) <= Date.now()))
      .map(row => ({ id: row.id, amountVnd: row.amountVnd, received: row.evidence?.status === 'paid' })),
    feeBps: state.flags.feeBps, payouts: state.payouts.map(payouts.adminView),
  }), true);
  post(admin + 'costs', approveCost, 'finance');
  post(admin + 'release', release, 'finance');
  post(admin + 'payouts', payouts.decide, 'finance');
  post(admin + 'reconcile', (state, actor, input) => {
    fields(input, ['id', 'decision', 'eventId', 'reason', 'bankReference']);
    uuid(input.eventId);
    const orders = [...state.subscriptions, ...state.orders];
    const row = orders.find(order => order.id === input.id);
    if (!row) throw localizedError(404, 'errors.notFound');
    if ([row.userId, row.ownerId, row.buyerId].includes(actor.sub)) forbid();
    if (typeof input.reason !== 'string' || !input.reason.trim() || input.reason.length > 300) throw localizedError(422, 'errors.validation');
    const conflict = () => { throw localizedError(409, 'errors.validation'); };
    if (input.decision !== 'refund_uncredited' || row.evidence?.status !== 'paid') conflict();
    refundReceipt(state, input.eventId, input.bankReference, 'uncredited', row.id);
    if (row.reconciliation) {
      const previous = row.reconciliation;
      if (previous.eventId !== input.eventId || previous.actorId !== actor.sub ||
          previous.decision !== input.decision || previous.reason !== input.reason) conflict();
      return { status: row.status };
    }
    if (orders.some(order => order.reconciliation?.eventId === input.eventId || order.evidence?.eventId === input.eventId)) conflict();
    if (row.status !== 'review') conflict();
    row.reconciliation = { id: row.id, decision: input.decision, eventId: input.eventId, reason: input.reason,
      actorId: actor.sub, at: new Date().toISOString() };
    row.status = 'refunded';
    row.refundedVnd = row.amountVnd;
    state.audit.push({ type: 'reconciliation', ...row.reconciliation });
    return { status: row.status };
  }, 'finance');
  post(admin + 'refunds', (state, actor, input) => {
    const order = state.orders.find(row => row.id === input.orderId);
    if (!order) throw localizedError(404, 'errors.notFound');
    const reserved = grant => grant?.reservedAt && !grant.designId;
    if (reserved(order.license) || order.items?.some(item => reserved(item.license))) throw localizedError(409, 'errors.validation');
    const { bankReference, ...request } = input;
    refundReceipt(state, request.eventId, bankReference, 'refund', order.id);
    const result = refund(state, actor, request);
    order.refundedVnd = state.ledger.filter(e => e.type === 'refund' && e.orderId === order.id)
      .reduce((n, e) => n + Math.abs(e.amountVnd), 0);
    if (order.amountVnd === order.refundedVnd) order.status = 'refunded';
    return result;
  }, 'finance');
  post('/creator/payouts', payouts.request);
  {
    post('/community/quotes', async (state, actor, input, { tx }) => {
      const row = input.bundleId ? state.bundles?.find(w => w.id === input.bundleId) : state.works.find(w => w.id === input.workId);
      if (row && !(await activeSender(row.ownerId, tx))) forbid();
      if (!state.flags.paymentReady) throw localizedError(503, 'errors.payment.payOsConfig');
      const result = quote(state, actor, input);
      if (result.quote?.kind === 'bundle') await checkMedia(state, state.quotes.find(q => q.id === result.quote.id), tx);
      return result;
    });
    post('/community/orders', async (state, actor, input, { tx }) => {
      const result = placeOrder(state, actor, input);
      const order = purchase(state, actor, result.order.id);
      if (!(await activeSender(order.ownerId, tx))) forbid();
      if (order.status === 'pending') await checkMedia(state, order, tx);
      return payments.start(state, result);
    });
  }
  get('/community/orders/:id', (state, actor, { id }) => ({ order: orderView(purchase(state, actor, id)) }));
  router.on('POST', '/community/orders/:id/use', async ({ req, res, params }) => {
    const body = await parseJson(req, 1024);
    const actor = await principal(req);
    if (body.expectedOwnerId !== actor.sub || Object.keys(body).some(key => !['expectedOwnerId', 'itemId'].includes(key))) forbid();
    if (Object.hasOwn(body, 'itemId')) uuid(body.itemId, 'itemId');
    if (!limit.consume(actor.sub)) throw localizedError(429, 'errors.rateLimit');
    const recheck = async tx => {
      const user = await currentAccount(req, tx);
      if (!user || user.id !== actor.sub || user.role !== 'sender') forbid();
    };
    sendJson(res, 200, await useLicense(store, designs, actor, params.id, body.itemId, recheck));
  });
  return payments;
}
