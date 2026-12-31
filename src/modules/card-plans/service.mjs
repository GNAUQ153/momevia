// Gói thiệp trả phí theo từng bản thiết kế: báo giá, đơn payOS, giữ lượt người nhận và chặn tính năng khóa khi gửi.
// Số tiền và sức chứa luôn tính lại ở máy chủ; trình duyệt chỉ gửi số khối mua thêm.
import { randomInt, randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { requireSender } from '../../shared/access/sender-only.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { canvasError } from '../designs/errors.mjs';
import { createLocalPayOs } from './local-payos.mjs';
import { PayOsBudget } from '../payments/payos-budget.mjs';
import { createPayOsProvider } from '../payments/providers.mjs';
import { hasPayOsCredentials, payOsCheckoutEnabled, payOsPaymentScope } from '../payments/payment-scope.mjs';
import { paymentReference } from '../payments/settlement-evidence.mjs';
import { PAYOS_WEBHOOK_PATH } from '../payments/payos-webhook.mjs';
import { createAdminAuditEvent, requireAdminAuditReason, requireAdminPermission } from '../admin-audit/index.mjs';
import { RECIPIENT_LIMIT } from '../../../web/js/shared/delivery/recipient-naming.js';
import { cardPlanOrdersCsv } from './export-csv.mjs';
import { saleStats, saleStatus } from './sale-stats.mjs';
import { CardPlanVouchers } from './vouchers.mjs';
import { voucherError } from './voucher-policy.mjs';
import { normalizeVoucherCode, voucherAmount } from '../../../web/js/shared/card-plan-voucher.js';
import {
  CARD_PLAN_DEFAULTS, CARD_PLAN_LIMITS, CARD_PLAN_PAYMENT_MINUTES, cardPlanOrderAmount, cardPlanPricing, cardPlanQuote, cardPlanUsage, cardPlanView,
  cardPlanSaleName, validateCardPlanSettings,
} from '../../../web/js/shared/card-plan.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const statuses = ['pending', 'paid', 'cancelled', 'review', 'closed_unpaid'];
const PAYMENT_WINDOW_MS = CARD_PLAN_PAYMENT_MINUTES * 60_000;
// Lượt hỏi payOS do máy chủ tự chạy (dọn đơn quá hạn) ghi vào nhật ký đối soát với mã người thao tác cố định này.
export const CARD_PLAN_SYSTEM_ACTOR = Object.freeze({ sub: '00000000-0000-4000-8000-000000000000' });
const paymentDeadline = order => Date.parse(order.createdAt) + PAYMENT_WINDOW_MS;
const saleActions = ['create', 'update', 'end', 'delete'];
const saleFields = ['name', 'basePriceVnd', 'addonPriceVnd', 'startsAt', 'endsAt'];
const invalid = () => localizedError(422, 'errors.validation');
// Mốc giờ do Admin gửi: chuẩn hóa về ISO UTC để so sánh chuỗi đúng thứ tự thời gian.
const saleInstant = value => {
  const time = typeof value === 'string' && value.length <= 40 ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) throw localizedError(422, 'cardPlan.error.sale');
  return new Date(time).toISOString();
};

function requireFields(input, allowed) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !allowed.includes(key))) throw invalid();
  return input;
}

/** Cách thu tiền đang dùng được: payOS thật, hoặc thanh toán mô phỏng chỉ trên máy phát triển. */
export function cardPlanPaymentMethod(env = process.env) {
  if (payOsCheckoutEnabled(env)) {
    const url = URL.canParse(env.PUBLIC_BASE_URL) ? new URL(env.PUBLIC_BASE_URL) : null;
    return url?.protocol === 'https:' && url.hostname.includes('.') ? 'payos' : null;
  }
  if (env.CARD_PLAN_DEMO_PAYMENT === 'true' && env.NODE_ENV !== 'production' && env.PAYMENT_ENV !== 'production'
    && !Object.keys(env).some(key => key.startsWith('RAILWAY_'))) return 'demo';
  return null;
}

export function ownerOrderView(order, allowCheckout = true) {
  return order && { id: order.id, code: order.code, designId: order.designId, status: order.status, amountVnd: order.amountVnd,
    recipients: order.recipients, base: order.base, blocks: order.blocks, provider: order.provider, testPayment: order.isTest || undefined,
    ...(order.voucherCode && { voucherCode: order.voucherCode, discountVnd: order.discountVnd }),
    checkoutUrl: allowCheckout && order.status === 'pending' ? order.checkoutUrl : null, createdAt: order.createdAt, paidAt: order.paidAt,
    ...(order.provider === 'payos' && order.status === 'pending' && order.createdAt && { expiresAt: new Date(paymentDeadline(order)).toISOString() }) };
}

export class CardPlanService {
  constructor({ store, env = process.env, providers = null, payOsBudget, adminAudit = null, designs = null, findDesign = null, now = Date.now }) {
    Object.assign(this, { store, env, providers, adminAudit, designs, findDesign, now });
    this.localPayOs = createLocalPayOs(env, now);
    this.payOsBudget = payOsBudget ?? new PayOsBudget(store.client, this.localPayOs ? { ...env, PAYOS_CLIENT_ID: 'local-card-plan-simulator' } : env);
    this.reconcileLimiter = new RateLimiter({ limit: 1, windowMs: 8_000, maxKeys: 5000 });
    this.vouchers = new CardPlanVouchers({ store, adminAudit, now });
  }
  close() {
    clearInterval(this.sweepTimer);
    this.sweepTimer = null;
    this.reconcileLimiter.close();
    this.vouchers.close();
  }
  paymentExpired(order) { return order.provider === 'payos' && this.now() >= paymentDeadline(order); }
  timestamp() { return new Date(this.now()).toISOString(); }
  paymentMethod() { return this.localPayOs ? 'payos' : cardPlanPaymentMethod(this.env); }
  ownerView(order, allowCheckout = true) {
    return ownerOrderView(order, allowCheckout && !this.localPayOs);
  }
  async currentOrderView(order, allowCheckout = true) {
    if (!allowCheckout || order.status !== 'pending' || !order.checkoutUrl || this.paymentExpired(order)) return this.ownerView(order, false);
    const { active, purchasePaused } = await this.state();
    return this.ownerView(order, active && !purchasePaused);
  }
  provider() {
    return this.localPayOs ?? this.providers?.payos ?? createPayOsProvider(this.env);
  }

