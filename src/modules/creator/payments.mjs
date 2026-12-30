import { randomInt } from 'node:crypto';
import { localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { createPayOsProvider } from '../payments/providers.mjs';
import { PayOsBudget } from '../payments/payos-budget.mjs';
import { paymentReference } from '../payments/settlement-evidence.mjs';
import { orderView, settleOrder } from './orders.mjs';
import { settleSubscription, subscriptionOrderView } from './subscription.mjs';

const providerActor = Object.freeze({ role: 'system', sub: 'payos' });
const conflict = () => { throw localizedError(409, 'errors.payment.payOsMismatch'); };
const unavailable = () => { throw localizedError(503, 'errors.payment.payOsConfig'); };
const all = state => [...state.subscriptions, ...state.orders];
const byId = (state, id) => all(state).find(item => item.id === id && item.environment === 'payos');
const view = row => ({ order: row.userId ? subscriptionOrderView(row) : orderView(row) });
const isCreatorCode = code => /^7\d{12}$/.test(String(code));
const pathFor = row => row.userId ? '/studio/creator' : '/studio/creator/statement';

export function creatorPayments({ config, store, mysqlClient, activeSender, checkMedia, providerFactory = createPayOsProvider }) {
  function provider({ credentials }) {
    const env = { PAYOS_CLIENT_ID: credentials.clientId, PAYOS_API_KEY: credentials.apiKey, PAYOS_CHECKSUM_KEY: credentials.checksumKey };
    const sdk = providerFactory(env);
    const budget = mysqlClient && new PayOsBudget(mysqlClient, { ...env, PAYOS_MERCHANT_REQUESTS_PER_SECOND: config.merchantLimit });
    return { sdk, run: task => budget ? budget.run(task) : task() };
  }

  // Reserve a unique code before any external request. Card plans use 11 or 12 digits.
  function start(state, result) {
    const row = byId(state, result.order.id);
    if (!row) conflict();
    if (row.payment || row.status !== 'pending') return view(row);
    if (!state.flags.paymentReady || !state.creatorSettings?.billing) unavailable();
    const channel = config.channel(state.creatorSettings, state.creatorSettings.billing.source);
    const code = String(randomInt(7000000000000, 8000000000000));
    if (all(state).some(item => item.payment?.code === code)) conflict();
    row.payment = { code, source: channel.source, merchant: channel.merchant };
    const returnUrl = config.origin + pathFor(row) + '?payment=' + row.id;
    const request = { code, amount: row.amountVnd, description: 'MV' + code.slice(-7),
      expiredAt: Math.floor(Date.parse(row.expiresAt) / 1000), returnUrl, cancelUrl: returnUrl };
    return async () => {
      const { sdk, run } = provider(channel);
      let link;
      try { link = await run(() => sdk.create(request)); }
      catch (error) {
        // A timeout can occur after the provider accepted the request. Never reissue it blind.
        const rejected = error?.merchantDeferred || [400, 401, 403, 422].includes(error?.status);
        await store.update(current => {
          const saved = byId(current, row.id);
          if (saved.status !== 'pending' || saved.providerPaymentId) return;
          saved.payment.issue = rejected ? 'rejected' : 'unknown';
          if (rejected) saved.status = 'failed';
        });
        throw localizedError(503, 'errors.payment.payOsInquiry');
      }
      return store.update(current => {
        const saved = byId(current, row.id);
        if (saved?.payment?.code !== code || !paymentReference(link.providerPaymentId) ||
          (saved.providerPaymentId && saved.providerPaymentId !== link.providerPaymentId)) conflict();
        saved.providerPaymentId = link.providerPaymentId;
        if (saved.status === 'pending') saved.checkoutUrl = link.checkoutUrl;
        return view(saved);
      });
    };
  }

  async function settle(state, tx, row, event) {
    if (event.provider !== 'payos' || event.currency !== 'VND' || event.amount !== row.amountVnd ||
        event.code !== row.payment.code || !paymentReference(event.providerPaymentId) || !paymentReference(event.reference) ||
        (row.providerPaymentId && event.providerPaymentId !== row.providerPaymentId)) conflict();
    if (row.evidence) {
      if (row.evidence.eventId !== event.reference || row.evidence.status !== 'paid') conflict();
      return view(row);
    }
    if (all(state).some(other => other.id !== row.id && (other.providerPaymentId === event.providerPaymentId ||
      other.evidence?.eventId === event.reference))) conflict();
    // Unknown link creation or a very early webhook must never grant an unbound payment.
    const bound = row.providerPaymentId === event.providerPaymentId;
    row.providerPaymentId = event.providerPaymentId;
    const input = { orderId: row.id, reference: row.reference, eventId: event.reference,
      currency: event.currency, amountVnd: event.amount, status: 'paid', environment: 'payos' };
    let active = bound && await activeSender(row.userId ?? row.ownerId, tx);
    if (row.userId) return settleSubscription(state, providerActor, input, Date.now(), active);
    active = active && await activeSender(row.buyerId, tx);
    if (active && row.status === 'pending') {
      try { await checkMedia(state, row, tx); }
      catch (error) {
        if (![403, 404, 409, 422, 503].includes(error.status)) throw error;
        active = false;
      }
    }
    return settleOrder(state, providerActor, input, active);
  }

  function check(state, actor, input, context) {
    const result = inspect(state, actor, input, context);
    if (actor.role !== 'admin') return result;
    return async () => {
      const response = typeof result === 'function' ? await result() : result;
      delete response.order.checkoutUrl;
      return response;
    };
  }

  function inspect(state, actor, input, { params }) {
    if (Object.keys(input).length) throw localizedError(422, 'errors.validation');
    const row = byId(state, params.id);
    if (!row) throw localizedError(404, 'errors.notFound');
    if (actor.role === 'admin') requireAdminPermission(actor, 'finance');
    else if (actor.role !== 'sender' || (row.userId ?? row.buyerId) !== actor.sub) throw localizedError(403, 'errors.forbidden');
    if (row.evidence || !['pending', 'review'].includes(row.status)) return view(row);
    const { source, merchant, code } = row.payment ?? {};
    if (!code) unavailable();
    const channel = config.channel(state.creatorSettings, source, merchant);
    return async () => {
      const { sdk, run } = provider(channel);
      const event = await run(() => sdk.queryStatus({ code, amount: row.amountVnd,
        providerPaymentId: row.providerPaymentId, reviewUncertain: true }));
      return store.update(async (current, tx) => {
        const saved = byId(current, row.id);
        if (saved?.payment?.code !== code) conflict();
        if (event.state === 'paid') return settle(current, tx, saved, event);
        // A suspended seller may already have put this order into review.
        // Never erase prior conflicting transaction evidence on a later empty response.
        if (!saved.evidence && ['pending', 'review'].includes(saved.status)) {
          if (event.state === 'terminal_review') {
            saved.status = 'review';
            saved.payment.inquiry = 'terminal_review';
          } else if (event.state === 'closed_unpaid' && saved.payment.inquiry !== 'terminal_review') {
            saved.status = 'failed';
            saved.payment.inquiry = 'closed_unpaid';
          }
        }
        return view(saved);
      });
    };
  }

  async function webhook(body, source) {
    const settings = await store.readSettings();
    const channel = config.channel({ billing: settings?.billing }, source);
    const event = await provider(channel).sdk.verifyWebhook(body);
    if (event.provider !== 'payos') conflict();
    if (!event.success || !isCreatorCode(event.code)) return { settled: false };
    return store.update(async (state, tx) => {
      const row = all(state).find(item => item.payment?.code === event.code);
      if (!row) return { settled: false };
      if (row.payment.source !== source || row.payment.merchant !== channel.merchant) conflict();
      await settle(state, tx, row, event);
      return { settled: row.status === 'paid' };
    });
  }
  function register(router, post) {
    post('/creator/payments/:id/check', check);
    router.on('POST', '/creator/payments/webhook', async ({ req, res }) => {
      const result = await webhook(await parseJson(req, 30000), 'private');
      sendJson(res, 200, { received: true, processed: result.settled });
    });
  }
  // Only select a handler here. The event must still pass SDK verification against the selected channel.
  const sharedWebhook = body => isCreatorCode(body?.data?.orderCode) ? webhook(body, 'shared') : null;
  return { start, register, sharedWebhook };
}
