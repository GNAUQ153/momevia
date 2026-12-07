import { localizedError } from '../../shared/http.mjs';
import { PayOsBudget } from './payos-budget.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { createMomoProvider, createPayOsProvider } from './providers.mjs';
import { canonicalText } from '../../../web/js/shared/locale.js';
import { RefundReviewService } from './refund-review.mjs';
import { paymentReference } from './settlement-evidence.mjs';
import { configuredPaymentScope, samePaymentScope } from './payment-scope.mjs';

export function paymentMethods(env = process.env) {
  if (env.PAYMENT_ENABLED !== 'true' || env.CHECKOUT_STORAGE !== 'mysql'
    || env.IDENTITY_STORAGE !== 'mysql' || env.CATALOG_STORAGE !== 'mysql') return [];
  // A production provider must NEVER be enabled by NODE_ENV=development alone.
  // Likewise, a deployed production app must never expose a sandbox checkout.
  const live = env.PAYMENT_ENV === 'production' && env.PAYMENT_LIVE_ENABLED === 'true';
  const sandbox = env.PAYMENT_ENV === 'sandbox' && env.NODE_ENV !== 'production';
  if (!live && !sandbox) return [];
  const methods = [];
  if (live
    && env.PAYOS_CLIENT_ID && env.PAYOS_API_KEY && env.PAYOS_CHECKSUM_KEY)
    methods.push({ id: 'payos', label: canonicalText('payment.methods.payos') });
  if ((live || sandbox)
    && env.MOMO_PARTNER_CODE && env.MOMO_ACCESS_KEY && env.MOMO_SECRET_KEY)
    methods.push({ id: 'momo', label: canonicalText('payment.methods.momo') });
  return methods;
}

