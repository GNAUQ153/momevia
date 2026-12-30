import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { PayOS } from '@payos/node';
import { Router } from '../../../../src/shared/http.mjs';
import { hash } from '../../../../src/modules/designs/document-hash.mjs';
import { registerCreatorRoutes } from '../../../../src/modules/creator/routes.mjs';
import { createPayOsProvider } from '../../../../src/modules/payments/providers.mjs';
import { createPayOsWebhookApp, PAYOS_WEBHOOK_ROUTE } from '../../../../src/modules/payments/payos-webhook.mjs';

const admin = { role: 'admin', sub: 'a-admin' };
const sender = { role: 'sender', sub: 'a-author' };
const settings = '/admin/community/settings';
const credentials = { clientId: 'fixture-collection', apiKey: 'fixture-private-api', checksumKey: 'fixture-private-checksum' };
const payoutCredentials = { clientId: 'fixture-payouts', apiKey: 'fixture-disburse-api', checksumKey: 'fixture-disburse-checksum' };
const shared = { PAYOS_CLIENT_ID: 'fixture-shared', PAYOS_API_KEY: 'fixture-shared-api', PAYOS_CHECKSUM_KEY: 'fixture-shared-checksum' };
const billing = { annualFeeVnd: 45000, feeBps: 200, source: 'private', credentials, payoutCredentials };
const amountVnd = billing.annualFeeVnd;
const request = { mutationId: 'first', amountVnd };

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'creator-payment-'));
  const before = process.env.MOMEVIA_DATA_DIR;
  process.env.MOMEVIA_DATA_DIR = root;
  t.after(() => {
    if (before === undefined) delete process.env.MOMEVIA_DATA_DIR;
    else process.env.MOMEVIA_DATA_DIR = before;
    fs.rmSync(root, { recursive: true, force: true });
  });
  const file = path.join(root, 'designs', 'creator-community.json');
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify({
    profiles: [{ userId: sender.sub, status: 'active' }],
    works: [{ id: 'approved-work', ownerId: sender.sub, publishedVersionId: 'approved-sample' }],
    versions: [{ id: 'approved-sample', workId: 'approved-work', title: 'Sample', ownerId: sender.sub, status: 'approved',
      priceVnd: 20000, document: {}, digest: hash({}) }],
    orders: [{ id: 'old-order' }], ledger: [{ ownerId: sender.sub, availableVnd: 70000 }],
  }));
  const saved = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  const router = new Router(), links = [], channelIds = [];
  const control = { inquiry: { state: 'pending' }, active: true };
  const module = registerCreatorRoutes(router, {
    secret: randomUUID(), baseUrl: 'https://momevia.example', mode: 'json', supported: true, env: shared,
    resolveUser: req => req.actor, currentAccount: req => ({ ...req.actor, id: req.actor.sub }),
    activeSender: () => control.active,
    providerFactory(env) {
      channelIds.push(env.PAYOS_CLIENT_ID);
      return {
        verifyWebhook: createPayOsProvider(env).verifyWebhook,
        async create(input) {
          links.push(input);
          assert.ok([...saved().subscriptions, ...saved().orders].some(item => item.payment.code === input.code));
          if (control.fail) throw new Error('Transport interrupted');
          return { providerPaymentId: links.length === 1 ? 'test-link' : 'link-' + links.length, checkoutUrl: 'https://pay.payos.vn/web/test-link' };
        },
        queryStatus: () => control.inquiry,
      };
    },
  });
  t.after(() => module.close());
  const webhooks = createPayOsWebhookApp({ creatorWebhook: module.sharedWebhook, settle: () => assert.fail('Wrong handler') });
  async function call(actor, url, input) {
    const req = Readable.from(input ? [Buffer.from(JSON.stringify(actor ? { ...input, expectedOwnerId: actor.sub } : input))] : []);
    Object.assign(req, { actor, url, method: input ? 'POST' : 'GET', headers: { 'content-type': 'application/json' } });
    const result = {};
    await (url === PAYOS_WEBHOOK_ROUTE ? webhooks.router : router).handle(req, {
      setHeader() {}, writeHead(status) { result.status = status; }, end(value) { result.body = JSON.parse(value); },
    });
    return result;
  }
  const configure = (values, expectedRevision = 0) => call(admin, settings, { billing: values, expectedRevision });
  async function prepare(values = billing) {
    assert.equal((await configure(values)).status, 200);
    assert.equal((await call(admin, '/admin/community/seller', { userId: sender.sub, expectedRevision: 0,
      decision: 'approve', reason: 'approved sample' })).status, 200);
    return call(sender, '/creator/subscribe', request);
  }
  return { saved, call, links, prepare, configure, channelIds, control };
}

async function signed(code, change = {}, checksumKey = credentials.checksumKey) {
  const data = { orderCode: Number(code), amount: amountVnd, currency: 'VND', reference: 'FT test/42', paymentLinkId: 'test-link',
    description: 'Momevia', accountNumber: '123456789', transactionDateTime: '2026-12-29 12:00:00',
    code: '00', desc: 'success', ...change };
  const sdk = new PayOS({ ...credentials, checksumKey });
  const signature = await sdk.crypto.createSignatureFromObj(data, checksumKey);
  return { success: true, code: '00', data, signature };
}