  // Dọn đơn payOS quá hạn thanh toán: hỏi payOS (hủy link còn mở) để đơn không nằm mãi ở "Chờ thanh toán".
  // Chỉ đóng khi payOS xác nhận chưa nhận đồng nào; đơn đã trả thì mở gói như khi nhận webhook.
  async sweepExpiredOrders(limit = 20) {
    const idle = { checked: 0, closed: 0 };
    if (this.paymentMethod() !== 'payos' || !this.store.expiredPendingOrders || !(await this.store.available())) return idle;
    if (this.store.systemInquiryReady && !(await this.store.systemInquiryReady())) return idle;
    const scope = this.localPayOs ? true : payOsPaymentScope(this.env);
    if (scope === null) return idle;
    const orders = await this.store.expiredPendingOrders(new Date(this.now() - PAYMENT_WINDOW_MS).toISOString(), scope, limit);
    let closed = 0;
    for (const order of orders) {
      try {
        const { order: latest } = await this.inquire(order, CARD_PLAN_SYSTEM_ACTOR, 'system');
        if (latest?.status === 'closed_unpaid') closed++;
      } catch { /* payOS chưa trả lời: lượt sau hỏi lại */ }
    }
    return { checked: orders.length, closed };
  }
  startExpirySweep(intervalMs = 60_000) {
    if (this.sweepTimer) return;
    let running = false;
    this.sweepTimer = setInterval(async () => {
      if (running) return;
      running = true;
      try { await this.sweepExpiredOrders(); }
      catch { /* Lỗi cơ sở dữ liệu nhất thời: lượt sau chạy lại */ }
      finally { running = false; }
    }, intervalMs);
    this.sweepTimer.unref?.();
  }

  // ---- Cấu hình -------------------------------------------------------------
  async settingsRecord(store = this.store, available) {
    let value = { settings: { ...CARD_PLAN_DEFAULTS }, revision: 0, updatedAt: null };
    if (available ?? await store.available()) {
      const saved = await store.settings();
      if (saved) {
        let settings;
        try { settings = validateCardPlanSettings(saved.payload); } catch { settings = { ...CARD_PLAN_DEFAULTS }; }
        value = { settings, pauseId: saved.pauseId ?? null, revision: saved.revision, updatedAt: saved.updatedAt };
      }
    }
    return value;
  }
  async settings() { return (await this.settingsRecord()).settings; }
  /** Quyền gửi theo sổ lượt. Sự cố thu tiền chỉ ảnh hưởng giao dịch mua mới. */
  async state(store = this.store) {
    const storage = await store.available();
    const { settings, revision, pauseId: previousPause = null, updatedAt } = await this.settingsRecord(store, storage);
    const payment = this.paymentMethod();
    const active = Boolean(settings.enabled && storage);
    const pauseId = active && !payment && !previousPause ? await store.pauseIfOpen() : previousPause;
    const migrationRequired = storage && payment === 'payos' ? await store.missingPurchaseMigration?.() : null;
    const purchasePaused = active && (!payment || (payment === 'payos' && Boolean(pauseId || migrationRequired)));
    return { settings, revision, updatedAt, payment, storage, active, pauseId, purchasePaused, migrationRequired };
  }
  /** Giá đang áp dụng (giá sale khi trong đợt) và thông tin đợt sale cho người mua. */
  pricing(settings) { return cardPlanPricing(settings, this.now()); }
  /** Cấu hình gửi cho người mua: đã thay giá sale, không kèm danh sách đợt sale. */
  buyerSettings(settings) {
    const { sales: _sales, ...rest } = settings;
    return rest;
  }
  // Only disclose the next transition, never the schedule or future prices.
  saleClock(stored, active, now) {
    const serverNow = new Date(now).toISOString();
    const next = active && stored.sales.find(item => item.endsAt > serverNow);
    return { serverNow, nextChangeAt: next ? (next.startsAt > serverNow ? next.startsAt : next.endsAt) : null };
  }
  async publicConfig() {
    const { settings: stored, payment, active, purchasePaused, revision } = await this.state();
    const now = this.now();
    const { settings, sale } = cardPlanPricing(stored, now);
    return { ...this.saleClock(stored, active, now), revision, active, purchasePaused, ...(this.localPayOs && { simulated: true }), payment: active && !purchasePaused ? payment : null,
      sale: active ? sale : null, settings: {
      basePriceVnd: settings.basePriceVnd, baseRecipients: settings.baseRecipients, addonPriceVnd: settings.addonPriceVnd,
      addonRecipients: settings.addonRecipients, freeSelfRecipients: settings.freeSelfRecipients,
      lockMusic: settings.lockMusic, lockedStickers: settings.lockedStickers, lockedEffects: settings.lockedEffects,
    } };
  }