export class PaymentService {
  // Mua mẫu đã gỡ: dịch vụ chỉ còn tra cứu, đối soát, hoàn tiền và webhook cho đơn cũ (và chuyển webhook gói thiệp).
  constructor({ repository, env = process.env, providers = null, reconcileLimiter = null }) {
    Object.assign(this, { repository, env, providers });
    this.refundReview = new RefundReviewService({ repository: repository.refunds, env });
    // One lookup per buyer/order/30 seconds; limits provider API abuse in a single-process deployment.
    this.reconcileLimiter = reconcileLimiter || new RateLimiter({ limit: 1, windowMs: 30_000, maxKeys: 5000 });
    this.payOsBudget = new PayOsBudget(repository.client, env);
    this.ownsReconcileLimiter = !reconcileLimiter;
  }
  close() { if (this.ownsReconcileLimiter) this.reconcileLimiter.close(); }
  provider(name) {
    if (this.providers) return this.providers[name];
    if (name === 'payos') return createPayOsProvider(this.env);
    if (name === 'momo') return createMomoProvider(this.env);
    return null;
  }
  methods() { return paymentMethods(this.env); }
  async webhook(providerName, body) {
    // In-flight payment callbacks still need processing when new checkout creation is disabled.
    // Disabling NEW live checkouts must not discard signed callbacks from payments
    // already in flight. Still reject sandbox callbacks on a production deployment.
    if (this.env.NODE_ENV === 'production' && this.env.PAYMENT_ENV !== 'production')
      throw localizedError(503, 'errors.payment.productionWebhook');
    const scope = configuredPaymentScope(this.env, providerName);
    if (scope === null) throw localizedError(503, 'errors.payment.reviewEnvironment');
    const event = await this.provider(providerName).verifyWebhook(body);
    if (event.provider !== providerName) throw localizedError(400, 'errors.payment.providerMismatch');
    // Đơn gói thiệp dùng dải mã riêng; mã không thuộc gói thì xử lý như đơn mẫu cũ.
    if (providerName === 'payos' && this.cardPlans) {
      const settled = await this.cardPlans.settleWebhook(event);
      if (settled) return settled;
    }
    // Phạm vi do cấu hình máy chủ quyết định; không tin trường isTest trong sự kiện.
    try {
      return await this.repository.settleVerified(event, scope);
    } catch (error) {
      // payOS gửi webhook thử (đã ký) khi lưu URL trong trang quản lý: xác nhận đã nhận để payOS chấp nhận URL.
      if (providerName === 'payos' && error.status === 404) return { settled: false, reason: 'unknown-order' };
      throw error;
    }
  }
  async status(user, orderId) {
    const record = await this.repository.forUser(orderId, user.sub);
    if (!record) throw localizedError(404, 'errors.payment.notFound');
    // Pending payment links can remain valid at a bank after our page times out.
    // Do NOT release unique checkout locks by timer: require provider reconciliation.
    const pendingSince = record.createdAt || null;
    const ageMs = pendingSince ? Date.now() - Date.parse(pendingSince) : 0;
    const needsReview = record.status === 'pending' && Number.isFinite(ageMs) && ageMs >= 30 * 60_000;
    const scopeMatches = samePaymentScope(configuredPaymentScope(this.env, record.provider), record.isTest);
    return {
      orderId: record.orderId, status: record.status, method: record.provider,
      ...(record.isTest === true ? { testPayment: true } : {}),
      ...(record.refundSimulated ? { refundSimulated: true } : {}),
      // Lịch sử vẫn đọc được, nhưng không tiếp tục thanh toán qua link khác môi trường.
      amountVnd: record.amount, checkoutUrl: record.status === 'pending' && scopeMatches ? record.checkoutUrl : null,
      ...(record.status === 'pending' && !record.checkoutUrl ? { linkState: 'unconfirmed' } : {}),
      pendingSince, needsReview,
      ...(needsReview ? { notice: canonicalText('payment.status.longPending') } : {})
    };
  }
  // Administrative payment review is read-only. Authorization uses the session
  // resolved by Identity; never accept a role supplied by the browser.
  requireAdmin(user) {
    if (user?.role !== 'admin') throw localizedError(403, 'errors.payment.adminReview');
  }
  reviewLimit(value) {
    if (value === undefined || value === null || value === '') return 50;
    if (!/^[1-9][0-9]{0,2}$/.test(String(value)) || Number(value) > 100)
      throw localizedError(400, 'errors.payment.reviewLimit');
    return Number(value);
  }
  async pendingReview(admin, limit) {
    this.requireAdmin(admin);
    const size = this.reviewLimit(limit);
    this.requireReviewStorage();
    return this.repository.pendingReview(size);
  }
  async reconciliationHistory(admin, orderId, limit) {
    this.requireAdmin(admin);
    if (typeof orderId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId))
      throw localizedError(400, 'errors.payment.invalidOrder');
    const size = this.reviewLimit(limit);
    this.requireReviewStorage();
    return this.repository.reconciliationHistory(orderId, size);
  }
  requireReviewStorage() {
    if (this.repository.reviewStorageConfigured?.() === false)
      throw Object.assign(localizedError(503, 'errors.payment.storage'), { code: 'PAYMENT_REVIEW_STORAGE_UNCONFIGURED' });
  }
  requireFinanceStorage() {
    if (this.env.CHECKOUT_STORAGE !== 'mysql')
      throw localizedError(503, 'errors.payment.storage');
  }
  async adminFinance(user) {
    this.requireAdmin(user);
    this.requireFinanceStorage();
    return this.repository.adminFinance();
  }
  async adminFinanceExceptions(user, limit) {
    // Chỉ Admin được xem; không suy ra quyền hoàn tiền/chi trả.
    this.requireAdmin(user);
    this.requireFinanceStorage();
    return this.repository.adminFinanceExceptions(this.reviewLimit(limit));
  }
  async reconcile(user, orderId) {
    // Ownership MUST be checked before any provider request or rate-limit consumption.
    const intent = await this.repository.forUser(orderId, user.sub);
    if (!intent) throw localizedError(404, 'errors.payment.notFound');
    if (intent.status === 'paid') return { payment: await this.status(user, orderId), providerState: 'paid' };
    if (intent.status !== 'pending' || !intent.code)
      throw localizedError(409, 'errors.payment.reviewState');
    if (!['momo', 'payos'].includes(intent.provider)) throw localizedError(503, 'errors.payment.providerUnsupported');
    // Queries of existing checkouts are allowed while NEW payments are disabled,
    // but NEVER cross sandbox/live boundaries or ignore the original order mode.
    const scope = configuredPaymentScope(this.env, intent.provider);
    if (!samePaymentScope(scope, intent.isTest))
      throw localizedError(503, 'errors.payment.reviewEnvironment');
    if (!this.reconcileLimiter.consume(`${user.sub}:${orderId}`))
      throw localizedError(429, 'errors.payment.reviewCooldown');
    const adapter = this.provider(intent.provider);
    if (!adapter || typeof adapter.queryStatus !== 'function')
      throw localizedError(503, 'errors.payment.reviewUnavailable');
    // Record only safe audit metadata, never the provider response body, tokens or signatures.
    const audit = async outcome => {
      if (typeof this.repository.recordReconciliation === 'function') {
        await this.repository.recordReconciliation({ intentId: intent.id, actorId: user.sub, outcome });
      }
    };
    let result;
    try {
      const inquire = () => adapter.queryStatus({
        code: intent.code, amount: intent.amount,
        providerPaymentId: intent.providerPaymentId
      });
      result = intent.provider === 'payos' ? await this.payOsBudget.run(inquire) : await inquire();
    } catch (error) {
      await audit('provider_error');
      throw error;
    }
    if (!result || !['paid', 'pending', 'terminal_review'].includes(result.state)) {
      await audit('invalid_response');
      throw localizedError(502, 'errors.payment.reviewResult');
    }
    if (result.state === 'paid') {
      if (result.provider !== intent.provider || result.code !== intent.code
        || result.amount !== intent.amount || result.currency !== 'VND' || !paymentReference(result.reference)
        || (intent.provider === 'payos' && (!paymentReference(result.providerPaymentId)
          || (intent.providerPaymentId && intent.providerPaymentId !== result.providerPaymentId)))) {
        await audit('mismatch');
        throw localizedError(502, 'errors.payment.reviewMismatch');
      }
      try {
        await this.repository.settleVerified({ ...result, success: true }, scope);
      } catch (error) {
        await audit('settlement_error');
        throw error;
      }
    }
    await audit(result.state);
    const payment = await this.status(user, orderId);
    // Failed/cancelled results remain under operator review until a safe
    // provider-specific cancellation/retry workflow is implemented.
    return {
      payment, providerState: result.state,
      ...(result.state === 'terminal_review'
        ? { notice: canonicalText('payment.status.terminal') }
        : {})
    };
  }
  async receipt(user, orderId) {
    const result = await this.repository.receipt(orderId, user.sub);
    if (!result) throw localizedError(404, 'errors.payment.receiptUnavailable');
    return result;
  }
}
