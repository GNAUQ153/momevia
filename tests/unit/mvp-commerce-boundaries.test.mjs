import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { CatalogService } from '../../src/modules/catalog/catalog.service.mjs';
import { CheckoutService } from '../../src/modules/checkout/checkout.service.mjs';
import { PaymentService } from '../../src/modules/payments/payment.service.mjs';

const creator = { role: 'creator', sub: randomUUID(), name: 'QA' };
const buyer = { role: 'sender', sub: randomUUID() };
const admin = { role: 'admin', sub: randomUUID() };
const prices = [0, 500, 999, 1000, 500000, 500001];

function fixture(t, price) {
  const listings = new Map(), orders = [], attempts = [];
  const catalog = new CatalogService({
    get: id => listings.get(id),
    insert: row => { listings.set(row.id, row); return row; },
    update: (id, patch) => Object.assign(listings.get(id), patch),
    mutate: (id, change) => {
      const row = listings.get(id);
      return row && Object.assign(row, change(row));
    },
  });
  const listing = { id: 'fixture', theme: 'sage', title: 'QA', subtitle: 'QA', price, status: 'published', creatorId: creator.sub };
  listings.set(listing.id, listing);
  const catalogClient = { getTemplate: id => catalog.publicOne(id) };
  const checkout = new CheckoutService({ catalog: catalogClient, env: { NODE_ENV: 'test' },
    config: { demoEnabled: true, demoTemplateCheckout: true },
    repository: { all: () => orders, insert: row => { orders.push(row); return row; } } });
  const payments = new PaymentService({ catalog: catalogClient, checkout, repository: {
    createPending: input => {
      attempts.push(input);
      return { status: 'pending', amount: input.amount, provider: 'momo', checkoutUrl: 'https://fixture.invalid/checkout' };
    },
  }, providers: {}, env: { NODE_ENV: 'test', PAYMENT_ENV: 'sandbox', PAYMENT_ENABLED: 'true',
    CHECKOUT_STORAGE: 'mysql', IDENTITY_STORAGE: 'mysql', CATALOG_STORAGE: 'mysql', PUBLIC_BASE_URL: 'https://fixture.invalid',
    MOMO_PARTNER_CODE: 'fixture', MOMO_ACCESS_KEY: 'fixture', MOMO_SECRET_KEY: 'fixture' } });
  t.after(() => payments.close());
  return { listings, listing, catalog, orders, attempts, checkout, payments };
}

for (const price of prices) {
  test(`creator submission, demo and provider checkout agree at ${price} VND`, async t => {
    const f = fixture(t, price);
    const premium = price === 1000 || price === 500000;
    const draft = () => f.catalog.createDraft(creator, { title: 'QA', subtitle: 'QA', price });
    const beginPayment = () => f.payments.create(buyer, f.listing.id, 'momo');
    const buyDemo = () => f.checkout.purchase(buyer, f.listing.id);
    const clientError = error => error.status >= 400 && error.status < 500;
    if (premium || price === 0) {
      const created = await draft();
      await f.catalog.approve(admin, created.id);
      assert.equal((await f.catalog.publicOne(created.id)).price, price);
    } else {
      await assert.rejects(draft, clientError);
      assert.equal(f.listings.size, 1);
    }
    if (premium) {
      assert.equal((await beginPayment()).amount, price);
      assert.equal(f.attempts.length, 1);
      assert.equal((await buyDemo()).grossAmount, price);
      assert.equal(f.orders.length, 1);
    } else {
      await assert.rejects(beginPayment, clientError);
      if (price === 0) assert.equal((await buyDemo()).free, true);
      else await assert.rejects(buyDemo, clientError);
      assert.equal(f.attempts.length, 0);
      assert.equal(f.orders.length, 0);
    }
  });
}

