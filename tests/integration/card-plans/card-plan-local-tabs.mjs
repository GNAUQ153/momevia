import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { loadEnvironment } from '../../../src/shared/runtime/config.mjs';
import { MySqlClient } from '../../../src/infrastructure/mysql/client.mjs';

loadEnvironment();
const base = 'http://127.0.0.1:4100';
assert.equal(process.env.MYSQL_HOST, '127.0.0.1');
assert.equal(process.env.MYSQL_DATABASE, 'momevia_dev');
const config = await (await fetch(base + '/api/designs/card-plan/config')).json();
assert.equal(config.active, true);
assert.equal(config.simulated, true);
assert.equal(config.payment, 'payos');
assert.equal(config.purchasePaused, false);

const browser = await chromium.launch({ channel: process.env.CARD_PLAN_QA_BROWSER || 'msedge' });
const db = new MySqlClient();
try {
  const ctx = await browser.newContext({ baseURL: base, locale: 'vi-VN' });
  async function post(path, data) {
    const res = await ctx.request.post(path, { headers: { origin: base }, data });
    const result = await res.json();
    assert.ok(res.ok(), path + ' ' + res.status() + ' ' + (result.messageKey || result.code || ''));
    return result;
  }
  await post('/api/auth/login', { email: process.env.TEST_ACCOUNT_EMAIL, password: process.env.TEST_ACCOUNT_PASSWORD });
  let { user } = await (await ctx.request.get('/api/auth/me')).json();
  if (user.role === 'admin') {
    const res = await ctx.request.get('/api/designs/admin/card-plan/settings');
    assert.equal(res.status(), 200);
    const admin = await res.json();
    assert.ok(admin.settings.enabled && admin.storage.available && !admin.purchasePaused);
    assert.equal(admin.payment, 'payos');
    console.log('Admin confirmed enabled, storage available, purchases open');
    await post('/api/auth/logout', {});
    await post('/api/auth/login', { email: process.env.CARD_PLAN_QA_SENDER_EMAIL, password: process.env.CARD_PLAN_QA_SENDER_PASSWORD });
    ({ user } = await (await ctx.request.get('/api/auth/me')).json());
    assert.equal(user.email, process.env.CARD_PLAN_QA_SENDER_EMAIL);
  }
  assert.equal(user.role, 'sender');

  const { design } = await post('/api/designs/designs', { source: { kind: 'blank' }, editor: 'card', cardMode: 'greeting',
    presetId: 'envelope-basic', mutationId: randomUUID() });
  const tabs = await Promise.all([ctx.newPage(), ctx.newPage()]);
  const responses = [[], []];
  tabs.forEach((page, i) => page.on('response', async res => {
    if (new URL(res.url()).pathname.startsWith('/api/designs/card-plan/orders/')) {
      try { const { order } = await res.json(); responses[i].push({ id: order.id, status: order.status }); } catch {}
    }
  }));
  await tabs[0].goto('/design/' + design.id);
  await tabs[0].evaluate(async id => {
    const { openCardPlanDialog } = await import('/js/features/card-plan/plan-dialog.js');
    const { api } = await import('/js/core/api.js');
    void openCardPlanDialog({ designId: id, request: (path, body, options) =>
      body === undefined ? api.get(path, options) : api.post(path, body, options) });
  }, design.id);
  const submit = tabs[0].locator('.card-plan-dialog__pay');
  await submit.waitFor();
  const quote = await tabs[0].locator('.card-plan-dialog__total-value').innerText();
  assert.equal(Number(quote.replace(/\D/g, '')), config.settings.basePriceVnd);
  const created = tabs[0].waitForResponse(res => res.request().method() === 'POST' && res.url().endsWith('/card-plan/orders'));
  await submit.click();
  const reply = await created;
  assert.equal(reply.status(), 201);
  await tabs[0].waitForURL('**/studio/card-plan/*');
  const orderId = new URL(tabs[0].url()).pathname.split('/').at(-1);
  async function ledger() {
    const [rows] = await db.execute(`SELECT o.id,o.code,o.status,o.amount_vnd,o.provider,o.is_test,o.provider_reference,
      o.paid_at,p.paid_vnd,p.recipient_capacity,p.recipients_used FROM card_plan_orders o
      JOIN card_plans p ON p.id=o.plan_id WHERE o.design_id=? AND o.owner_id=?`, [design.id, user.id]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, orderId);
    return rows[0];
  }
  const initial = await ledger();
  const order = { id: orderId, code: String(initial.code) };
  assert.equal(initial.status, 'pending');
  assert.equal(initial.recipient_capacity, 0);
  assert.equal(initial.paid_vnd, 0);
  const path = '/studio/card-plan/' + order.id;
  await Promise.all([tabs[0].waitForURL(base + path), tabs[1].goto(path)]);
  for (const state of ['pending', 'paid']) await Promise.all(tabs.map(page =>
    page.locator('[data-plan-result] .is-' + state).filter({ hasText: order.code }).waitFor({ timeout: 45000 })));
  const paid = await ledger();
  assert.equal(paid.provider, 'payos');
  assert.equal(paid.is_test, 1);
  assert.equal(paid.status, 'paid');
  assert.equal(paid.amount_vnd, config.settings.basePriceVnd);
  assert.equal(paid.paid_vnd, paid.amount_vnd);
  assert.equal(paid.recipient_capacity, config.settings.baseRecipients);
  assert.equal(paid.recipients_used, 0);
  assert.ok(paid.provider_reference && paid.paid_at);
  const history = async () => (await db.execute('SELECT source,outcome FROM card_plan_inquiries WHERE order_id=? ORDER BY id', [order.id]))[0];
  const inquiries = await history();
  assert.equal(inquiries.filter(i => i.outcome === 'paid').length, 1);
  assert.ok(inquiries.some(i => i.outcome === 'pending'));
  await Promise.all(tabs.map(page => page.reload()));
  await Promise.all(tabs.map(page => page.locator('[data-plan-result] .is-paid').filter({ hasText: order.code }).waitFor()));
  assert.deepEqual(await ledger(), paid);
  assert.deepEqual(await history(), inquiries);
  for (const reads of responses) {
    assert.ok(reads.some(r => r.status === 'pending') && reads.filter(r => r.status === 'paid').length >= 2);
    assert.ok(reads.every(r => r.id === order.id));
  }
  console.log(JSON.stringify({ orderId: order.id, initial, paid, inquiries, statusReads: responses.map(reads => reads.length) }));
} finally {
  await browser.close();
  await db.close();
}