test('Defaults, independent switches, sealed channel credentials, role checks, optimistic revision and old funds', async t => {
  const { saved, call, configure } = setup(t);
  const before = (await call(admin, settings)).body;
  assert.equal(Object.keys(before.settings.features).length, 6);
  assert.ok(Object.values(before.settings.features).every(Boolean));
  assert.equal(before.settings.billing.annualFeeVnd, null);
  assert.equal((await call(sender, settings, { billing, expectedRevision: 0 })).status, 403);
  for (const change of [{ annualFeeVnd: 0 }, { annualFeeVnd: '123' }, { feeBps: 501 }, { feeBps: -1 }, { feeBps: 1.5 },
    { payoutCredentials: credentials }, { credentials: { ...credentials, clientId: shared.PAYOS_CLIENT_ID } }, { credentials: {} }])
    assert.equal((await configure({ ...billing, ...change })).status, 422);
  const result = await configure(billing);
  assert.equal(result.status, 200);
  assert.ok(result.body.settings.billing.paymentReady && result.body.settings.billing.payoutReady);
  assert.equal((await configure(billing)).status, 409);
  assert.equal((await call(sender, '/creator/statement')).body.availableVnd, 0);
  assert.equal(saved().archivedPilotCommerce.orders[0].id, 'old-order');
  const entire = JSON.stringify([result, saved(), await call(admin, settings), await call(sender, '/creator/features')]);
  for (const value of [...Object.values(credentials), ...Object.values(payoutCredentials)]) assert.ok(!entire.includes(value));
  const values = { source: 'private', annualFeeVnd: null, feeBps: 0 };
  const changed = (await configure(values, 1)).body.settings.billing;
  assert.equal(changed.feeBps, 0);
  assert.equal(changed.annualFeeVnd, null);
  assert.equal(changed.privateReady, true);
});

test('Private payOS collection uses signed evidence exactly once, even when new subscriptions are paused', async t => {
  const f = setup(t);
  const created = await f.prepare();
  assert.equal(created.status, 200);
  assert.equal(created.body.order.checkoutUrl, 'https://pay.payos.vn/web/test-link');
  const id = created.body.order.id;
  const route = '/creator/payments/' + id + '/check';
  assert.equal((await f.call({ ...sender, sub: 'other' }, route, {})).status, 403);
  assert.equal((await f.call(sender, route, { status: 'paid' })).status, 422);
  assert.equal((await f.call(admin, route, {})).body.order.checkoutUrl, undefined);
  assert.equal((await f.call(sender, '/creator/subscribe', request)).body.order.id, id);
  assert.equal(f.links.length, 1);
  assert.equal(f.links[0].returnUrl, 'https://momevia.example/studio/creator?payment=' + id);
  assert.equal((await f.configure({ ...billing, credentials: { ...credentials, clientId: 'another-merchant' } }, 1)).status, 409);
  assert.equal((await f.call(admin, settings, { expectedRevision: 1, feature: 'subscription', enabled: false })).status, 200);
  assert.equal((await f.call(sender, '/creator/subscribe', { ...request, mutationId: 'next' })).status, 403);
  const endpoint = '/creator/payments/webhook';
  const body = await signed(f.links[0].code);
  assert.equal((await f.call(null, endpoint, { ...body, signature: 'forged' })).status, 400);
  for (const change of [{ amount: 1 }, { paymentLinkId: 'wrong-link' }])
    assert.equal((await f.call(null, endpoint, await signed(f.links[0].code, change))).status, 409);
  for (const path of ['/admin/community/annual-event','/admin/community/sale-event'])
    assert.equal((await f.call(admin, path, {})).status, 404);
  assert.equal(f.saved().memberships.length, 0);
  for (const result of await Promise.all([f.call(null, endpoint, body), f.call(null, endpoint, body)]))
    assert.equal(result.body.processed, true);
  assert.equal(f.saved().memberships.length, 1);
  assert.equal((await f.call(sender, '/creator/membership')).body.canSell, true);
});

test('Shared collection stays on the existing webhook and holds funds on account suspension', async t => {
  const f = setup(t);
  const { body: { order } } = await f.prepare({ source: 'shared', annualFeeVnd: amountVnd, feeBps: 0 });
  assert.equal(f.channelIds[0], shared.PAYOS_CLIENT_ID);
  f.control.active = false;
  const body = await signed(f.links[0].code, {}, shared.PAYOS_CHECKSUM_KEY);
  assert.equal((await f.call(null, PAYOS_WEBHOOK_ROUTE, body)).status, 200);
  assert.equal(f.saved().subscriptions[0].status, 'review');
  assert.equal(f.saved().memberships.length, 0);
  const action = { id: order.id, decision: 'refund_uncredited', eventId: randomUUID(), reason: 'bank check' };
  assert.equal((await f.call(admin, '/admin/community/reconcile', action)).status, 422);
  assert.equal((await f.call(admin, '/admin/community/reconcile', { ...action, bankReference: 'bank-credit-1' })).status, 200);
  assert.equal(f.saved().subscriptions[0].status, 'refunded');
});