  // ---- Người gửi ------------------------------------------------------------
  async ownedCardDesign(user, designId) {
    if (typeof designId !== 'string' || !uuidPattern.test(designId)) throw localizedError(404, 'errors.notFound');
    const design = await this.designs.get(user, designId);
    if (!design.document?.cardStudio) throw localizedError(422, 'cardPlan.error.cardOnly');
    return design;
  }
  async planState(user, designId) {
    const design = await this.ownedCardDesign(user, designId);
    const { settings: stored, active, payment, revision, purchasePaused } = await this.state();
    const plan = await this.planFor(design.id);
    const now = this.now();
    const { settings, sale } = cardPlanPricing(stored, now);
    const usage = cardPlanUsage(design.document, settings);
    const view = cardPlanView(plan);
    // Gợi ý thôi: lỗi khi tìm gói ở thiệp khác không được chặn việc mua gói cho thiệp này.
    const spare = active && !view.paid ? await this.sparePlans(user, design.id).catch(() => []) : [];
    // Ô nhập mã chỉ là tiện ích: lỗi khi kiểm tra bảng mã không được chặn việc mua gói.
    const vouchers = active && !purchasePaused && await this.vouchers.ready().catch(() => false);
    return { active, purchasePaused, vouchers, ...(this.localPayOs && { simulated: true }), payment: active && !purchasePaused ? payment : null, plan: view, usage,
      ...this.saleClock(stored, active, now), spare, settings: this.buyerSettings(settings), sale: active ? sale : null, revision,
      quote: active && !purchasePaused ? cardPlanQuote(settings, view, usage.mode === 'list' ? usage.listCount : 0) : null };
  }
  /** Gói đã trả ở thiệp khác của cùng người dùng, thiệp đó chưa gửi lần nào: nhắc mở thiệp đó thay vì mua thêm. */
  async sparePlans(user, designId) {
    if (!this.designs?.unpublished || !this.store.paidPlansForOwner) return [];
    const plans = (await this.store.paidPlansForOwner(user.sub)).filter(plan => plan.designId !== designId);
    if (!plans.length) return [];
    const designs = new Map((await this.designs.unpublished(user, plans.map(plan => plan.designId))).map(design => [design.id, design]));
    return plans.filter(plan => designs.has(plan.designId)).slice(0, 3)
      .map(plan => ({ designId: plan.designId, title: designs.get(plan.designId).title, remaining: plan.capacity - plan.used }));
  }
  async planFor(designId, store = this.store) {
    if (!(await store.available())) return null;
    const plan = await store.planForDesign(designId);
    return plan && { ...plan, paid: plan.capacity > 0 };
  }
  /** Kiểm tra mã giảm giá trước khi thanh toán. Chưa giữ lượt: lượt chỉ giữ khi tạo đơn. */
  async previewVoucher(user, designId, input) {
    requireSender(user, 'errors.admin.buyPlan');
    requireFields(input, ['code']);
    const design = await this.ownedCardDesign(user, designId);
    const { settings, active, purchasePaused } = await this.state();
    if (!active || purchasePaused) throw localizedError(503, 'cardPlan.error.paymentUnavailable');
    const { code, percent } = await this.vouchers.resolve(user, design.id, input.code, Boolean(this.pricing(settings).sale));
    return { voucher: { code, percent } };
  }
  async createOrder(user, designId, input) {
    requireSender(user, 'errors.admin.buyPlan');
    requireFields(input, ['idempotencyKey', 'blocks', 'expectedCapacity', 'quoteRevision', 'expectedAmountVnd', 'voucherCode']);
    if (input.expectedAmountVnd !== undefined && !Number.isSafeInteger(input.expectedAmountVnd)) throw invalid();
    if (typeof input.idempotencyKey !== 'string' || !uuidPattern.test(input.idempotencyKey)) throw invalid();
    const design = await this.ownedCardDesign(user, designId);
    const { settings: stored, active, payment, revision, purchasePaused, storage } = await this.state();
    // Giá tính tại lúc tạo đơn: đợt sale bắt đầu hoặc kết thúc giữa chừng thì người mua phải xem lại giá mới.
    const { settings, sale } = this.pricing(stored);
    if (!storage) throw localizedError(503, 'cardPlan.error.paymentUnavailable');
    const previous = await this.store.findOrderRequest(user.sub, input.idempotencyKey);
    if (previous) {
      if (previous.provider === 'grant' || previous.designId !== design.id || previous.blocks !== input.blocks
        || (previous.voucherCode ?? null) !== (input.voucherCode === undefined ? null : normalizeVoucherCode(input.voucherCode)))
        throw localizedError(409, 'cardPlan.error.orderState');
      return this.ownerView(previous, active && !purchasePaused);
    }
    if (!active || purchasePaused) throw localizedError(503, 'cardPlan.error.paymentUnavailable');
    if (!Number.isSafeInteger(input.quoteRevision) || input.quoteRevision !== revision) throw localizedError(409, 'cardPlan.error.quoteChanged');
    const now = this.timestamp();
    const plan = await this.store.ensurePlan(design.id, user.sub, now);
    const expectedCapacity = input.expectedCapacity ?? plan.capacity;
    if (expectedCapacity !== plan.capacity) throw localizedError(409, 'cardPlan.error.stale');
    let amount;
    try { amount = cardPlanOrderAmount(settings, { base: plan.capacity === 0, blocks: input.blocks }); }
    catch { throw localizedError(422, 'cardPlan.error.order'); }
    if (plan.capacity + amount.recipients > CARD_PLAN_LIMITS.maxRecipients) throw localizedError(422, 'cardPlan.error.capacity');
    const voucher = input.voucherCode === undefined ? null : await this.vouchers.resolve(user, design.id, input.voucherCode, Boolean(sale));
    if (voucher) Object.assign(amount, voucherAmount(amount.amountVnd, voucher.percent));
    if (input.expectedAmountVnd !== undefined && input.expectedAmountVnd !== amount.amountVnd) throw localizedError(409, 'cardPlan.error.quoteChanged');
    if (payment === 'payos') {
      const open = await this.store.openPayOsOrder(plan.id);
      if (open && !open.reference && (open.providerPaymentId || open.status !== 'pending')) {
        // Người mua thêm, bỏ hoặc đổi mã sau khi đã mở trang payOS: hủy link cũ để tạo đơn với giá mới.
        const replace = (open.voucherId ?? null) !== (voucher?.id ?? null);
        const checked = await this.inquire(open, user, 'buyer', { replace });
        if (checked.unavailable) throw localizedError(503, 'cardPlan.error.paymentUnavailable');
        if (checked.order.status === 'paid') throw localizedError(409, 'cardPlan.error.stale');
        // Đơn cũ đã quá hạn nhưng lượt hỏi payOS vừa chạy cách đây vài giây: chờ đóng xong rồi mới tạo đơn mới.
        if (checked.order.status === 'pending' && this.paymentExpired(checked.order)) throw localizedError(409, 'cardPlan.error.previousClosing');
        if (checked.order.status === 'pending' && replace) throw voucherError(409, 'switching');
      }
    }
    const issue = confirmSlot => this.issueOrder({ design, user, input, plan, expectedCapacity, now, amount, payment, voucher }, confirmSlot);
    if (payment !== 'payos' || !amount.amountVnd) return issue();
    try { return await this.payOsBudget.run(issue); }
    catch (error) {
      if (error.merchantBlocked) await this.store.pauseIfOpen();
      throw error;
    }
  }
  async issueOrder({ design, user, input, plan, expectedCapacity, now, amount, payment, voucher }, confirmSlot) {
    // Mã giảm hết tiền: không qua payOS, đơn được ghi là đã thanh toán và mở lượt ngay.
    const free = amount.amountVnd === 0;
    let order;
    for (let attempt = 0; !order; attempt++) {
      const id = randomUUID();
      const candidate = { id, code: String(randomInt(10_000_000_000, 99_999_999_999)), planId: plan.id, designId: design.id,
        ownerId: user.sub, idempotencyKey: input.idempotencyKey, base: plan.capacity === 0, blocks: input.blocks,
        recipients: amount.recipients, amountVnd: amount.amountVnd, provider: free ? 'voucher' : payment, isTest: payment === 'demo' || Boolean(this.localPayOs),
        status: free ? 'paid' : 'pending', checkoutUrl: null, providerPaymentId: null, reference: free ? 'voucher-' + id : null, grantedBy: null,
        createdAt: now, updatedAt: now, paidAt: free ? now : null,
        voucherId: voucher?.id ?? null, voucherCode: voucher?.code ?? null, discountVnd: amount.discountVnd ?? 0 };
      try {
        order = await this.store.insertOrder(candidate, expectedCapacity, input.quoteRevision, confirmSlot);
        if (order.designId !== design.id || order.blocks !== input.blocks) throw localizedError(409, 'cardPlan.error.orderState');
        if (order.id !== candidate.id) return this.currentOrderView(order);
      }
      catch (error) { if (error.code !== 'ER_DUP_ENTRY' || attempt > 3) throw error; }
    }
    if (free) return this.ownerView(order);
    if (payment === 'demo') {
      const settled = await this.store.settle(order.code, { provider: 'demo', amount: order.amountVnd, reference: 'demo-' + order.id }, this.timestamp());
      return this.ownerView(settled.order);
    }
    return this.currentOrderView(await this.paymentLink(order));
  }
  async paymentLink(order) {
    const base = new URL(this.env.PUBLIC_BASE_URL || 'http://localhost:4100');
    const result = new URL(`/studio/card-plan/${encodeURIComponent(order.id)}`, base).href;
    let link;
    try {
      link = await this.provider().create({ code: order.code, amount: order.amountVnd, description: `MOMEVIA ${order.code}`,
        returnUrl: result, cancelUrl: result, expiredAt: Math.floor(paymentDeadline(order) / 1000) }, { timeout: 8500, maxRetries: 0 });
    } catch (error) {
      await this.payOsBudget.backoff(error);
      // The provider may have accepted the request. Keep this order for inquiry and late webhooks.
      return this.store.setPurchasePause(randomUUID(), { uncertainOrder: order.id, now: this.timestamp() });
    }
    return this.store.setLink(order.id, link, this.timestamp());
  }
  async ownerHistory(user, query) {
    if (!(await this.store.available())) return { items: [], pagination: { page: 1, pageSize: 10, total: 0, totalPages: 1 } };
    const { items, pagination } = await this.store.ownerHistory(user.sub, query);
    // Tên thiệp giúp nhận ra đơn thuộc thiệp nào; thiếu dịch vụ thiết kế thì để trống.
    const titles = new Map((this.designs?.titles ? await this.designs.titles(user, items.map(order => order.designId)) : [])
      .map(design => [design.id, design.title]));
    return { pagination, items: items.map(({ id, code, status, amountVnd, createdAt, refundVnd, designId, base, recipients, provider }) =>
      ({ id, code: String(code), status: status === 'cancelled' ? 'review' : status, amountVnd: Number(amountVnd), refundVnd: Number(refundVnd ?? 0), createdAt,
        product: { kind: provider === 'grant' ? 'grant' : Number(base) ? 'base' : 'addon', recipients: Number(recipients ?? 0) },
        designTitle: titles.get(designId) ?? null })) };
  }
  async orderStatus(user, orderId) {
    if (typeof orderId !== 'string' || !uuidPattern.test(orderId) || !(await this.store.available())) throw localizedError(404, 'errors.payment.notFound');
    let order = await this.store.order(orderId);
    if (!order || order.ownerId !== user.sub) throw localizedError(404, 'errors.payment.notFound');
    let inquiryUnavailable = false;
    if (['pending', 'review', 'cancelled'].includes(order.status) && order.provider === 'payos' && !order.reference) {
      const result = await this.inquire(order, user, 'buyer');
      order = result.order;
      inquiryUnavailable = result.unavailable === true;
    }
    const canRequestRefund = Boolean(this.store.refundCase && order.provider === 'payos' && !order.isTest && order.reference);
    const refundCase = canRequestRefund ? await this.store.caseFor(order.id) : null;
    return { order: await this.currentOrderView(order, !inquiryUnavailable), inquiryUnavailable, canRequestRefund, refundCase, plan: cardPlanView(await this.planFor(order.designId)) };
  }
  // Hỏi payOS trạng thái thật; chỉ khoản đã xác minh khớp mã đơn và số tiền mới mở gói.
  async inquire(order, actor, source, { replace = false } = {}) {
    if (await this.store.missingPurchaseMigration?.()) {
      if (source === 'admin') throw localizedError(503, 'cardPlan.error.migration');
      return { order, unavailable: true };
    }
    const attempt = this.store.beginInquiry ? await this.store.beginInquiry(order.id, actor.sub, source)
      : { id: this.reconcileLimiter.consume(order.id) ? 1 : null };
    if (!attempt.id) {
      if (source === 'admin') throw localizedError(429, 'cardPlan.error.reviewCooldown', { seconds: attempt.waitSeconds ?? 8 });
      return { order, unavailable: attempt.unavailable };
    }
    let updated;
    try { updated = await this.reconcile(order, { background: source === 'system', replace }); }
    catch (error) {
      let outcome = 'error';
      if (error.merchantDeferred) outcome = error.merchantBlocked ? 'backoff' : 'deferred';
      await this.store.endInquiry?.(attempt.id, outcome);
      if (source === 'admin') throw error;
      const latest = await this.store.order(order.id);
      return { order: latest, unavailable: latest.status !== 'paid' && outcome !== 'deferred' };
    }
    await this.store.endInquiry?.(attempt.id, updated.status);
    return { order: updated };
  }
  async reconcile(order, { background = false, replace = false } = {}) {
    if (order.provider !== 'payos' || !['pending', 'cancelled', 'review'].includes(order.status)) return order;
    const scope = this.localPayOs ? true : payOsPaymentScope(this.env);
    if (scope !== order.isTest) throw localizedError(503, 'errors.payment.reviewEnvironment');
    if (!this.localPayOs && !hasPayOsCredentials(this.env)) {
      await this.state();
      throw localizedError(503, 'errors.payment.payOsConfig');
    }
    const provider = this.provider();
    const request = { code: order.code, amount: order.amountVnd, providerPaymentId: order.providerPaymentId, reviewUncertain: true };
    const ask = async call => {
      try { return await this.payOsBudget.run(call); }
      catch (error) {
        if (error.merchantBlocked) await this.store.pauseIfOpen();
        // Lượt dọn đơn chạy nền không tạm dừng bán gói chỉ vì payOS chậm nhất thời; lượt sau sẽ hỏi lại.
        else if (!background && (error.providerUnavailable || !error.messageKey)) await this.store.setPurchasePause(randomUUID());
        throw error;
      }
    };
    let result = await ask(() => provider.queryStatus(request));
    // Quá hạn thanh toán mà payOS vẫn để link mở, hoặc người mua đổi mã giảm giá (`replace`): hủy link rồi dùng trạng thái payOS trả về.
    if (result.state === 'pending' && order.status === 'pending' && (replace || this.paymentExpired(order)) && typeof provider.cancel === 'function')
      result = await ask(() => provider.cancel(request));
    if (result.state === 'paid') {
      if (result.provider !== 'payos' || result.currency !== 'VND' || !paymentReference(result.providerPaymentId) || result.amount !== order.amountVnd || result.code !== order.code || !paymentReference(result.reference)) throw localizedError(502, 'errors.payment.reviewMismatch');
      return (await this.store.settle(order.code, { ...result, provider: 'payos' }, this.timestamp())).order;
    }
    if (result.state === 'closed_unpaid' && !order.reference)
      return this.store.setStatus(order.id, order.status, 'closed_unpaid', this.timestamp());
    if (result.state === 'terminal_review' && order.status === 'pending')
      return this.store.setStatus(order.id, 'pending', 'review', this.timestamp());
    return order;
  }
  /** Webhook payOS đã xác minh chữ ký. Trả null khi mã đơn không thuộc gói thiệp. */
  async settleWebhook(event) {
    if (!(await this.store.available())) return null;
    const order = await this.store.orderByCode(event.code);
    if (!order) return null;
    const scope = payOsPaymentScope(this.env);
    if (scope === null || scope !== order.isTest) throw localizedError(409, 'errors.payment.reviewEnvironment');
    if (event.success !== true) return { settled: false, reason: 'not-paid' };
    if (event.currency !== 'VND' || !paymentReference(event.reference)) throw localizedError(400, 'errors.payment.invalidTransaction');
    const result = await this.store.settle(order.code, event, this.timestamp());
    return { settled: result.order.status === 'paid', replay: result.replay, orderId: order.id };
  }

