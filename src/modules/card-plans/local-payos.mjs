import { createPayOsProvider, parsePayOsInquiry } from '../payments/providers.mjs';

const loopback = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function createLocalPayOs(env, now = Date.now) {
  if (env.CARD_PLAN_LOCAL_PAYOS !== 'true') return null;
  const base = URL.canParse(env.PUBLIC_BASE_URL) && new URL(env.PUBLIC_BASE_URL);
  if (env.NODE_ENV === 'production' || Object.keys(env).some(key => key.startsWith('RAILWAY_'))
    || env.PAYMENT_ENV !== 'sandbox' || env.PAYMENT_LIVE_ENABLED !== 'false' || env.PAYMENT_ENABLED !== 'true'
    || env.DESIGNS_STORAGE !== 'mysql' || !loopback.has(env.MYSQL_HOST) || !loopback.has(env.HOST)
    || !base || !loopback.has(base.hostname) || env.TEST_ACCOUNT_ENABLED !== 'true') {
    throw new Error('CARD_PLAN_LOCAL_PAYOS requires loopback, MySQL and local sandbox test mode.');
  }

  // The local HTTP fixture exercises the SDK's response signatures and Retry-After handling.
  if (env.CARD_PLAN_LOCAL_PAYOS_HTTP_FIXTURE === 'true') {
    const provider = createPayOsProvider({
      PAYOS_CLIENT_ID: 'local-fixture', PAYOS_API_KEY: 'local-fixture', PAYOS_CHECKSUM_KEY: 'local-fixture',
    }, { fetch: (url, options) => {
      const target = new URL('http://127.0.0.1:44191');
      target.pathname = new URL(url).pathname;
      return fetch(target, { ...options, redirect: 'error' });
    } });
    return {
      async create(input, options) {
        const { providerPaymentId } = await provider.create(input, options);
        return { checkoutUrl: null, providerPaymentId };
      },
      queryStatus: order => provider.queryStatus(order),
    };
  }

  // Persist the simulated transfer deadline in the server-generated link ID so a restart preserves it.
  return {
    async create({ code, amount }) {
      return { checkoutUrl: null, providerPaymentId: `local-${code}-${amount}-${now() + 12000}` };
    },
    async queryStatus(order) {
      const { code, amount, providerPaymentId } = order;
      const match = /^local-(\d+)-(\d+)-(\d{13})$/.exec(providerPaymentId);
      if (!match || match[1] !== String(code) || Number(match[2]) !== amount) return { state: 'terminal_review' };
      const paid = now() >= Number(match[3]);
      return parsePayOsInquiry({ orderCode: code, id: providerPaymentId, amount, amountPaid: paid ? amount : 0,
        status: paid ? 'PAID' : 'PENDING', transactions: paid ? [{ amount, reference: 'local-test-' + code }] : [] }, order);
    },
    async cancel(order) {
      const current = await this.queryStatus(order);
      if (current.state !== 'pending') return current;
      return parsePayOsInquiry({ orderCode: order.code, id: order.providerPaymentId, amount: order.amount, amountPaid: 0,
        status: 'CANCELLED', transactions: [] }, { ...order, reviewUncertain: true });
    },
  };
}
