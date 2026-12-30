import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { hasPayOsCredentials } from '../payments/payment-scope.mjs';
import { PAYOS_WEBHOOK_PATH } from '../payments/payos-webhook.mjs';

const invalid = () => { throw localizedError(422, 'errors.validation'); };
const conflict = () => { throw localizedError(409, 'errors.validation'); };
const unavailable = () => { throw localizedError(503, 'errors.payment.payOsConfig'); };
const fields = ['clientId', 'apiKey', 'checksumKey'];
const valid = value => typeof value === 'string' && /^[!-~]{8,512}$/.test(value);
const merchant = id => createHash('sha256').update(id).digest('hex');

function key(secret, purpose) {
  if (!secret || secret.length < 32) unavailable();
  return hkdfSync('sha256', secret, 'momevia-creator-v1', purpose, 32);
}

// The root key stays on the server. Separate keys bind ciphertext to its intended use.
export function seal(secret, purpose, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(secret, purpose), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

export function open(secret, purpose, value) {
  try {
    const data = Buffer.from(value, 'base64');
    const cipher = createDecipheriv('aes-256-gcm', key(secret, purpose), data.subarray(0, 12));
    cipher.setAuthTag(data.subarray(12, 28));
    return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8'));
  } catch { unavailable(); }
}

function pack(secret, purpose, values) {
  if (!values || typeof values !== 'object' || Object.keys(values).length !== 3 ||
    fields.some(field => !Object.hasOwn(values, field) || !valid(values[field]))) invalid();
  return { merchant: merchant(values.clientId), box: seal(secret, purpose, values) };
}

export function billingConfig({ env, secret, baseUrl }) {
  const shared = hasPayOsCredentials(env) ? {
    clientId: env.PAYOS_CLIENT_ID.trim(), apiKey: env.PAYOS_API_KEY.trim(), checksumKey: env.PAYOS_CHECKSUM_KEY.trim(),
  } : null;
  const sharedId = shared && merchant(shared.clientId);
  const origin = new URL(baseUrl).origin;

  function read(billing, source) {
    if (source === 'shared') return shared;
    const packed = billing?.[source];
    if (!packed?.box) return null;
    const values = open(secret, source, packed.box);
    if (merchant(values.clientId) !== packed.merchant) unavailable();
    return values;
  }
  function configured(billing, source) {
    try { return Boolean(read(billing, source)); } catch { return false; }
  }
  function view(billing = {}) {
    const source = billing.source ?? 'shared';
    const privateReady = configured(billing, 'private');
    const sharedReady = Boolean(shared);
    return {
      source, sharedReady, privateReady,
      annualFeeVnd: billing.annualFeeVnd ?? null, feeBps: billing.feeBps ?? null,
      paymentReady: source === 'shared' ? sharedReady : privateReady,
      payoutReady: configured(billing, 'payout') && billing.payout.merchant !== sharedId &&
        billing.payout.merchant !== billing.private?.merchant,
      webhookUrl: origin + (source === 'private' ? '/api/designs/creator/payments/webhook' : PAYOS_WEBHOOK_PATH),
    };
  }
  function update(state, input) {
    const { source, annualFeeVnd, feeBps } = input ?? {};
    if (!['shared', 'private'].includes(source) ||
        Object.keys(input).some(name => !['source', 'annualFeeVnd', 'feeBps', 'credentials', 'payoutCredentials'].includes(name)) ||
        (annualFeeVnd !== null && (!Number.isSafeInteger(annualFeeVnd) || annualFeeVnd <= 0 || annualFeeVnd > 999999999)) ||
        (feeBps !== null && (!Number.isSafeInteger(feeBps) || feeBps < 0 || feeBps > 500))) invalid();
    const billing = { ...state.creatorSettings?.billing, source, annualFeeVnd, feeBps };
    if (Object.hasOwn(input, 'credentials')) {
      if (source !== 'private') invalid();
      const next = pack(secret, 'private', input.credentials);
      if (next.merchant === sharedId) invalid();
      if (billing.private && next.merchant !== billing.private.merchant &&
          [...state.subscriptions, ...state.orders].some(row => row.payment?.source === 'private' && ['pending', 'review'].includes(row.status) && !row.evidence)) conflict();
      billing.private = next;
    }
    if (Object.hasOwn(input, 'payoutCredentials')) {
      const next = pack(secret, 'payout', input.payoutCredentials);
      if (billing.payout && next.merchant !== billing.payout.merchant && state.payouts.some(row => row.status === 'unknown')) conflict();
      billing.payout = next;
    }
    if (billing.payout && [sharedId, billing.private?.merchant].includes(billing.payout.merchant)) invalid();
    if (source === 'private' && !billing.private) invalid();
    return billing;
  }
  function channel(settings, source, expected) {
    const credentials = read(settings?.billing, source);
    if (!credentials || (source === 'payout' && !view(settings?.billing).payoutReady)) unavailable();
    const fingerprint = merchant(credentials.clientId);
    if (expected && expected !== fingerprint) unavailable();
    return { credentials, merchant: fingerprint, source };
  }
  return { view, update, channel, origin, merchantLimit: env.PAYOS_MERCHANT_REQUESTS_PER_SECOND,
    seal: (purpose, data) => seal(secret, purpose, data),
    open: (purpose, data) => open(secret, purpose, data) };
}