test('Transport uncertainty never reissues the link or authorizes a manual unpaid decision', async t => {
  const f = setup(t);
  f.control.fail = true;
  assert.equal((await f.prepare()).status, 503);
  const { id } = f.saved().subscriptions[0];
  assert.equal((await f.call(sender, '/creator/subscribe', request)).body.order.id, id);
  assert.equal(f.links.length, 1);
  f.control.inquiry = { state: 'terminal_review' };
  const check = '/creator/payments/' + id + '/check';
  assert.equal((await f.call(sender, check, {})).body.order.status, 'review');
  const action = { id, decision: 'confirmed_unpaid', eventId: randomUUID(), reason: 'no proof' };
  assert.equal((await f.call(admin, '/admin/community/reconcile', action)).status, 409);
  f.control.inquiry = { state: 'closed_unpaid' };
  assert.equal((await f.call(sender, check, {})).body.order.status, 'review');
  f.control.inquiry = { state: 'paid', provider: 'payos', code: f.links[0].code, amount: amountVnd,
    reference: 'bank-transfer', currency: 'VND', providerPaymentId: 'unknown-link' };
  assert.equal((await f.call(sender, check, {})).body.order.status, 'review');
  assert.equal(f.saved().memberships.length, 0);
});

test('A verified closed unpaid order releases a suspended subscription without losing conflicting evidence', async t => {
  const f = setup(t);
  const { body: { order } } = await f.prepare();
  const suspend = { userId: sender.sub, expectedRevision: 1, decision: 'suspend', reason: 'pause seller' };
  assert.equal((await f.call(admin, '/admin/community/seller', suspend)).status, 200);
  assert.equal(f.saved().subscriptions[0].status, 'review');
  f.control.inquiry = { state: 'closed_unpaid' };
  const path = '/creator/payments/' + order.id + '/check';
  assert.equal((await f.call(admin, path, {})).body.order.status, 'failed');
  assert.equal(f.saved().subscriptions[0].payment.inquiry, 'closed_unpaid');
  assert.equal(f.saved().memberships.length, 0);
});

test('A paid template is licensed only after payOS verification, including during a pause and repeat notifications', async t => {
  const f = setup(t);
  const buyer = { sub: 'buyer', role: 'sender' };
  const hook = '/creator/payments/webhook';
  await f.prepare({ ...billing, feeBps: 500 });
  assert.equal((await f.call(null, hook, await signed(f.links[0].code))).body.processed, true);
  const workId = 'approved-work', versionId = 'approved-sample';
  assert.equal((await f.call(admin, '/admin/community/costs', {
    workId, costVnd: 8000, sourceId: 'receipt-1', expectedRevision: 0, reason: 'design',
  })).status, 200);
  const offered = await f.call(buyer, '/community/quotes', { workId, versionId });
  assert.equal(offered.status, 200);
  const orderRequest = { quoteId: offered.body.quote.id, mutationId: randomUUID() };
  const created = await f.call(buyer, '/community/orders', orderRequest);
  assert.equal(created.status, 200);
  const id = created.body.order.id;
  assert.equal((await f.call(buyer, '/community/orders', orderRequest)).body.order.id, id);
  assert.equal(f.links.length, 2);
  assert.equal(f.links[1].amount, 20000);
  assert.equal(f.links[1].returnUrl, 'https://momevia.example/studio/creator/statement?payment=' + id);
  assert.equal(f.saved().orders[0].license, undefined);
  assert.equal((await f.call(admin, settings, { feature: 'sales', enabled: false, expectedRevision: 1 })).status, 200);
  const data = { amount: 20000, paymentLinkId: 'link-2' };
  assert.equal((await f.call(null, hook, await signed(f.links[1].code, data))).status, 409);
  const evidence = await signed(f.links[1].code, { ...data, reference: 'FT 2026 001' });
  assert.equal((await f.call(null, hook, evidence)).body.processed, true);
  assert.equal((await f.call(null, hook, evidence)).body.processed, true);
  const saved = f.saved();
  assert.ok(saved.orders[0].license.mutationId);
  assert.equal(saved.ledger.length, 1);
  assert.equal(saved.ledger[0].feeVnd, 600);
  assert.equal(saved.ledger[0].creditedVnd, 19400);
  assert.equal((await f.call(buyer, '/creator/statement')).body.purchases[0].status, 'paid');
});

test('A return from payOS keeps just the Creator order ID across sign-in', async () => {
  const { authDestination } = await import('../../../../web/js/core/auth-return.js');
  const previous = globalThis.location;
  globalThis.location = { origin: 'https://momevia.example' };
  try {
    for (const path of ['/studio/creator', '/studio/creator/statement']) {
      const order = path + '?payment=' + randomUUID();
      assert.equal(authDestination(order + '&status=PAID&code=00'), order);
      assert.equal(authDestination(order + '&payment=' + randomUUID()), null);
      assert.equal(authDestination(path + '?payment=bad'), null);
    }
  } finally {
    if (previous === undefined) delete globalThis.location;
    else globalThis.location = previous;
  }
});
