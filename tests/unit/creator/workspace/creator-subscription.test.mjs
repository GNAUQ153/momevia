import assert from 'node:assert/strict';
import test from 'node:test';
import { approveSeller, seller, settleSubscription, subscribe } from '../../../../src/modules/creator/subscription.mjs';

const author = { sub: 'qa-author', role: 'sender' };
const admin = { sub: 'qa-admin', role: 'admin' };
const fee = 123456;
const start = Date.parse('2028-02-29T12:34:56.007Z');
const approval = { userId: author.sub, expectedRevision: 0, decision: 'approve', reason: 'Test only' };
const request = { mutationId: 'first', amountVnd: fee };
const event = (order, eventId = 'event1') => ({ orderId: order.id, eventId, reference: order.reference, amountVnd: fee,
  currency: 'VND', environment: 'simulation', status: 'paid' });

function fixture(approved = true) {
  const state = { profiles: [{ userId: author.sub, status: 'active' }], approvals: [], audit: [],
    versions: [{ id: 'template', ownerId: author.sub, status: 'approved' }], subscriptions: [], memberships: [] };
  if (approved) approveSeller(state, admin, approval);
  return state;
}

function refused(state, task, status) {
  const before = structuredClone(state);
  assert.throws(task, { status });
  assert.deepEqual(state, before);
}

test('Q17 Seller approval requires an active profile, an approved sample and a separate admin', () => {
  const state = fixture(false);
  assert.deepEqual(seller(state, author.sub, start), { approved: false, canSell: false, expiresAt: null, order: null });
  refused(state, () => subscribe(state, author, request, fee, start), 403);
  refused(state, () => approveSeller(state, author, approval), 403);
  refused(state, () => approveSeller(state, { ...admin, sub: author.sub }, approval), 403);
  state.versions[0].status = 'pending';
  refused(state, () => approveSeller(state, admin, approval), 403);
  state.versions[0].status = 'approved';
  state.profiles[0].status = 'suspended';
  refused(state, () => approveSeller(state, admin, approval), 403);
  state.profiles[0].status = 'active';
  assert.deepEqual(approveSeller(state, admin, approval), { userId: author.sub, status: 'approved', revision: 1 });
  refused(state, () => approveSeller(state, admin, approval), 409);
  refused(state, () => subscribe(state, admin, request, fee, start), 403);
  refused(state, () => subscribe(state, author, request, null, start), 503);
  refused(state, () => subscribe(state, author, request, fee + 1, start), 409);
  assert.equal(seller(state, author.sub, start).canSell, false);
});

test('Q17 Wrong or malformed evidence never grants access, and two tabs or retries create exactly one annual period', () => {
  const state = fixture();
  const first = subscribe(state, author, request, fee, start);
  const second = { ...request, mutationId: 'second' };
  assert.deepEqual(subscribe(state, author, second, fee, start), first);
  assert.equal(state.subscriptions.length, 1);
  refused(state, () => subscribe(state, author, { ...request, amountVnd: fee + 1 }, fee + 1, start), 409);
  const paid = event(first.order);
  refused(state, () => settleSubscription(state, author, paid, start), 403);
  refused(state, () => settleSubscription(state, { ...admin, sub: author.sub }, paid, start), 403);
  refused(state, () => settleSubscription(state, admin, { ...paid, orderId: 'missing' }, start), 404);
  for (const patch of [{ currency: 'USD' }, { environment: 'production' }, { amountVnd: String(fee) },
    { amountVnd: 0 }, { amountVnd: false }, { status: 'unknown' }, { eventId: '' }, { canSell: true }])
    refused(state, () => settleSubscription(state, admin, { ...paid, ...patch }, start), 422);
  for (const patch of [{ amountVnd: fee - 1 }, { reference: 'wrong' }])
    refused(state, () => settleSubscription(state, admin, { ...paid, ...patch }, start), 409);
  assert.equal(seller(state, author.sub, start).canSell, false);
  const result = settleSubscription(state, admin, paid, start);
  assert.equal(result.order.status, 'paid');
  assert.deepEqual(settleSubscription(state, admin, paid, start + 1), result);
  assert.deepEqual(subscribe(state, author, second, fee, start + 1), result);
  refused(state, () => settleSubscription(state, admin, { ...paid, eventId: 'again' }, start + 2), 409);
  refused(state, () => settleSubscription(state, admin, { ...paid, status: 'failed' }, start + 2), 409);
  assert.equal(state.memberships.length, 1);
  assert.deepEqual(state.subscriptions[0].evidence, paid);
  assert.equal(state.audit.filter(row => row.decision === 'paid').length, 1);
  assert.equal(seller(state, author.sub, start).canSell, true);
  assert.equal(seller(state, admin.sub, start).canSell, false);
  state.subscriptions[0].evidence.amountVnd++;
  assert.equal(seller(state, author.sub, start).canSell, false);
});

