import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { requireAdminPermission } from '../../../../src/modules/admin-audit/index.mjs';
import { registerCommerce } from '../../../../src/modules/creator/commerce-routes.mjs';
import { approveCost, recordSale, refund, release, statement } from '../../../../src/modules/creator/ledger.mjs';
import { billingConfig } from '../../../../src/modules/creator/payment-settings.mjs';

const owner = { role: 'sender', sub: 'seller' };
const admin = { role: 'admin', sub: 'finance' };
const bank = { bankBin: '000000', accountNumber: '0000123456', accountName: 'TEST ONLY' };
const request = { mutationId: 'request-one', amountVnd: 19400, destination: bank };
const decision = (id, decision = 'approve') => ({ id, decision, eventId: randomUUID(), reason: 'Review payout' });
const requestPath = '/creator/payouts';
const approvePath = '/admin/community/payouts';

// Each write works on a private copy. Only a successful commit publishes the copy,
// and provider callbacks run after that commit, as they do in the HTTP controller.
function fixture() {
  const config = billingConfig({ env: {}, secret: 'fixture-only-secret-'.repeat(2), baseUrl: 'https://example.test' });
  const payoutCredentials = { clientId: 'test-merchant', apiKey: 'test-api-key', checksumKey: 'test-checksum-key' };
  const initial = {
    flags: { payouts: true, payoutReady: true, accepting: true },
    works: [{ id: 'work', ownerId: owner.sub }], ledger: [], costs: [], payouts: [], orders: [], subscriptions: [],
    profiles: [], audit: [],
  };
  initial.creatorSettings = { billing: config.update(initial, {
    source: 'shared', annualFeeVnd: null, feeBps: 500, payoutCredentials,
  }) };
  approveCost(initial, admin, { workId: 'work', expectedRevision: 0, costVnd: 8000, sourceId: 'source', reason: 'Approved' });
  recordSale(initial, { id: 'sale', workId: 'work', ownerId: owner.sub, amountVnd: 20000, feeBps: 500,
    costRevision: 1, status: 'paid', buyerId: 'buyer', environment: 'payos' });
  release(initial, admin, { ownerId: owner.sub, eventId: 'release', reason: 'Available' });

  let current = initial, tail = Promise.resolve();
  const controls = { active: true, abortCommit: false };
  const store = {
    read: action => action(structuredClone(current)),
    update(action) {
      const next = tail.then(async () => {
        const draft = structuredClone(current);
        const value = await action(draft, { transaction: true });
        if (controls.abortCommit) {
          controls.abortCommit = false;
          throw new Error('Commit failed');
        }
        current = draft;
        return value;
      });
      tail = next.catch(() => {});
      return next;
    },
  };
  const calls = { creates: [], queries: [], lists: [], credentials: [] };
  const provider = {
    create(payload, key) {
      const saved = current.payouts.find(row => row.id === key);
      calls.creates.push({ payload, key, committedStatus: saved?.status, approvalId: saved?.transfer?.approvalId });
      return controls.create(payload);
    },
    list(options) { calls.lists.push(options); return controls.list(options); },
    get(id) { calls.queries.push(id); return controls.get(id); },
  };
  const posts = new Map(), gets = new Map();
  registerCommerce({ on(method, url, handler) { if (method === 'GET') gets.set(url, handler); } }, {
    store, config, principal: req => req.actor,
    activeSender: (id, tx) => id === owner.sub && tx?.transaction && controls.active,
    post: (url, action, permission) => posts.set(url, { action, permission }),
    async payoutFactory(credentials) {
      calls.credentials.push(credentials);
      if (controls.initFailure) throw new Error('SDK unavailable');
      return provider;
    },
  });
  assert.equal(posts.get(approvePath).permission, 'finance');
  const prepare = (path, actor, body) => store.update((state, tx) => {
    const { action, permission } = posts.get(path);
    if (permission) requireAdminPermission(actor, permission);
    return action(state, actor, structuredClone(body), { tx });
  });
  const send = async (body, actor = admin) => {
    const result = await prepare(approvePath, actor, body);
    return typeof result === 'function' ? result() : result;
  };
  const get = async (path, actor) => {
    let result;
    await gets.get(path)({ req: { actor }, res: { writeHead(code) { assert.equal(code, 200); },
      end(body) { result = JSON.parse(body); } } });
    return result;
  };
  return { store, calls, controls, get, send, payoutCredentials,
    hold: (body = request, actor = owner) => prepare(requestPath, actor, body),
    prepareDecision: body => prepare(approvePath, admin, body),
    balance: () => statement(current, owner.sub),
    snapshot: () => structuredClone(current),
  };
}

