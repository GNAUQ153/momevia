import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { paymentReference } from '../payments/settlement-evidence.mjs';

const policyVersion = 'payos-year-v1';
const pendingMs = 30 * 60 * 1000;
const iso = ms => new Date(ms).toISOString();
const amount = value => Number.isSafeInteger(value) && value > 0 && value <= 999_999_999;
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,190}$/.test(value);
const active = (state, userId) => state.profiles?.find(row => row.userId === userId && row.status === 'active');
const approvalFor = (state, userId) => state.approvals?.find(row => row.userId === userId);

function fail(status, code) {
  const key = { 401: 'errors.unauthorized', 403: 'errors.forbidden', 404: 'errors.notFound',
    503: 'errors.unavailable' }[status] ?? 'errors.validation';
  throw Object.assign(localizedError(status, key), { code });
}
const invalid = () => fail(422, 'SUBSCRIPTION_INVALID');
const forbidden = () => fail(403, 'SELLER_FORBIDDEN');
const conflict = () => fail(409, 'SUBSCRIPTION_CONFLICT');

function requireActor(actor, role) {
  if (!identifier(actor?.sub)) fail(401, 'CREATOR_AUTH_REQUIRED');
  if (actor.role !== role) forbidden();
}

function exact(input, keys) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || Object.keys(input).length !== keys.length ||
    !keys.every(key => Object.hasOwn(input, key))) invalid();
}

function anniversary(start) {
  const date = new Date(start);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  if (date.getUTCMonth() !== month) date.setUTCDate(0); // Feb 29 becomes Feb 28, preserving time of day.
  return date.toISOString();
}

export function checkoutFields(order, status) {
  if (status !== 'pending' || order.environment !== 'payos' || typeof order.checkoutUrl !== 'string') return {};
  const url = URL.parse(order.checkoutUrl);
  if (url?.origin !== 'https://pay.payos.vn' || url.protocol !== 'https:' || url.username || url.password) return {};
  return { checkoutUrl: url.href };
}

export function subscriptionOrderView(order, now = Date.now()) {
  if (!order) return null;
  const { id, reference, amountVnd, currency, environment, createdAt, expiresAt } = order;
  const status = order.status === 'pending' && !(now < Date.parse(expiresAt)) ? 'expired' : order.status;
  return { id, reference, status, amountVnd, currency, environment, createdAt, expiresAt, ...checkoutFields(order, status) };
}

function matches(order, event) {
  return order.environment === 'payos' && order.currency === 'VND' && event.environment === order.environment &&
    event.currency === order.currency && event.orderId === order.id && event.reference === order.reference &&
    amount(order.amountVnd) && event.amountVnd === order.amountVnd;
}

function verifiedPeriod(row, order) {
  const evidence = order?.evidence;
  return row.policyVersion === policyVersion && order?.status === 'paid' && evidence?.status === 'paid' &&
    paymentReference(evidence.eventId) && identifier(order.reference) && matches(order, evidence) && order.userId === row.userId &&
    Date.parse(order.createdAt) <= Date.parse(order.settledAt) && Date.parse(order.settledAt) < Date.parse(order.expiresAt) &&
    Date.parse(order.settledAt) <= Date.parse(row.startAt) &&
    order.startAt === row.startAt && order.endAt === row.endAt && Number.isFinite(Date.parse(row.startAt)) &&
    row.endAt === anniversary(row.startAt);
}

export function seller(state, userId, now = Date.now()) {
  // Current account status and sender role are resolved by Identity before entering this module.
  const approved = Boolean(identifier(userId) && active(state, userId) && approvalFor(state, userId)?.status === 'approved');
  const orders = (state.subscriptions ?? []).filter(order => order.userId === userId && order.environment === 'payos');
  const indexed = new Map(orders.map(order => [order.id, order]));
  const periods = (state.memberships ?? []).filter(row => row.userId === userId && verifiedPeriod(row, indexed.get(row.orderId)));
  periods.sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  let end = -Infinity;
  // Future renewals must form an unbroken chain. A future period on its own cannot activate selling today.
  for (const period of periods) {
    if (Date.parse(period.startAt) > Math.max(now, end)) break;
    end = Math.max(end, Date.parse(period.endAt));
  }
  return { canSell: approved && Number.isSafeInteger(now) && now < end, approved,
    expiresAt: Number.isFinite(end) ? iso(end) : null, order: subscriptionOrderView(orders[0], now) };
}

export function approveSeller(state, admin, input) {
  requireActor(admin, 'admin');
  exact(input, ['userId', 'decision', 'reason', 'expectedRevision']);
  const { userId, decision, reason, expectedRevision } = input;
  if (!identifier(userId) || !['approve', 'suspend'].includes(decision) || typeof reason !== 'string' ||
    !reason.trim() || reason.length > 300 || /[\u0000-\u001f\u007f]/u.test(reason) ||
    !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 0xFFFFFFFF) invalid();
  if (userId === admin.sub) forbidden();
  const current = approvalFor(state, userId);
  if ((current?.revision ?? 0) !== expectedRevision) conflict();
  const status = decision === 'approve' ? 'approved' : 'suspended';
  if (current?.status === status || (!current && status === 'suspended')) conflict();
  const sample = state.versions.find(row => row.ownerId === userId && row.status === 'approved');
  if (status === 'approved' && (!state.flags?.profiles || !active(state, userId) || !sample)) forbidden();
  const at = iso(Date.now());
  const revision = expectedRevision + 1;
  const approval = { userId, revision, status, sampleId: sample?.id ?? current?.sampleId, updatedAt: at, updatedBy: admin.sub };
  state.audit.push({ type: 'seller', actorId: admin.sub, userId, revision, decision, reason: reason.trim(),
    from: current?.status ?? null, to: status, sampleId: approval.sampleId, at });
  if (current) Object.assign(current, approval);
  else state.approvals.push(approval);
  if (status === 'suspended') {
    for (const order of state.subscriptions) {
      if (order.userId !== userId || order.status !== 'pending' || order.environment !== 'payos') continue;
      Object.assign(order, { status: 'review', reviewReason: 'seller_suspended' });
      state.audit.push({ type: 'subscription', actorId: admin.sub, userId, orderId: order.id, decision: 'seller_suspended', at });
    }
  }
  return { userId, revision, status };
}

