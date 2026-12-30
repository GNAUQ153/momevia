import assert from 'node:assert/strict';
import test from 'node:test';
import {
  approveCost, costFor, decidePayout, recordSale, refund, release, requestPayout, statement,
} from '../../../../src/modules/creator/ledger.mjs';

const ownerId = 'qa-seller';
const workId = 'qa-work';
const actor = { sub: ownerId, role: 'sender' };
const admin = { sub: 'qa-admin', role: 'admin' };
const reason = 'Bank confirmation';
const cost = { workId, sourceId: 'proof-A', costVnd: 8000, expectedRevision: 0, reason };
const settle = { ownerId, eventId: 'release-1', reason };
const payout = { mutationId: 'withdraw-1', amountVnd: 19400 };
const sale = (id, amountVnd = 20000, feeBps = 500, costRevision = 1) =>
  ({ id, workId, ownerId, amountVnd, feeBps, costRevision, status: 'paid', environment: 'payos', buyerId: 'qa-buyer-' + id });
const reverse = (orderId, amountVnd = 20000, eventId = 'refund-1') => ({ orderId, amountVnd, eventId, reason });

function fixture(approved = true) {
  const state = { flags: { payouts: true, accepting: true }, works: [{ id: workId, ownerId }], ledger: [], costs: [], payouts: [], orders: [], audit: [] };
  if (approved) approveCost(state, admin, cost);
  return state;
}

function check(state, expected) {
  const view = statement(state, ownerId);
  assert.equal(view.balanced, true);
  assert.equal(view.grossVnd - view.refundedVnd, view.revenueVnd);
  assert.equal(view.creditedVnd + view.feeVnd, view.revenueVnd);
  assert.equal(view.pendingVnd + view.availableVnd + view.heldVnd + view.withdrawnVnd - view.deficitVnd, view.creditedVnd);
  for (const [key, value] of Object.entries(expected)) assert.equal(view[key], value, key);
}

function refused(state, action, status) {
  const previous = structuredClone(state);
  assert.throws(action, { status });
  assert.deepEqual(state, previous);
}

test('Q21 VND rounding uses cumulative positive profit and rejects unsafe or out-of-policy rates and amounts', () => {
  const state = fixture();
  let previous = 0;
  for (const [net, fee] of [[0, 0], [8000, 0], [8019, 0], [8020, 1], [20000, 600], [40000, 1600]]) {
    if (net) recordSale(state, sale('sale-' + net, net - previous));
    check(state, { revenueVnd: net, feeVnd: fee, pendingVnd: net - fee });
    previous = net;
  }
  for (const bps of [-1, 500.1, 501, '500', Infinity, null])
    refused(state, () => recordSale(state, sale('bad', 100, bps)), 422);
  for (const amount of [-1, 0, 1.5, '100', 1_000_000_000, Number.MAX_SAFE_INTEGER + 1])
    refused(state, () => recordSale(state, sale('bad', amount)), 422);
  refused(state, () => recordSale(state, { ...sale('bad'), status: 'pending' }), 422);
  refused(state, () => recordSale(state, { ...sale('bad'), environment: 'production' }), 403);
  refused(state, () => recordSale(state, { ...sale('bad'), environment: undefined }), 403);
});

test('Q22 Two serialized buyer commits share cost and duplicate attempts cannot rewrite evidence', () => {
  const state = fixture();
  const first = recordSale(state, sale('a'));
  const second = recordSale(state, sale('b'));
  assert.deepEqual([first.feeVnd, second.feeVnd], [600, 1000]);
  const before = structuredClone(state);
  assert.deepEqual(recordSale(state, sale('a')), first);
  assert.deepEqual(state, before);
  refused(state, () => recordSale(state, sale('a', 30000)), 409);
  refused(state, () => recordSale(state, sale('b', 20000, 300)), 409);
  check(state, { feeVnd: 1600, creditedVnd: 38400, pendingVnd: 38400 });
  assert.equal(state.ledger.length, 2);
  assert.doesNotMatch(JSON.stringify(statement(state, ownerId)), /qa-buyer/);
  assert.deepEqual(statement(state, 'other').entries, []);
});

for (const [rate, expected] of [[500, 1000], [300, 600], [0, 0]]) {
  test('Q23 Refund either order at ' + rate + ' bps and reverse only fees actually collected', () => {
    for (const [first, second] of [['a', 'b'], ['b', 'a']]) {
      const state = fixture();
      recordSale(state, sale('a', 20000, rate));
      recordSale(state, sale('b', 20000, rate));
      const input = reverse(first);
      const adjustment = refund(state, admin, input);
      assert.equal(adjustment.feeVnd, -expected || 0);
      const retained = rate * 12 / 10;
      check(state, { revenueVnd: 20000, feeVnd: retained, pendingVnd: 20000 - retained });
      const before = structuredClone(state);
      assert.deepEqual(refund(state, admin, input), adjustment);
      assert.deepEqual(state, before);
      refused(state, () => refund(state, admin, reverse(second)), 409);
      refused(state, () => refund(state, admin, reverse(first, 1, 'excess')), 409);
      refund(state, admin, reverse(second, 20000, 'refund-2'));
      check(state, { feeVnd: 0, pendingVnd: 0, refundedVnd: 40000, revenueVnd: 0 });
    }
  });
}