function response(id, state = 'SUCCEEDED', approvalState = 'COMPLETED') {
  const referenceId = id.replaceAll('-', '');
  return { id: 'provider-id', referenceId, approvalState, transactions: [{
    id: 'transaction-id', referenceId, amount: request.amountVnd, toBin: bank.bankBin,
    toAccountNumber: bank.accountNumber, state, reference: 'Transfer 0001',
  }] };
}

test('Creator payouts require the owner and finance roles, validate the beneficiary and seal private bank details', async () => {
  const f = fixture();
  await assert.rejects(f.hold(request, admin), { status: 403 });
  await assert.rejects(f.hold({ ...request, ownerId: 'other' }), { status: 422 });
  for (const patch of [{ bankBin: '123' }, { accountNumber: 123456 }, { accountName: '  ' }, { extra: true }])
    await assert.rejects(f.hold({ ...request, destination: { ...bank, ...patch } }), { status: 422 });
  await f.store.update(state => { state.flags.payoutReady = false; });
  await assert.rejects(f.hold(), { status: 503 });
  await f.store.update(state => { state.flags.payoutReady = true; });
  const held = await f.hold();
  const { id } = held.payout;
  assert.deepEqual(await f.hold(), held);
  await assert.rejects(f.hold({ ...request, destination: { ...bank, accountNumber: '11111111' } }), { status: 409 });
  assert.equal(f.balance().heldVnd, request.amountVnd);
  assert.doesNotMatch(JSON.stringify([held, f.snapshot(), await f.get('/creator/statement', owner)]),
    /0000123456|TEST ONLY|test-api-key|test-checksum-key/);
  await assert.rejects(f.get('/admin/community/finance', owner), { status: 403 });
  assert.deepEqual((await f.get('/admin/community/finance', admin)).payouts[0].destination, bank);
  await assert.rejects(f.send(decision(id), null), { status: 401 });
  await assert.rejects(f.send(decision(id), owner), { status: 403 });
  await assert.rejects(f.send(decision(id), { ...admin, sub: owner.sub }), { status: 403 });
  for (const action of ['paid', 'unknown']) await assert.rejects(f.send(decision(id, action)), { status: 422 });
  f.controls.active = false;
  await assert.rejects(f.send(decision(id)), { status: 403 });
  const reject = decision(id, 'failed');
  assert.equal((await f.send(reject)).payout.status, 'failed');
  assert.equal((await f.send(reject)).payout.status, 'failed');
  assert.equal(f.balance().availableVnd, request.amountVnd);
  assert.equal(f.balance().heldVnd, 0);
  assert.equal(f.calls.creates.length, 0);
});

test('A provider initialization failure keeps the payout held and permits a fresh approval attempt', async () => {
  const f = fixture();
  const { payout: { id } } = await f.hold();
  const approval = decision(id);
  const before = f.snapshot();
  f.controls.initFailure = true;
  await assert.rejects(f.send(approval), { status: 503 });
  assert.deepEqual(f.snapshot(), before);
  assert.equal(f.snapshot().payouts[0].status, 'held');
  assert.equal(f.calls.creates.length, 0);
  f.controls.initFailure = false;
  f.controls.create = () => response(id);
  assert.equal((await f.send(approval)).payout.status, 'paid');
  assert.equal(f.calls.creates.length, 1);
});

