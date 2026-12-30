import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { hash } from '../../../../src/modules/designs/document-hash.mjs';
import { useLicense } from '../../../../src/modules/creator/orders.mjs';
import { registerCommerce } from '../../../../src/modules/creator/commerce-routes.mjs';

test('D06 a quota denial releases only its own attempt, preserving concurrent or unknown reservations', async () => {
  const actor = { role: 'sender', sub: 'buyer' };
  const order = { id: 'order', ownerId: 'author', buyerId: actor.sub, versionId: 'v1', workId: 'work',
    status: 'paid', environment: 'payos', license: { mutationId: randomUUID() } };
  const version = { id: 'v1', ownerId: 'author', workId: 'work', artwork: [{ id: randomUUID() }], document: {}, digest: hash({}) };
  const state = { versions: [version], orders: [order], usage: [], audit: [] };
  const store = { update: task => task(state) };
  const denied = { async create() { throw Object.assign(new Error('quota'), { status: 413, code: 'ASSET_QUOTA' }); } };
  const issue = designs => useLicense(store, designs, actor, order.id);
  await Promise.all([1,2].map(() => assert.rejects(issue(denied), /quota/)));
  assert.equal(order.license.reservedAt, undefined);
  assert.deepEqual(state.audit.map(row => row.decision), ['reserved','quota_denied']);
  const missing = issue({ async create() { throw new Error('lost response'); } });
  await Promise.all([assert.rejects(missing, /lost response/), assert.rejects(issue(denied), /quota/)]);
  assert(order.license.reservedAt);
  assert.equal(order.license.inFlight, 1);
  await issue({ async create() { return { design: { id: 'saved' } }; } });
  assert.equal(order.license.inFlight, undefined);
  assert.equal(order.license.designId, 'saved');
});

test('A lost Designs response retains the reservation, blocks refunds and recovers the original mutation', async () => {
  const actor = { role: 'sender', sub: 'buyer' };
  const order = { id: 'order', ownerId: 'author', buyerId: actor.sub, versionId: 'v1', workId: 'work',
    status: 'paid', environment: 'payos', license: { mutationId: randomUUID() } };
  const version = { id: 'v1', ownerId: 'author', workId: 'work', document: {}, digest: hash({}) };
  const state = { versions: [version], orders: [order], usage: [], audit: [] };
  const store = { update: task => task(state) };
  let reverse;
  registerCommerce({ on() {} }, { flags: {}, post: (url, action) => {
    if (url.endsWith('/refunds')) reverse = action;
  } });
  const calls = [];
  const designs = { async create(user, input) {
    calls.push(input.mutationId);
    if (calls.length === 1) throw new Error('lost response');
    return { design: { id: 'saved' } };
  } };
  const issue = () => useLicense(store, designs, actor, order.id);
  await assert.rejects(issue(), /lost response/);
  assert(order.license.reservedAt);
  assert.throws(() => reverse(state, { role: 'admin', sub: 'admin' }, {
    orderId: order.id, eventId: randomUUID(), reason: 'Refund', amountVnd: 100, bankReference: 'bank-ref-123',
  }), { status: 409 });
  assert.deepEqual(await issue(), { designId: 'saved' });
  assert.deepEqual(await issue(), { designId: 'saved' });
  assert.deepEqual(calls, [order.license.mutationId, order.license.mutationId]);
  assert.equal(order.license.reservedAt, undefined);
  assert.equal(state.usage.length, 1);
});
