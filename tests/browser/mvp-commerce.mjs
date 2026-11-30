import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import { chromium } from 'playwright';
import { Router, localizedError, sendJson } from '../../src/shared/http.mjs';
import { staticFile } from '../../src/gateway/static.mjs';
import { registerRoutes as catalogRoutes } from '../../src/modules/catalog/routes.mjs';
import { registerPaymentRoutes } from '../../src/modules/payments/routes.mjs';

// Called with the isolated commerce fixture after its refund transaction commits.
// Identity sessions and unrelated screens are fixtures. The price, buyer status, request and receipt use the application routes.
export async function runCommerceBrowser({ catalog, payment, creator, buyer, other, oldTemplateId, validTemplateId, orderId }) {
  const sessions = new Map();
  const resolveUser = req => {
    const user = sessions.get(req.headers.cookie);
    if (!user) throw localizedError(401, 'errors.unauthorized');
    return user;
  };
  const catalogApi = new Router(), paymentApi = new Router();
  catalogRoutes(catalogApi, { config: {}, service: catalog, resolveUser });
  registerPaymentRoutes(paymentApi, { config: {}, service: payment, resolveUser });
  const mutations = [];
  const oldPricePath = `/api/catalog/creator/templates/${encodeURIComponent(oldTemplateId)}/price`;
  const paymentPath = `/api/checkout/payments/orders/${encodeURIComponent(orderId)}`;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;
    if (!path.startsWith('/api/')) return staticFile(req, res, url, { preferSourceClient: true });
    if (!sessions.has(req.headers.cookie)) return sendJson(res, 401, {});
    if (path === '/api/auth/me') return sendJson(res, 200, { user: resolveUser(req) });
    if (path === '/api/catalog/creator/workspaces') return sendJson(res, 200, { templates: [] });
    if (path === paymentPath + '/design-contexts') return sendJson(res, 200, { contexts: [] });
    if ([oldPricePath, '/api/catalog/creator/templates', '/api/catalog/templates'].includes(path)) {
      if (req.method === 'POST') mutations.push(path === oldPricePath);
      return catalogApi.handle(req, res, { url, pathname: path.slice('/api/catalog'.length) });
    }
    if ([paymentPath, paymentPath + '/refund-request', paymentPath + '/receipt', '/api/checkout/payments/creator/statement'].includes(path)
      && req.method === 'GET') return paymentApi.handle(req, res, { url, pathname: path.slice('/api/checkout'.length) });
    return sendJson(res, 404, {});
  });
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ headless: true,
      channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined) });
    const newSession = async user => {
      const session = randomUUID();
      sessions.set('qa_session=' + session, user);
      const context = await browser.newContext({ locale: 'vi-VN' });
      await context.addCookies([{ name: 'qa_session', value: session, url: base, httpOnly: true }]);
      await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      return page;
    };
    const ownerPage = await newSession(creator);
    await ownerPage.goto(base + '/creator');
    const form = ownerPage.locator(`[data-legacy-price="${oldTemplateId}"]`);
    const field = form.getByRole('spinbutton'), save = form.getByRole('button');
    assert.equal(await field.inputValue(), '500');
    assert.equal(await ownerPage.locator(`[data-legacy-price="${validTemplateId}"]`).count(), 0);
    await field.fill('999');
    await save.click();
    await form.getByRole('alert').waitFor();
    assert.equal(mutations.length, 0);
    await field.fill('1000');
    const saved = ownerPage.waitForResponse(response => response.url().endsWith(oldPricePath) && response.request().method() === 'POST');
    await save.click();
    assert.equal((await saved).status(), 200);
    await form.waitFor({ state: 'detached' });
    assert.deepEqual(mutations, [true]);
    assert.equal((await catalog.publicOne(oldTemplateId)).price, 1000);

    const buyerPage = await newSession(buyer);
    await buyerPage.goto(base + '/payment-result/' + orderId);
    await buyerPage.getByRole('heading', { name: 'Đã mô phỏng hoàn tiền' }).waitFor();
    await buyerPage.locator('#payment-receipt').waitFor();
    await buyerPage.getByRole('button', { name: 'In / Lưu PDF' }).waitFor();
    assert.match(await buyerPage.locator('.refund-review__summary').innerText(), /nhà cung cấp/i);
    assert.equal(await buyerPage.locator('[data-action="reconcile-payment"],#refund-request-form').count(), 0);
    const outsider = await newSession(other);
    await outsider.goto(base + '/creator');
    await outsider.locator('#creator-heading').waitFor();
    assert.equal(await outsider.locator('[data-legacy-price]').count(), 0);
    assert.equal((await outsider.request.get(base + paymentPath + '/receipt')).status(), 404);
    assert.equal((await outsider.request.post(base + oldPricePath, { data: { price: 0 } })).status(), 403);
    assert.equal((await catalog.publicOne(oldTemplateId)).price, 1000);
    console.log('PASS browser: Creator corrects the old price; invalid price, editing another owner and receipt disclosure are denied');
    console.log('PASS browser: buyer sees the original receipt, simulated refund and pending provider review');
  } finally {
    await browser?.close();
    if (server.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  }
}