test('existing low-price paid right stays with its buyer and produces no replacement order', async t => {
  const f = fixture(t, 500);
  const old = { id: randomUUID(), userId: buyer.sub, templateId: f.listing.id, status: 'paid', grossAmount: 500 };
  f.orders.push(old);
  assert.equal((await f.catalog.publicOne(f.listing.id)).price, 500);
  assert.equal((await f.checkout.accessFor(buyer, f.listing.id)).licensed, true);
  assert.equal((await f.checkout.entitlementDetails(buyer, f.listing.id)).licensed, true);
  assert.equal((await f.checkout.accessFor({ sub: randomUUID() }, f.listing.id)).licensed, false);
  assert.deepEqual(await f.checkout.orders(buyer), [old]);
  assert.equal(f.orders.length, 1);
  assert.equal(f.attempts.length, 0);
});

test('only the owning creator can correct a legacy price and an old receipt keeps its original amount', async t => {
  const f = fixture(t, 500);
  const id = f.listing.id;
  const old = { id: randomUUID(), userId: buyer.sub, templateId: id, status: 'paid', grossAmount: 500 };
  f.orders.push(old);
  const correct = (actor, price) => f.catalog.correctLegacyPrice(actor, id, { price });
  const pending = { ...f.listing, id: randomUUID(), status: 'pending' };
  f.listings.set(pending.id, pending);
  await assert.rejects(f.catalog.approve(admin, pending.id), { status: 400 });
  assert.equal(f.listings.get(pending.id).status, 'pending');
  await assert.rejects(correct(buyer, 1000), { status: 403 });
  await assert.rejects(correct({ ...creator, sub: randomUUID() }, 1000), { status: 404 });
  for (const price of [null, '', true, 999, 1000.1, 500001]) await assert.rejects(correct(creator, price), { status: 400 });
  assert.equal((await f.catalog.publicOne(id)).price, 500);
  await correct(creator, '1000');
  await correct(creator, 1000);
  await assert.rejects(correct(creator, 500000), { status: 409 });
  assert.equal((await f.catalog.publicOne(id)).price, 1000);
  assert.equal((await f.checkout.accessFor(buyer, id)).licensed, true);
  assert.equal((await f.checkout.orders(buyer))[0].grossAmount, 500);
  const newOrder = await f.checkout.purchase({ sub: randomUUID() }, id);
  assert.equal(newOrder.grossAmount, 1000);
});

test('first checkout coalesces duplicate requests, and a lost acknowledgement reuses the saved provider link', async t => {
  const { payments, listing } = fixture(t, 1000);
  let linkCalls = 0, writes = 0, release;
  let row = { id: randomUUID(), orderId: randomUUID(), code: '1000000000', amount: 1000,
    isTest: true, provider: 'momo', status: 'pending', checkoutUrl: null };
  const creating = new Promise(resolve => {
    payments.providers.momo = { async create() {
      linkCalls++;
      resolve();
      await new Promise(done => { release = done; });
      return { checkoutUrl: 'https://fixture.invalid/synthetic' };
    } };
  });
  payments.repository = {
    async createPending() { return { ...row }; },
    async forUser(orderId, userId) { return row.orderId === orderId && userId === buyer.sub ? { ...row } : null; },
    async setLink(id, value) {
      assert.equal(id, row.id);
      writes++;
      row = { ...row, ...value };
      throw new Error('synthetic lost acknowledgement');
    },
  };
  const create = () => payments.create(buyer, listing.id, 'momo');
  const first = create(), duplicate = create();
  await creating;
  release();
  const attempts = await Promise.all([first, duplicate]);
  for (const result of attempts) {
    assert.equal(result.orderId, row.orderId);
    assert.ok(result.checkoutUrl === row.checkoutUrl);
    assert.equal(result.status, 'pending');
    assert.equal(result.linkState, undefined);
  }
  const resumed = await create();
  assert.equal(resumed.orderId, row.orderId);
  assert.ok(resumed.checkoutUrl === row.checkoutUrl);
  assert.equal(linkCalls, 1);
  assert.equal(writes, 1);
});