test('Q17 Failed events, expired orders and suspension cannot be converted into an annual grant', () => {
  const state = fixture();
  const first = subscribe(state, author, request, fee, start).order;
  const failed = { ...event(first), status: 'failed' };
  assert.equal(settleSubscription(state, admin, failed, start).order.status, 'failed');
  refused(state, () => settleSubscription(state, admin, event(first, 'changed'), start), 409);
  const next = subscribe(state, author, { ...request, mutationId: 'new' }, fee, start).order;
  refused(state, () => settleSubscription(state, admin, event(next), start), 409);
  const expiry = Date.parse(next.expiresAt);
  refused(state, () => settleSubscription(state, admin, event(next, 'late'), expiry), 409);
  assert.equal(seller(state, author.sub, expiry).order.status, 'expired');
  const pending = subscribe(state, author, { ...request, mutationId: 'later' }, fee, expiry).order;
  state.profiles[0].status = 'suspended';
  refused(state, () => settleSubscription(state, admin, event(pending, 'blocked'), expiry), 403);
  state.profiles[0].status = 'active';
  approveSeller(state, admin, { ...approval, decision: 'suspend', expectedRevision: 1 });
  assert.equal(seller(state, author.sub, expiry).order.status, 'review');
  assert.equal(state.audit.at(-1).decision, 'seller_suspended');
  refused(state, () => settleSubscription(state, admin, event(pending, 'blocked'), expiry), 409);
  approveSeller(state, admin, { ...approval, expectedRevision: 2 });
  refused(state, () => subscribe(state, author, { ...request, mutationId: 'duplicate' }, fee, expiry), 409);
  assert.deepEqual(state.memberships, []);
});

test('Q18 UTC leap-day renewal extends the current term, excludes its end instant and restarts only after a real gap', () => {
  const state = fixture();
  const buy = (mutationId, now) => {
    const { order } = subscribe(state, author, { ...request, mutationId }, fee, now);
    settleSubscription(state, admin, event(order, mutationId), now);
  };
  buy('first', start);
  assert.equal(seller(state, author.sub, start - 1).canSell, false);
  assert.equal(seller(state, author.sub, start).expiresAt, '2029-02-28T12:34:56.007Z');
  buy('renew', start + 1000);
  assert.equal(state.memberships[1].startAt, state.memberships[0].endAt);
  assert.equal(seller(state, author.sub, start + 1000).expiresAt, '2030-02-28T12:34:56.007Z');
  const end = Date.parse(state.memberships[1].endAt);
  assert.equal(seller(state, author.sub, end - 1).canSell, true);
  assert.equal(seller(state, author.sub, end).canSell, false);
  buy('after-gap', end + 5000);
  assert.equal(state.memberships[2].startAt, new Date(end + 5000).toISOString());
  assert.equal(seller(state, author.sub, end + 1).canSell, false);
  assert.equal(seller(state, author.sub, end + 5000).canSell, true);
  approveSeller(state, admin, { ...approval, decision: 'suspend', expectedRevision: 1 });
  assert.equal(seller(state, author.sub, end + 5000).canSell, false);
  assert.equal(state.memberships.length, 3);
});