test('Creator payouts commit unknown before sending, roll back failed approval commits and submit only once', async () => {
  const f = fixture();
  const { payout: { id } } = await f.hold();
  const approve = decision(id);
  const before = f.snapshot();
  f.controls.abortCommit = true;
  await assert.rejects(f.send(approve), /Commit failed/);
  assert.deepEqual(f.snapshot(), before);
  f.controls.create = () => response(id);
  const dispatch = await f.prepareDecision(approve);
  assert.equal(f.calls.creates.length, 0);
  assert.equal(f.snapshot().payouts[0].status, 'unknown');
  assert.equal((await f.send(approve)).payout.status, 'unknown');
  await assert.rejects(f.send(decision(id)), { status: 409 });
  await assert.rejects(f.send(decision(id, 'failed')), { status: 409 });
  assert.equal((await dispatch()).payout.status, 'paid');
  assert.equal((await f.send(approve)).payout.status, 'paid');
  assert.deepEqual(f.calls.credentials, [f.payoutCredentials, f.payoutCredentials]);
  assert.equal(f.calls.creates.length, 1);
  const [{ key, payload, committedStatus, approvalId }] = f.calls.creates;
  assert.deepEqual([key, committedStatus, approvalId], [id, 'unknown', approve.eventId]);
  assert.deepEqual([payload.referenceId, payload.amount, payload.toBin, payload.toAccountNumber],
    [id.replaceAll('-', ''), request.amountVnd, bank.bankBin, bank.accountNumber]);
  assert.equal(f.balance().withdrawnVnd, request.amountVnd);
  assert.equal(f.balance().heldVnd, 0);
  assert.equal(f.balance().balanced, true);
  assert.equal((await f.get('/admin/community/finance', admin)).payouts[0].destination, undefined);
});

test('If the paid result cannot commit, retrying approval never sends a second payout', async () => {
  const f = fixture();
  const { payout: { id } } = await f.hold();
  const approve = decision(id);
  const dispatch = await f.prepareDecision(approve);
  const before = f.snapshot();
  f.controls.create = () => response(id);
  f.controls.abortCommit = true;
  await assert.rejects(dispatch(), /Commit failed/);
  assert.deepEqual(f.snapshot(), before);
  assert.equal((await f.send(approve)).payout.status, 'unknown');
  assert.equal(f.balance().heldVnd, request.amountVnd);
  f.controls.list = () => ({ data: [{ id: 'provider-id' }], pagination: { hasMore: false } });
  f.controls.get = () => response(id);
  assert.equal((await f.send(decision(id, 'check'))).payout.status, 'paid');
  assert.equal(f.calls.creates.length, 1);
  assert.equal(f.balance().withdrawnVnd, request.amountVnd);
  assert.equal(f.balance().balanced, true);
});

test('A timed-out payout is looked up by its original reference and settled once after a refund and account lock', async () => {
  const f = fixture();
  const { payout: { id } } = await f.hold();
  const approve = decision(id), check = () => decision(id, 'check');
  f.controls.create = () => { throw new Error('Timeout'); };
  assert.equal((await f.send(approve)).payout.status, 'unknown');
  assert.equal((await f.send(approve)).payout.status, 'unknown');
  await f.store.update(state => {
    state.flags.payouts = state.flags.accepting = false;
    refund(state, admin, { orderId: 'sale', amountVnd: 20000, eventId: 'refund', reason: 'Returned' });
  });
  f.controls.active = false;
  assert.equal(f.balance().deficitVnd, request.amountVnd);
  f.controls.list = () => ({ data: [{ id: 'provider-id' }], pagination: { hasMore: true } });
  assert.equal((await f.send(check())).payout.status, 'unknown');
  assert.deepEqual(f.calls.queries, []);
  assert.deepEqual(f.calls.lists[0], { referenceId: id.replaceAll('-', ''), limit: 2 });
  f.controls.list = () => ({ data: [{ id: ' ' }], pagination: { hasMore: false } });
  assert.equal((await f.send(check())).payout.status, 'unknown');
  assert.deepEqual(f.calls.queries, []);
  f.controls.list = () => ({ data: [{ id: 'provider-id' }], pagination: { hasMore: false } });
  f.controls.get = () => ({ ...response(id), id: 'different-id' });
  assert.equal((await f.send(check())).payout.status, 'unknown');
  assert.equal(f.balance().heldVnd, request.amountVnd);
  f.controls.get = () => response(id);
  const actions = await Promise.all([f.prepareDecision(check()), f.prepareDecision(check())]);
  const results = await Promise.all(actions.map(action => action()));
  assert.deepEqual(results.map(row => row.payout.status), ['paid', 'paid']);
  assert.equal(f.calls.creates.length, 1);
  assert.equal(f.balance().entries.filter(row => row.type === 'paid').length, 1);
  assert.equal(f.balance().withdrawnVnd, request.amountVnd);
  assert.equal(f.balance().deficitVnd, request.amountVnd);
  assert.equal(f.balance().balanced, true);
});