test('Q23 Partial refunds and a later fee change never retroactively apply the new rate', () => {
  const state = fixture();
  recordSale(state, sale('a', 20000, 300));
  recordSale(state, sale('b', 20000, 500));
  check(state, { feeVnd: 1360 });
  refund(state, admin, reverse('a', 10000));
  check(state, { revenueVnd: 30000, feeVnd: 1060 });
  refused(state, () => refund(state, admin, reverse('a', 10001, 'excess')), 409);
  refund(state, admin, reverse('a', 10000, 'refund-2'));
  check(state, { revenueVnd: 20000, feeVnd: 600 });
  refund(state, admin, reverse('b', 20000, 'refund-3'));
  check(state, { revenueVnd: 0, feeVnd: 0 });
});

test('Q24 Holds survive ambiguous execution, duplicate events are inert and refunds after withdrawal show a deficit', () => {
  const state = fixture();
  recordSale(state, sale('a'));
  refused(state, () => requestPayout(state, actor, payout), 409);
  const released = release(state, admin, settle);
  assert.deepEqual(release(state, admin, settle), released);
  check(state, { pendingVnd: 0, availableVnd: 19400 });
  const result = requestPayout(state, actor, payout);
  assert.deepEqual(requestPayout(state, actor, payout), result);
  refused(state, () => requestPayout(state, actor, { ...payout, amountVnd: 1 }), 409);
  refused(state, () => requestPayout(state, actor, { ...payout, mutationId: 'withdraw-2' }), 409);
  const input = { id: result.payout.id, decision: 'unknown', eventId: 'unknown', reason };
  decidePayout(state, admin, input);
  check(state, { heldVnd: 19400, availableVnd: 0 });
  refused(state, () => decidePayout(state, admin, { ...input, decision: 'paid' }), 409);
  const paid = { ...input, eventId: 'paid', decision: 'paid' };
  refused(state, () => decidePayout(state, { ...admin, sub: ownerId }, paid), 403);
  decidePayout(state, admin, paid);
  const before = structuredClone(state);
  decidePayout(state, admin, paid);
  assert.deepEqual(state, before);
  refused(state, () => decidePayout(state, admin, { ...paid, eventId: 'repeat' }), 409);
  refund(state, admin, reverse('a'));
  check(state, { creditedVnd: 0, heldVnd: 0, withdrawnVnd: 19400, deficitVnd: 19400, availableVnd: 0 });
  refused(state, () => requestPayout(state, actor, { mutationId: 'again', amountVnd: 1 }), 409);
});

test('Q24 A known deficit blocks a new transfer and cannot be bypassed with an unknown decision', () => {
  const state = fixture();
  recordSale(state, sale('a'));
  release(state, admin, settle);
  const { payout: held } = requestPayout(state, actor, payout);
  refund(state, admin, reverse('a'));
  check(state, { heldVnd: 19400, deficitVnd: 19400, withdrawnVnd: 0 });
  for (const decision of ['paid', 'unknown']) {
    refused(state, () => decidePayout(state, admin, { id: held.id, decision, eventId: decision, reason }), 409);
  }
  decidePayout(state, admin, { id: held.id, decision: 'failed', eventId: 'stopped', reason });
  check(state, { heldVnd: 0, availableVnd: 0, deficitVnd: 0, withdrawnVnd: 0 });
});

test('Q24 An unknown transfer predating a refund may be reconciled exactly once', () => {
  const state = fixture();
  recordSale(state, sale('a'));
  release(state, admin, settle);
  const { payout: held } = requestPayout(state, actor, payout);
  decidePayout(state, admin, { id: held.id, decision: 'unknown', eventId: 'sent', reason });
  refund(state, admin, reverse('a'));
  state.flags.payouts = state.flags.accepting = false;
  const paid = { id: held.id, decision: 'paid', eventId: 'confirmed', reason };
  decidePayout(state, admin, paid);
  decidePayout(state, admin, paid);
  check(state, { heldVnd: 0, deficitVnd: 19400, withdrawnVnd: 19400 });
});