export function subscribe(state, actor, input, annualFeeVnd, now = Date.now()) {
  requireActor(actor, 'sender');
  exact(input, ['mutationId', 'amountVnd']);
  const { mutationId, amountVnd } = input;
  if (!identifier(mutationId) || !amount(amountVnd) || !Number.isSafeInteger(now)) invalid();
  const userId = actor.sub;
  if (!seller(state, userId, now).approved) forbidden();
  const own = state.subscriptions.filter(row => row.userId === userId && row.environment === 'payos');
  const previous = own.find(row => row.mutationIds.includes(mutationId));
  if (previous) {
    if (previous.amountVnd !== amountVnd) conflict();
    return { order: subscriptionOrderView(previous, now) };
  }
  if (!state.flags?.subscription || !state.flags.profiles) forbidden();
  if (state.flags?.accepting === false || state.flags?.profileIntake === false) throw localizedError(403, 'creator.settings.pausedError');
  if (own.some(row => row.status === 'review')) conflict();
  if (!amount(annualFeeVnd) || state.flags.paymentReady === false) fail(503, 'SUBSCRIPTION_UNAVAILABLE');
  if (amountVnd !== annualFeeVnd) conflict();
  const approvalRevision = approvalFor(state, userId).revision;
  const pending = own.find(row => row.status === 'pending' && now < Date.parse(row.expiresAt) &&
    row.approvalRevision === approvalRevision);
  if (pending) {
    if (pending.amountVnd !== amountVnd) conflict();
    // Retain the second tab's key too, so retrying it after settlement cannot start a renewal.
    pending.mutationIds.push(mutationId);
    return { order: subscriptionOrderView(pending, now) };
  }
  const order = { id: randomUUID(), userId, reference: randomUUID(), approvalRevision, mutationIds: [mutationId],
    amountVnd, currency: 'VND', environment: 'payos', status: 'pending', createdAt: iso(now), expiresAt: iso(now + pendingMs) };
  state.subscriptions.unshift(order);
  state.audit.push({ type: 'subscription', actorId: userId, orderId: order.id, decision: 'created', at: order.createdAt });
  return { order: subscriptionOrderView(order, now) };
}

// Invoked only by the server after it verifies a provider webhook or inquiry.
export function settleSubscription(state, actor, input, now = Date.now(), accountsActive = true) {
  requireActor(actor, 'system');
  if (actor.sub !== 'payos') forbidden();
  exact(input, ['orderId', 'eventId', 'reference', 'amountVnd', 'status', 'currency', 'environment']);
  const { orderId, eventId, reference, amountVnd, status, currency, environment } = input;
  if (![orderId, reference].every(identifier) || !paymentReference(eventId) || !amount(amountVnd) || !['paid', 'failed'].includes(status) ||
    currency !== 'VND' || environment !== 'payos' || !Number.isSafeInteger(now)) invalid();
  const order = state.subscriptions.find(row => row.id === orderId);
  if (!order) fail(404, 'SUBSCRIPTION_NOT_FOUND');
  if (!matches(order, input)) conflict();
  if (state.orders.some(row => row.reference === reference || row.evidence?.eventId === eventId)) conflict();
  const replay = state.subscriptions.find(row => row.evidence?.eventId === eventId);
  if (replay) {
    if (replay !== order || replay.evidence.status !== status || !matches(order, replay.evidence)) conflict();
    return { order: subscriptionOrderView(order, now) };
  }
  if (!['pending', 'expired', 'review'].includes(order.status) || order.evidence || order.reconciliation ||
    state.memberships.some(row => row.orderId === orderId)) conflict();
  const { userId } = order;
  const entitlement = seller(state, userId, now);
  const at = iso(now);
  const eligible = order.status === 'pending' && Date.parse(order.createdAt) <= now && now < Date.parse(order.expiresAt) &&
    accountsActive === true && entitlement.approved && approvalFor(state, userId).revision === order.approvalRevision;
  const decision = status === 'paid' && !eligible ? 'review' : status;
  if (decision === 'paid') {
    const startAt = entitlement.canSell ? entitlement.expiresAt : at;
    const endAt = anniversary(startAt);
    state.memberships.push({ userId, orderId, startAt, endAt, policyVersion });
    Object.assign(order, { startAt, endAt });
  }
  Object.assign(order, { status: decision, evidence: { ...input }, settledAt: at });
  state.audit.push({ type: 'subscription', actorId: actor.sub, userId, orderId, decision, at });
  return { order: subscriptionOrderView(order, now) };
}