test('Mismatched payout evidence keeps the hold until a verified failure releases it exactly once', async () => {
  const f = fixture();
  const { payout: { id } } = await f.hold();
  f.controls.create = () => response(id, 'PROCESSING', 'PROCESSING');
  assert.equal((await f.send(decision(id))).payout.status, 'unknown');
  const check = () => f.send(decision(id, 'check'));
  const valid = response(id);
  const [tx] = valid.transactions;
  const mismatches = [
    { ...valid, id: 'wrong-provider-id' }, { ...valid, referenceId: 'wrong-reference' },
    { ...valid, transactions: [tx, tx] }, { ...valid, approvalState: 'PROCESSING' },
    ...[{ id: 'wrong-transaction' }, { referenceId: 'wrong-reference' }, { amount: tx.amount + 1 },
      { toBin: '111111' }, { toAccountNumber: '99999999' }].map(patch => ({ ...valid, transactions: [{ ...tx, ...patch }] })),
  ];
  for (const value of mismatches) {
    f.controls.get = () => value;
    assert.equal((await check()).payout.status, 'unknown');
    assert.equal(f.balance().heldVnd, request.amountVnd);
    assert.equal(f.balance().withdrawnVnd, 0);
  }
  f.controls.get = () => response(id, 'FAILED', 'FAILED');
  assert.equal((await check()).payout.status, 'failed');
  await assert.rejects(check(), { status: 409 });
  assert.equal(f.calls.creates.length, 1);
  assert.equal(f.calls.lists.length, 0);
  assert.equal(f.calls.queries.length, mismatches.length + 1);
  assert(f.calls.queries.every(value => value === 'provider-id'));
  assert.equal(f.balance().availableVnd, request.amountVnd);
  assert.equal(f.balance().heldVnd, 0);
  assert.equal(f.balance().balanced, true);
});

test('A payout ID or transaction ID already recorded for another request cannot be credited twice', async () => {
  const f = fixture();
  const amountVnd = request.amountVnd / 2;
  const first = (await f.hold({ ...request, amountVnd })).payout;
  const second = (await f.hold({ ...request, amountVnd, mutationId: 'request-two' })).payout;
  const receipt = (id, providerId = 'provider-id', transactionId = 'transaction-id') => {
    const paid = response(id);
    paid.id = providerId;
    Object.assign(paid.transactions[0], { amount: amountVnd, id: transactionId });
    return paid;
  };
  f.controls.create = () => receipt(first.id);
  assert.equal((await f.send(decision(first.id))).payout.status, 'paid');
  f.controls.create = () => receipt(second.id, 'provider-id', 'transaction-two');
  await assert.rejects(f.send(decision(second.id)), { status: 409 });
  assert.equal(f.balance().withdrawnVnd, amountVnd);
  assert.equal(f.balance().heldVnd, amountVnd);
  f.controls.list = () => ({ data: [{ id: 'provider-two' }], pagination: { hasMore: false } });
  f.controls.get = () => receipt(second.id, 'provider-two', 'transaction-id');
  await assert.rejects(f.send(decision(second.id, 'check')), { status: 409 });
  f.controls.get = () => receipt(second.id, 'provider-two', 'transaction-two');
  assert.equal((await f.send(decision(second.id, 'check'))).payout.status, 'paid');
  assert.equal(f.balance().withdrawnVnd, request.amountVnd);
  assert.equal(f.balance().heldVnd, 0);
  assert.equal(f.balance().balanced, true);
});