test('Q24 A delayed provider failure releases the old hold once even after pausing payouts and refunding', () => {
  const state = fixture();
  recordSale(state, sale('a'));
  release(state, admin, settle);
  for (const flag of ['payouts', 'accepting']) {
    state.flags[flag] = false;
    refused(state, () => requestPayout(state, actor, payout), 403);
    state.flags[flag] = true;
  }
  const { payout: held } = requestPayout(state, actor, payout);
  const sent = { id: held.id, decision: 'unknown', eventId: 'sending', reason };
  decidePayout(state, admin, sent);
  refund(state, admin, reverse('a'));
  state.flags.payouts = state.flags.accepting = false;
  assert.equal(requestPayout(state, actor, payout).payout.status, 'unknown');
  check(state, { heldVnd: 19400, deficitVnd: 19400 });
  const failure = { id: held.id, decision: 'failed', eventId: 'failed', reason };
  decidePayout(state, admin, failure);
  decidePayout(state, admin, failure);
  assert.equal(decidePayout(state, admin, sent).payout.status, 'failed');
  refused(state, () => decidePayout(state, admin, { ...failure, decision: 'paid', eventId: 'paid' }), 409);
  check(state, { heldVnd: 0, deficitVnd: 0, availableVnd: 0, withdrawnVnd: 0 });
});

test('Q24 A confirmed failure releases exactly one hold; unbalanced data blocks payout', () => {
  const state = fixture();
  recordSale(state, sale('a'));
  release(state, admin, settle);
  const { payout: pending } = requestPayout(state, actor, payout);
  const input = { id: pending.id, decision: 'failed', eventId: 'failure', reason };
  decidePayout(state, admin, input);
  decidePayout(state, admin, input);
  check(state, { availableVnd: 19400, heldVnd: 0, withdrawnVnd: 0 });
  state.ledger[0].creditedVnd++;
  assert.equal(statement(state, ownerId).balanced, false);
  refused(state, () => requestPayout(state, actor, { ...payout, mutationId: 'again' }), 409);
});

test('Q25 A full refund after a post-release correction clears residual credits without creating fictitious debt', () => {
  const state = fixture();
  recordSale(state, sale('a'));
  release(state, admin, settle);
  approveCost(state, admin, { ...cost, costVnd: 12000, expectedRevision: 1 });
  check(state, { feeVnd: 400, pendingVnd: 200, availableVnd: 19400 });
  refund(state, admin, reverse('a'));
  check(state, { pendingVnd: 0, availableVnd: 0, deficitVnd: 0, creditedVnd: 0, feeVnd: 0 });
});

test('Q25 Evidence belongs to one work across revisions; corrections only return outstanding fees once', () => {
  const state = fixture(false);
  assert.equal(costFor(state, workId), null);
  refused(state, () => recordSale(state, sale('a')), 409);
  refused(state, () => approveCost(state, actor, cost), 403);
  refused(state, () => approveCost(state, { ...admin, sub: ownerId }, cost), 403);
  approveCost(state, admin, cost);
  state.works.push({ id: 'another-work', ownerId });
  refused(state, () => approveCost(state, admin, { ...cost, workId: 'another-work', sourceId: 'PROOF-a' }), 409);
  refused(state, () => approveCost(state, admin, cost), 409);
  recordSale(state, sale('a'));
  const original = structuredClone(state.ledger[0]);
  const correct = (costVnd, expectedRevision) => approveCost(state, admin, { ...cost, costVnd, expectedRevision });
  correct(12000, 1);
  check(state, { feeVnd: 400, pendingVnd: 19600 });
  correct(8000, 2);
  correct(12000, 3);
  check(state, { feeVnd: 400, pendingVnd: 19600 });
  correct(8000, 4);
  refused(state, () => recordSale(state, sale('b')), 409);
  const next = recordSale(state, sale('b', 20000, 500, 5));
  assert.equal(next.feeVnd, 1000);
  check(state, { feeVnd: 1400, creditedVnd: 38600 });
  correct(50000, 5);
  correct(55000, 6);
  check(state, { feeVnd: 0, creditedVnd: 40000 });
  assert.deepEqual(state.ledger[0], original);
  assert.equal(state.costs.length, 7);
  assert.equal(state.ledger.filter(row => row.type === 'adjustment').reduce((sum, row) => sum + row.feeVnd, 0), -1600);
  assert.equal(state.audit.filter(row => row.type === 'cost' && row.reason === reason).length, 7);
  assert.equal(refund(state, admin, reverse('a')).feeVnd, 0);
  assert.equal(refund(state, admin, reverse('b', 20000, 'last')).feeVnd, 0);
  check(state, { pendingVnd: 0, feeVnd: 0, revenueVnd: 0 });
});

test('All admin actions reject forged authority, self approvals and unrelated event replays', () => {
  const state = fixture();
  const order = sale('a');
  state.orders.push(order);
  recordSale(state, order);
  for (const who of [actor, { ...admin, sub: ownerId }]) {
    refused(state, () => release(state, who, settle), 403);
    refused(state, () => refund(state, who, reverse('a')), 403);
  }
  refused(state, () => refund(state, { ...admin, sub: order.buyerId }, reverse('a')), 403);
  refused(state, () => release(state, admin, { ...settle, reason: '  ' }), 422);
  refused(state, () => requestPayout(state, actor, { ...payout, ownerId }), 422);
  release(state, admin, settle);
  refused(state, () => refund(state, admin, reverse('a', 1, settle.eventId)), 409);
});
