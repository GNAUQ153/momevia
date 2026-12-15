// payOS là nhà cung cấp thanh toán duy nhất (Gói thiệp). Chỉ tin bằng chứng đã xác minh từ payOS.
import { payOsRetryDelay } from './payos-budget.mjs';
import { localizedError } from '../../shared/http.mjs';
import { paymentReference, providerInteger } from './settlement-evidence.mjs';

// The provider may have received a create request despite the missing response.
export class PaymentLinkOutcomeUnknown extends Error {}

// A payment-link state is provider-owned evidence; never trust a browser redirect.
export function parsePayOsInquiry(result, { code, amount, providerPaymentId, reviewUncertain = false }) {
  if (String(result?.orderCode) !== String(code) || providerInteger(result?.amount) !== amount
    || (providerPaymentId && String(result?.id) !== String(providerPaymentId)))
    throw localizedError(502, 'errors.payment.payOsMismatch');
  const state = String(result.status || '').toUpperCase();
  if (state === 'PAID') {
    if (providerInteger(result.amountPaid) !== amount || !paymentReference(result.id)) {
      if (reviewUncertain) return { state: 'terminal_review' };
      throw localizedError(502, 'errors.payment.payOsIncomplete');
    }
    // Không dùng ID link làm mã giao dịch. Nhiều khoản chuyển cần đối soát riêng.
    const transactions = result.transactions;
    if (!Array.isArray(transactions) || transactions.length !== 1
      || providerInteger(transactions[0]?.amount) !== amount
      || !paymentReference(transactions[0]?.reference)) return { state: 'terminal_review' };
    return {
      state: 'paid', provider: 'payos', code: String(code),
      amount, currency: 'VND', reference: transactions[0].reference, providerPaymentId: result.id
    };
  }
  const noPayments = providerInteger(result.amountPaid) === 0 && Array.isArray(result.transactions) && result.transactions.length === 0;
  if (['CANCELLED', 'EXPIRED'].includes(state)) {
    if (reviewUncertain && paymentReference(result.id) && noPayments) return { state: 'closed_unpaid' };
    return { state: 'terminal_review' };
  }
  if (reviewUncertain && (state !== 'PENDING' || !noPayments)) return { state: 'terminal_review' };
  return { state: 'pending' };
}

// Chuẩn hóa dữ liệu đã được SDK xác minh, không dùng ID link thay mã giao dịch.
export function parsePayOsWebhook(data, body) {
  const amount = providerInteger(data?.amount);
  if (!data?.orderCode || amount === null) throw localizedError(400, 'errors.payment.payOsWebhook');
  const success = body.success === true && body.code === '00' && data.code === '00';
  if (success && (!paymentReference(data.reference) || !paymentReference(data.paymentLinkId) || data.currency !== 'VND'))
    throw localizedError(400, 'errors.payment.payOsWebhook');
  return { code: String(data.orderCode), amount, reference: data.reference,
    currency: data.currency, provider: 'payos', providerPaymentId: data.paymentLinkId, success };
}

// PayOS SDK handles the provider-specific canonical signature format and webhook validation.
export function createPayOsProvider(env = process.env, { fetch: request } = {}) {
  const { PAYOS_CLIENT_ID: clientId, PAYOS_API_KEY: apiKey, PAYOS_CHECKSUM_KEY: checksumKey } = env;
  if (![clientId, apiKey, checksumKey].every(x => typeof x === 'string' && x.length >= 8))
    throw localizedError(503, 'errors.payment.payOsConfig');
  let sdk;
  async function instance() {
    if (!sdk) {
      let PayOS;
      try { ({ PayOS } = await import('@payos/node')); }
      catch { throw localizedError(503, 'errors.payment.payOsPackage'); }
      sdk = new PayOS({ fetch: request, clientId, apiKey, checksumKey, maxRetries: 0, timeout: 6500, fetchOptions: { redirect: 'error' } });
    }
    return sdk;
  }
  return {
    async create({ code, amount, description, returnUrl, cancelUrl, expiredAt }, options) {
      const client = await instance();
      let result;
      try {
        result = await client.paymentRequests.create({ orderCode: Number(code), amount, description, returnUrl, cancelUrl,
          ...(Number.isSafeInteger(expiredAt) && { expiredAt }) }, { ...options, timeout: 6500, maxRetries: 0 });
      } catch (error) {
        const { ConnectionError, ConnectionTimeoutError } = await import('@payos/node');
        if (error instanceof ConnectionError || error instanceof ConnectionTimeoutError)
          throw new PaymentLinkOutcomeUnknown();
        throw error;
      }
      if (!result?.checkoutUrl || !result?.paymentLinkId) throw new Error('payOS không trả đường dẫn thanh toán hợp lệ.');
      const url = new URL(result.checkoutUrl);
      if (url.protocol !== 'https:' || url.hostname !== 'pay.payos.vn') throw new Error('payOS checkout URL không hợp lệ.');
      return { checkoutUrl: url.href, qrPayload: result.qrCode || '', providerPaymentId: result.paymentLinkId };
    },
    // Read-only provider inquiry. A redirect or an unchecked client parameter must
    // never mark an order paid. Only an authenticated provider inquiry can settle paid.
    async queryStatus({ code, amount, providerPaymentId, reviewUncertain }) {
      let result;
      try { result = await (await instance()).paymentRequests.get(Number(code), { timeout: 6500, maxRetries: 0 }); }
      catch (error) {
        const unavailable = localizedError(503, 'errors.payment.payOsInquiry');
        unavailable.payOsRetryMs = payOsRetryDelay(error);
        unavailable.providerUnavailable = !error.status || [401, 403, 408, 429].includes(error.status) || error.status >= 500;
        throw unavailable;
      }
      return parsePayOsInquiry(result, { code, amount, providerPaymentId, reviewUncertain });
    },
    // Hủy link đã quá hạn mà payOS vẫn để mở. payOS từ chối hủy link đã thanh toán, nên không thể làm mất khoản đã trả.
    async cancel({ code, amount, providerPaymentId }) {
      let result;
      try { result = await (await instance()).paymentRequests.cancel(Number(code), 'Hết hạn thanh toán', { timeout: 6500, maxRetries: 0 }); }
      catch (error) {
        const unavailable = localizedError(503, 'errors.payment.payOsInquiry');
        unavailable.payOsRetryMs = payOsRetryDelay(error);
        unavailable.providerUnavailable = !error.status || [401, 403, 408, 429].includes(error.status) || error.status >= 500;
        throw unavailable;
      }
      return parsePayOsInquiry(result, { code, amount, providerPaymentId, reviewUncertain: true });
    },
    async verifyWebhook(body) {
      const client = await instance();
      let data;
      try { data = await client.webhooks.verify(body); }
      catch (error) {
        // Sai chữ ký hoặc thiếu dữ liệu là yêu cầu không hợp lệ (400), không phải lỗi máy chủ.
        const { WebhookError, InvalidSignatureError } = await import('@payos/node');
        if (error instanceof WebhookError || error instanceof InvalidSignatureError)
          throw localizedError(400, 'errors.payment.payOsWebhookSignature');
        throw error;
      }
      return parsePayOsWebhook(data, body);
    },
  };
}