  // ---- Kiểm tra khi gửi và khi người nhận xác nhận tên -------------------------
  blockers(usage, plan, settings, purchasePaused) {
    const paid = Boolean(plan?.paid);
    const remaining = paid ? plan.capacity - plan.used : 0;
    const list = [];
    if (usage.lockedCount && !paid)
      list.push({ code: 'CARD_PLAN_REQUIRED', path: 'cardPlan', messageKey: 'cardPlan.blocker.locked', messageParams: { count: usage.lockedCount } });
    if (usage.mode === 'list' && (!paid || remaining < usage.listCount))
      list.push({ code: 'CARD_PLAN_RECIPIENTS', path: 'cardPlan', messageKey: 'cardPlan.blocker.recipients',
        messageParams: { count: usage.listCount, remaining: Math.max(0, remaining) } });
    if (list.length && !purchasePaused) list[0].quote = cardPlanQuote(settings, cardPlanView(plan), usage.mode === 'list' ? usage.listCount : 0);
    return list;
  }
  async preflightBlockers(design) {
    const { settings: stored, active, purchasePaused } = await this.state();
    const { settings } = this.pricing(stored);
    if (!active || !design.document?.cardStudio) return [];
    return this.blockers(cardPlanUsage(design.document, settings), await this.planFor(design.id), settings, purchasePaused);
  }
  async contentEditTerms(gift) {
    const { settings, active } = await this.state();
    if (!active || (gift.cardPlan?.designId && (await this.planFor(gift.cardPlan.designId))?.paid)) return null;
    return (document, previousDocument) => {
      const before = cardPlanUsage(previousDocument, settings);
      const after = cardPlanUsage(document, settings);
      const count = after.stickers.filter(id => !before.stickers.includes(id)).length +
        after.effects.filter(id => !before.effects.includes(id)).length + Number(after.music && !before.music);
      return count ? [{ code: 'CARD_PLAN_REQUIRED', path: 'cardPlan', messageKey: 'cardPlan.blocker.locked', messageParams: { count } }] : [];
    };
  }
  /** Gọi trong lúc xuất bản: chặn khi thiếu gói, giữ lượt cho danh sách và gắn gói vào thiệp. */
  async publishTerms(design, tx) {
    const store = tx && this.store.onTransaction ? this.store.onTransaction(tx) : this.store;
    const { settings: stored, active, purchasePaused } = await this.state(store);
    const { settings } = this.pricing(stored);
    if (!active || !design.document?.cardStudio) return null;
    const usage = cardPlanUsage(design.document, settings);
    const plan = await this.planFor(design.id, store);
    const blockers = this.blockers(usage, plan, settings, purchasePaused);
    if (blockers.length) throw canvasError(422, 'PUBLISH_BLOCKED', 'Thiết kế chưa đủ điều kiện xuất bản.', blockers);
    let release = null;
    if (usage.mode === 'list') {
      if (!(await store.reserve(design.id, usage.listCount, this.timestamp())))
        throw canvasError(422, 'PUBLISH_BLOCKED', 'Thiết kế chưa đủ điều kiện xuất bản.', this.blockers(usage, { ...plan, used: plan.capacity }, settings, purchasePaused));
      if (store === this.store) release = () => store.release(design.id, usage.listCount, this.timestamp());
    }
    return { release, giftFields: { cardPlan: { designId: design.id, freeLimit: settings.freeSelfRecipients } } };
  }
  /** Lượt xác nhận tên mới: dùng lượt của gói nếu đã mua, nếu không thì giới hạn miễn phí. */
  async seatFor(gift, token, tx) {
    if (!gift.cardPlan?.designId || gift.recipientMode !== 'self') return null;
    const store = tx && this.store.onTransaction ? this.store.onTransaction(tx) : this.store;
    if (!(await this.state(store)).active) return null;
    if (typeof token === 'string' && gift.recipients?.some(receipt => receipt.token === token)) return null;
    const plan = await this.planFor(gift.cardPlan.designId, store);
    if (plan?.paid) {
      if (!(await store.reserve(plan.designId, 1, this.timestamp()))) throw localizedError(409, 'recipient.error.planFull');
      return { limit: RECIPIENT_LIMIT, release: store === this.store ? () => store.release(plan.designId, 1, this.timestamp()) : null };
    }
    return { limit: gift.cardPlan.freeLimit ?? CARD_PLAN_DEFAULTS.freeSelfRecipients, release: null };
  }
  async giftPlan(gift) {
    const designId = gift.cardPlan?.designId;
    if (!designId) return null;
    const plan = cardPlanView(await this.planFor(designId));
    const confirmed = gift.recipientMode === 'self' ? gift.recipients?.length ?? 0 : null;
    return { designId, ...plan, freeLimit: plan.paid ? null : gift.cardPlan.freeLimit, confirmed };
  }

  // ---- Quản trị --------------------------------------------------------------
  async adminSettings(actor) {
    requireAdminPermission(actor, 'finance');
    const { settings, revision, updatedAt, payment, purchasePaused, pauseId, storage, migrationRequired } = await this.state();
    return { settings, revision, updatedAt, payment, purchasePaused, pauseId,
      storage: { available: storage, migrationRequired: storage ? migrationRequired ?? null : '036_card_plan_purchase_pause' },
      webhookPath: PAYOS_WEBHOOK_PATH };
  }
  async changePurchases(actor, input) {
    requireAdminPermission(actor, 'finance');
    requireFields(input, ['paused', 'expectedPauseId']);
    if (typeof input.paused !== 'boolean' || (input.expectedPauseId !== null && !uuidPattern.test(input.expectedPauseId))) throw invalid();
    const { payment, active, migrationRequired } = await this.state();
    if (migrationRequired) throw localizedError(503, 'cardPlan.error.migration');
    if (!active || payment !== 'payos') throw localizedError(503, 'cardPlan.error.paymentUnavailable');
    if (input.paused !== (input.expectedPauseId === null)) throw invalid();
    const event = { actor, action: input.paused ? 'card_plan.purchases_paused' : 'card_plan.purchases_resumed',
      targetType: 'card_plan', targetId: 'settings', reason: 'operational_correction',
      before: { status: input.paused ? 'open' : 'blocked' }, after: { status: input.paused ? 'blocked' : 'open' } };
    const record = this.store.mode === 'mysql' && this.adminAudit?.storage().mode === 'mysql'
      ? tx => this.adminAudit.record(event, { connection: tx }) : null;
    await this.store.setPurchasePause(input.paused ? randomUUID() : null, { expected: input.expectedPauseId, record,
      checkResume: input.paused ? null : tx => this.payOsBudget.checkResume(tx) });
    if (!record) await this.adminAudit?.record(event);
    return this.adminSettings(actor);
  }
  async saveSettings(actor, input) {
    requireAdminPermission(actor, 'finance');
    requireFields(input, ['settings', 'expectedRevision', 'reason']);
    const reason = requireAdminAuditReason(input.reason);
    if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) throw invalid();
    if (!(await this.store.available())) throw localizedError(503, 'cardPlan.error.migration');
    const before = await this.settingsRecord();
    let settings;
    // Đợt sale đổi qua API riêng; lưu giá/khóa luôn giữ nguyên danh sách sale đang có.
    if (!input.settings || typeof input.settings !== 'object' || Array.isArray(input.settings)) throw localizedError(422, 'cardPlan.error.settings');
    try { settings = validateCardPlanSettings({ ...input.settings, sales: before.settings.sales }); }
    catch { throw localizedError(422, 'cardPlan.error.settings'); }
    const event = { actor, action: 'card_plan.settings_updated', targetType: 'card_plan', targetId: 'settings', reason,
      before: { status: before.settings.enabled ? 'enabled' : 'disabled', revision: before.revision, priceVnd: before.settings.basePriceVnd },
      after: { status: settings.enabled ? 'enabled' : 'disabled', revision: input.expectedRevision + 1, priceVnd: settings.basePriceVnd } };
    const record = this.store.mode === 'mysql' && this.adminAudit?.storage().mode === 'mysql'
      ? tx => this.adminAudit.record(event, { connection: tx }) : null;
    const saved = await this.store.saveSettings(settings, input.expectedRevision, actor.sub, this.timestamp(), record);
    if (!record) await this.adminAudit?.record(event).catch(() => {});
    return this.adminSettings(actor).then(view => ({ ...view, revision: saved.revision }));
  }
  async adminOrders(actor, query) {
    requireAdminPermission(actor, 'finance');
    const exportAll = query.get('export') === 'csv';
    if (!(await this.store.available())) {
      if (exportAll) throw localizedError(503, 'errors.unavailable');
      return { items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 }, storage: false };
    }
    const status = query.get('status') || null;
    if (status && !statuses.includes(status)) throw invalid();
    const text = (query.get('q') || '').trim();
    if (text.length > 100) throw invalid();
    const page = Number(query.get('page') || 1);
    if (!Number.isSafeInteger(page) || page < 1) throw invalid();
    const pageSize = 20;
    const { pagination, items } = await this.store.listOrders({ status, terms: text.split(/\s+/).filter(Boolean), page, pageSize, exportAll });
    if (exportAll) return { csv: cardPlanOrdersCsv(items), count: items.length };
    const named = this.lookupUsers ? await this.lookupUsers(items.filter(item => !item.ownerEmail).map(item => item.ownerId)) : new Map();
    return { storage: true, pagination,
      items: items.map(item => ({ id: item.id, code: item.code, designId: item.designId, ownerId: item.ownerId, base: item.base, blocks: item.blocks,
        recipients: item.recipients, amountVnd: item.amountVnd, provider: item.provider, isTest: item.isTest, status: item.status,
        createdAt: item.createdAt, paidAt: item.paidAt, reference: item.reference, voucherCode: item.voucherCode ?? null, discountVnd: item.discountVnd ?? 0,
        refundCase: item.refundCase, ownerEmail: item.ownerEmail ?? named.get(item.ownerId)?.email ?? null,
        ownerName: item.ownerName ?? named.get(item.ownerId)?.name ?? null })) };
  }
  async refundCase(actor, orderId, input, decide = false) {
    if (decide) requireAdminPermission(actor, 'finance');
    if (!uuidPattern.test(orderId)) throw localizedError(404, 'errors.payment.notFound');
    if (!this.store.refundCase) throw localizedError(503, 'errors.unavailable');
    return this.store.refundCase(orderId, actor, input, this.timestamp(), decide);
  }
  async inquiryHistory(actor, orderId) {
    requireAdminPermission(actor, 'finance');
    if (!uuidPattern.test(orderId) || !(await this.store.order(orderId))) throw localizedError(404, 'errors.payment.notFound');
    return { items: await this.store.inquiries?.(orderId) ?? [] };
  }
  async adminReconcile(actor, orderId) {
    requireAdminPermission(actor, 'finance');
    const order = uuidPattern.test(orderId) && await this.store.order(orderId);
    if (!order) throw localizedError(404, 'errors.payment.notFound');
    if (order.provider !== 'payos' || ['paid', 'closed_unpaid'].includes(order.status)) return { order: this.ownerView(order) };
    if (order.status === 'review' && order.reference) {
      const refund = await this.store.caseFor?.(order.id);
      if (refund?.decision === 'refunded' && refund.refund_vnd === order.amountVnd) return { order: this.ownerView(order) };
    }
    const updated = await this.inquire(order, actor, 'admin');
    return { order: await this.currentOrderView(updated.order) };
  }
  // ---- Đợt sale ---------------------------------------------------------------
  async adminSales(actor) {
    requireAdminPermission(actor, 'finance');
    const { settings, revision } = await this.settingsRecord();
    const now = this.timestamp();
    const available = await this.store.available();
    const sales = [...settings.sales].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    const views = [];
    const traffic = await this.analytics?.saleTraffic(sales.filter(item => item.startsAt <= now).map(item => item.id)).catch(() => null);
    for (const sale of sales) {
      const status = saleStatus(sale, now);
      let stats = null;
      if (available && status !== 'scheduled' && this.store.ordersBetween) {
        const end = status === 'ended' ? sale.endsAt : now;
        const from = new Date(2 * Date.parse(sale.startsAt) - Date.parse(end)).toISOString();
        stats = saleStats(sale, await this.store.ordersBetween(from, end), now);
      }
      views.push({ ...sale, status, stats, traffic: traffic?.get(sale.id) ?? null });
    }
    const { sale } = this.pricing(settings);
    return { now, revision, regular: { basePriceVnd: settings.basePriceVnd, addonPriceVnd: settings.addonPriceVnd },
      enabled: settings.enabled, activeSaleId: sale?.id ?? null, sales: views, limits: { maxDays: CARD_PLAN_LIMITS.maxSaleDays, maxName: CARD_PLAN_LIMITS.maxSaleName } };
  }
  async changeSale(actor, input) {
    requireAdminPermission(actor, 'finance');
    requireFields(input, ['action', 'id', 'sale', 'expectedRevision', 'reason']);
    const reason = requireAdminAuditReason(input.reason);
    if (!saleActions.includes(input.action) || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) throw invalid();
    if (!(await this.store.available())) throw localizedError(503, 'cardPlan.error.migration');
    const { settings, revision } = await this.settingsRecord();
    if (revision !== input.expectedRevision) throw localizedError(409, 'cardPlan.error.stale');
    const now = this.timestamp();
    const sales = [...settings.sales];
    const index = input.action === 'create' ? -1 : sales.findIndex(sale => sale.id === input.id);
    if (input.action !== 'create' && index < 0) throw localizedError(404, 'errors.notFound');
    const current = sales[index];
    const status = current ? saleStatus(current, now) : null;
    const fields = () => requireFields(input.sale, saleFields);
    let next;
    if (input.action === 'create' || (input.action === 'update' && status === 'scheduled')) {
      const value = fields();
      if (saleFields.some(key => value[key] === undefined)) throw invalid();
      // Giờ bắt đầu đã qua thì đợt bắt đầu ngay; giá sale phải thấp hơn giá thường ở ít nhất một mức.
      const requestedStart = saleInstant(value.startsAt);
      const startsAt = requestedStart < now ? now : requestedStart;
      const endsAt = saleInstant(value.endsAt);
      if (!Number.isSafeInteger(value.basePriceVnd) || !Number.isSafeInteger(value.addonPriceVnd) ||
        value.basePriceVnd > settings.basePriceVnd || value.addonPriceVnd > settings.addonPriceVnd ||
        (value.basePriceVnd === settings.basePriceVnd && value.addonPriceVnd === settings.addonPriceVnd))
        throw localizedError(422, 'cardPlan.error.salePrice');
      if (endsAt <= now) throw localizedError(422, 'cardPlan.error.sale');
      next = { id: current?.id ?? randomUUID(), name: value.name, basePriceVnd: value.basePriceVnd, addonPriceVnd: value.addonPriceVnd,
        listBasePriceVnd: settings.basePriceVnd, listAddonPriceVnd: settings.addonPriceVnd, startsAt, endsAt, createdAt: current?.createdAt ?? now };
    } else if (input.action === 'update' && status === 'active') {
      // Đợt đang chạy chỉ đổi tên và giờ kết thúc; đổi giá giữa đợt sẽ làm sai thống kê và lời hứa với người mua.
      const value = fields();
      if (['basePriceVnd', 'addonPriceVnd'].some(key => value[key] !== undefined && value[key] !== current[key]) ||
        (value.startsAt !== undefined && saleInstant(value.startsAt) !== current.startsAt)) throw localizedError(409, 'cardPlan.error.saleLocked');
      const endsAt = saleInstant(value.endsAt);
      if (endsAt <= now) throw localizedError(422, 'cardPlan.error.sale');
      next = { ...current, name: value.name ?? current.name, endsAt };
    } else if (input.action === 'end' && status === 'active') {
      // Kết thúc ngay khi đợt vừa bắt đầu chưa tới một giây: coi như huỷ đợt để không có khung giờ rỗng.
      if (Date.parse(now) - Date.parse(current.startsAt) < 1000) input = { ...input, action: 'delete' };
      else next = { ...current, endsAt: now };
    } else if (!(input.action === 'delete' && status === 'scheduled')) {
      throw localizedError(409, 'cardPlan.error.saleLocked');
    }
    try { if (next) next.name = cardPlanSaleName(next.name); } catch { throw localizedError(422, 'cardPlan.error.sale'); }
    if (input.action === 'delete') sales.splice(index, 1);
    else if (index < 0) sales.push(next);
    else sales[index] = next;
    // Giữ tối đa 50 đợt: bỏ bớt đợt đã kết thúc cũ nhất.
    while (sales.length > CARD_PLAN_LIMITS.maxSales) {
      const oldest = sales.filter(sale => saleStatus(sale, now) === 'ended').sort((a, b) => a.endsAt.localeCompare(b.endsAt))[0];
      if (!oldest) throw localizedError(422, 'cardPlan.error.sale');
      sales.splice(sales.indexOf(oldest), 1);
    }
    let saved;
    try { saved = validateCardPlanSettings({ ...settings, sales }); }
    catch (error) { throw localizedError(422, error.message === 'cardPlan.error.saleOverlap' ? 'cardPlan.error.saleOverlap' : 'cardPlan.error.sale'); }
    const target = next ?? current;
    const event = { actor, action: `card_plan.sale_${input.action === 'create' ? 'created' : input.action === 'update' ? 'updated' : input.action === 'end' ? 'ended' : 'deleted'}`,
      targetType: 'card_plan', targetId: 'sale:' + target.id, reason,
      before: current ? { status: status === 'active' ? 'active' : 'draft', priceVnd: current.basePriceVnd } : null,
      after: input.action === 'delete' ? { status: 'cancelled' } : { status: input.action === 'end' ? 'closed' : 'active', priceVnd: target.basePriceVnd } };
    const record = this.store.mode === 'mysql' && this.adminAudit?.storage().mode === 'mysql'
      ? tx => this.adminAudit.record(event, { connection: tx }) : null;
    await this.store.saveSettings(saved, revision, actor.sub, now, record);
    if (!record) await this.adminAudit?.record(event).catch(() => {});
    return this.adminSales(actor);
  }

  async grant(actor, input) {
    requireAdminPermission(actor, 'finance');
    requireFields(input, ['designId', 'recipients', 'reason', 'idempotencyKey']);
    const reason = requireAdminAuditReason(input.reason);
    if (!uuidPattern.test(input.idempotencyKey)) throw invalid();
    if (typeof input.designId !== 'string' || !uuidPattern.test(input.designId) || !Number.isSafeInteger(input.recipients)
      || input.recipients < 1 || input.recipients > CARD_PLAN_LIMITS.maxRecipients) throw invalid();
    if (!(await this.store.available())) throw localizedError(503, 'cardPlan.error.migration');
    const design = await this.findDesign?.(input.designId);
    if (!design?.ownerId) throw localizedError(404, 'errors.notFound');
    const now = this.timestamp();
    const plan = await this.store.ensurePlan(input.designId, design.ownerId, now);
    const order = { id: randomUUID(), code: String(randomInt(100_000_000_000, 999_999_999_999)), planId: plan.id, designId: input.designId,
      ownerId: design.ownerId, idempotencyKey: input.idempotencyKey, grantReason: reason, base: plan.capacity === 0, blocks: 0, recipients: input.recipients, amountVnd: 0,
      provider: 'grant', isTest: false, status: 'paid', checkoutUrl: null, providerPaymentId: null, reference: null, grantedBy: actor.sub,
      createdAt: now, updatedAt: now, paidAt: now };
    const event = { actor, action: 'card_plan.granted', targetType: 'design', targetId: input.designId, reason,
      before: { revision: plan.capacity }, after: { revision: plan.capacity + input.recipients } };
    const record = this.store.mode === 'mysql' && this.adminAudit?.storage().mode === 'mysql'
      ? tx => this.adminAudit.record(event, { connection: tx }) : null;
    const saved = await this.store.grant(order, now, record);
    if (saved.id === order.id && !record) await this.adminAudit?.record(event).catch(() => {});
    return { order: this.ownerView(saved), plan: cardPlanView(await this.planFor(input.designId)) };
  }
}

export { createAdminAuditEvent };
