// Gói thiệp trả phí theo từng bản thiết kế: báo giá, đơn payOS, giữ lượt người nhận và chặn tính năng khóa khi gửi.
// Số tiền và sức chứa luôn tính lại ở máy chủ; trình duyệt chỉ gửi số khối mua thêm.
import { randomInt, randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { canvasError } from '../designs/errors.mjs';
import { createPayOsProvider, PaymentLinkOutcomeUnknown } from '../payments/providers.mjs';
import { paymentMethods } from '../payments/payment.service.mjs';
import { configuredPaymentScope } from '../payments/payment-scope.mjs';
import { paymentReference } from '../payments/settlement-evidence.mjs';
import { createAdminAuditEvent, requireAdminAuditReason, requireAdminPermission } from '../admin-audit/index.mjs';
import { RECIPIENT_LIMIT } from '../../../web/js/shared/recipient-naming.js';
import {
  CARD_PLAN_DEFAULTS, CARD_PLAN_LIMITS, cardPlanOrderAmount, cardPlanQuote, cardPlanUsage, cardPlanView, validateCardPlanSettings,
} from '../../../web/js/shared/card-plan.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REUSE_PENDING_MS = 15 * 60_000;
const SETTINGS_TTL_MS = 15_000;
const statuses = ['pending', 'paid', 'cancelled', 'review'];
const invalid = () => localizedError(422, 'errors.validation');

function requireFields(input, allowed) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !allowed.includes(key))) throw invalid();
  return input;
}

/** Cách thu tiền đang dùng được: payOS thật, hoặc thanh toán mô phỏng chỉ trên máy phát triển. */
export function cardPlanPaymentMethod(env = process.env) {
  if (paymentMethods(env).some(method => method.id === 'payos')) return 'payos';
  if (env.CARD_PLAN_DEMO_PAYMENT === 'true' && env.NODE_ENV !== 'production'
    && !Object.keys(env).some(key => key.startsWith('RAILWAY_'))) return 'demo';
  return null;
}

export function ownerOrderView(order) {
  return order && { id: order.id, code: order.code, designId: order.designId, status: order.status, amountVnd: order.amountVnd,
    recipients: order.recipients, base: order.base, blocks: order.blocks, provider: order.provider, testPayment: order.isTest || undefined,
    checkoutUrl: order.status === 'pending' ? order.checkoutUrl : null, createdAt: order.createdAt, paidAt: order.paidAt };
}

export class CardPlanService {
  constructor({ store, env = process.env, providers = null, adminAudit = null, designs = null, findDesign = null, now = Date.now }) {
    Object.assign(this, { store, env, providers, adminAudit, designs, findDesign, now });
    this.cache = null;
    this.reconcileLimiter = new RateLimiter({ limit: 1, windowMs: 8_000, maxKeys: 5000 });
  }
  close() { this.reconcileLimiter.close(); }
  timestamp() { return new Date(this.now()).toISOString(); }
  paymentMethod() { return cardPlanPaymentMethod(this.env); }
  provider() {
    return this.providers?.payos ?? (this.payos ??= createPayOsProvider(this.env));
  }

  // ---- Cấu hình -------------------------------------------------------------
  async settingsRecord() {
    if (this.cache && this.cache.expires > this.now()) return this.cache.value;
    let value = { settings: { ...CARD_PLAN_DEFAULTS }, revision: 0, updatedAt: null };
    if (await this.store.available()) {
      const saved = await this.store.settings();
      if (saved) {
        let settings;
        try { settings = validateCardPlanSettings(saved.payload); } catch { settings = { ...CARD_PLAN_DEFAULTS }; }
        value = { settings, revision: saved.revision, updatedAt: saved.updatedAt };
      }
    }
    this.cache = { value, expires: this.now() + SETTINGS_TTL_MS };
    return value;
  }
  async settings() { return (await this.settingsRecord()).settings; }
  /** Gói chỉ có hiệu lực khi Admin bật, đã có migration và có cách thu tiền; nếu không mọi tính năng vẫn mở. */
  async state() {
    const storage = await this.store.available();
    const { settings } = await this.settingsRecord();
    const payment = this.paymentMethod();
    return { settings, payment, storage, active: Boolean(settings.enabled && storage && payment) };
  }
  async publicConfig() {
    const { settings, payment, active } = await this.state();
    return { active, payment: active ? payment : null, settings: {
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
    const { settings, active, payment } = await this.state();
    const plan = await this.planFor(design.id);
    const usage = cardPlanUsage(design.document, settings);
    const view = cardPlanView(plan);
    return { active, payment: active ? payment : null, plan: view, usage,
      quote: active ? cardPlanQuote(settings, view, usage.mode === 'list' ? usage.listCount : 0) : null };
  }
  async planFor(designId) {
    if (!(await this.store.available())) return null;
    const plan = await this.store.planForDesign(designId);
    return plan && { ...plan, paid: plan.capacity > 0 };
  }
  async createOrder(user, designId, input) {
    requireFields(input, ['idempotencyKey', 'blocks']);
    if (typeof input.idempotencyKey !== 'string' || !uuidPattern.test(input.idempotencyKey)) throw invalid();
    const design = await this.ownedCardDesign(user, designId);
    const { settings, active, payment } = await this.state();
    if (!active) throw localizedError(503, 'cardPlan.error.paymentUnavailable');
    const previous = await this.store.findOrderRequest(user.sub, input.idempotencyKey);
    if (previous) {
      if (previous.designId !== design.id || previous.blocks !== input.blocks) throw localizedError(409, 'cardPlan.error.orderState');
      return ownerOrderView(previous);
    }
    const now = this.timestamp();
    const plan = await this.store.ensurePlan(design.id, user.sub, now);
    let amount;
    try { amount = cardPlanOrderAmount(settings, { base: plan.capacity === 0, blocks: input.blocks }); }
    catch { throw localizedError(422, 'cardPlan.error.order'); }
    if (plan.capacity + amount.recipients > CARD_PLAN_LIMITS.maxRecipients) throw localizedError(422, 'cardPlan.error.capacity');
    if (payment === 'payos') {
      // Bấm thanh toán nhiều lần trong 15 phút: dùng lại link cũ thay vì tạo thêm khoản phải trả.
      const reuse = await this.store.recentPending(design.id, amount.amountVnd, new Date(this.now() - REUSE_PENDING_MS).toISOString());
      if (reuse?.checkoutUrl) return ownerOrderView(reuse);
    }
    let order;
    for (let attempt = 0; !order; attempt++) {
      const candidate = { id: randomUUID(), code: String(randomInt(10_000_000_000, 99_999_999_999)), planId: plan.id, designId: design.id,
        ownerId: user.sub, idempotencyKey: input.idempotencyKey, base: plan.capacity === 0, blocks: input.blocks,
        recipients: amount.recipients, amountVnd: amount.amountVnd, provider: payment, isTest: payment === 'demo', status: 'pending',
        checkoutUrl: null, providerPaymentId: null, reference: null, grantedBy: null, createdAt: now, updatedAt: now, paidAt: null };
      try { order = await this.store.insertOrder(candidate); }
      catch (error) { if (error.code !== 'ER_DUP_ENTRY' || attempt > 3) throw error; }
    }
    if (order.idempotencyKey !== input.idempotencyKey || order.status !== 'pending') return ownerOrderView(order);
    if (payment === 'demo') {
      const settled = await this.store.settle(order.code, { provider: 'demo', amount: order.amountVnd, reference: 'demo-' + order.id }, this.timestamp());
      return ownerOrderView(settled.order);
    }
    return ownerOrderView(await this.paymentLink(order));
  }
  async paymentLink(order) {
    const base = new URL(this.env.PUBLIC_BASE_URL || 'http://localhost:4100');
    if (base.protocol !== 'https:' || !base.hostname.includes('.')) {
      await this.store.setStatus(order.id, 'pending', 'cancelled', this.timestamp());
      throw localizedError(503, 'errors.payment.url');
    }
    const result = new URL(`/studio/card-plan/${encodeURIComponent(order.id)}`, base).href;
    let link;
    try {
      link = await this.provider().create({ code: order.code, amount: order.amountVnd, description: `MOMEVIA ${order.code}`,
        returnUrl: result, cancelUrl: result });
    } catch (error) {
      // Không chắc payOS đã tạo link: đóng đơn này; khoản đến muộn vẫn được ghi nhận khi webhook xác minh.
      await this.store.setStatus(order.id, 'pending', 'cancelled', this.timestamp());
      if (error instanceof PaymentLinkOutcomeUnknown) throw localizedError(503, 'cardPlan.error.linkUnknown');
      throw localizedError(502, 'cardPlan.error.link');
    }
    return this.store.setLink(order.id, link, this.timestamp());
  }
  async orderStatus(user, orderId) {
    if (typeof orderId !== 'string' || !uuidPattern.test(orderId) || !(await this.store.available())) throw localizedError(404, 'errors.payment.notFound');
    let order = await this.store.order(orderId);
    if (!order || order.ownerId !== user.sub) throw localizedError(404, 'errors.payment.notFound');
    if (order.status === 'pending' && order.provider === 'payos' && this.reconcileLimiter.consume(order.id))
      order = await this.reconcile(order).catch(() => order);
    return { order: ownerOrderView(order), plan: cardPlanView(await this.planFor(order.designId)) };
  }
  // Hỏi payOS trạng thái thật; chỉ khoản đã xác minh khớp mã đơn và số tiền mới mở gói.
  async reconcile(order) {
    if (order.provider !== 'payos' || !['pending', 'cancelled', 'review'].includes(order.status)) return order;
    const result = await this.provider().queryStatus({ code: order.code, amount: order.amountVnd, providerPaymentId: order.providerPaymentId });
    if (result.state === 'paid') {
      if (result.amount !== order.amountVnd || result.code !== order.code || !paymentReference(result.reference)) throw localizedError(502, 'errors.payment.reviewMismatch');
      return (await this.store.settle(order.code, { ...result, provider: 'payos' }, this.timestamp())).order;
    }
    if (result.state === 'terminal_review' && order.status === 'pending')
      return this.store.setStatus(order.id, 'pending', 'cancelled', this.timestamp());
    return order;
  }
  /** Webhook payOS đã xác minh chữ ký. Trả null khi mã đơn không thuộc gói thiệp. */
  async settleWebhook(event) {
    if (!(await this.store.available())) return null;
    const order = await this.store.orderByCode(event.code);
    if (!order) return null;
    const scope = configuredPaymentScope(this.env, 'payos');
    if (scope === null || scope !== order.isTest) throw localizedError(409, 'errors.payment.reviewEnvironment');
    if (event.success !== true) return { settled: false, reason: 'not-paid' };
    if (event.currency !== 'VND' || !paymentReference(event.reference)) throw localizedError(400, 'errors.payment.invalidTransaction');
    const result = await this.store.settle(order.code, event, this.timestamp());
    return { settled: true, replay: result.replay, orderId: order.id };
  }

  // ---- Kiểm tra khi gửi và khi người nhận xác nhận tên -------------------------
  blockers(usage, plan, settings) {
    const paid = Boolean(plan?.paid);
    const remaining = paid ? plan.capacity - plan.used : 0;
    const list = [];
    if (usage.lockedCount && !paid)
      list.push({ code: 'CARD_PLAN_REQUIRED', path: 'cardPlan', messageKey: 'cardPlan.blocker.locked', messageParams: { count: usage.lockedCount } });
    if (usage.mode === 'list' && (!paid || remaining < usage.listCount))
      list.push({ code: 'CARD_PLAN_RECIPIENTS', path: 'cardPlan', messageKey: 'cardPlan.blocker.recipients',
        messageParams: { count: usage.listCount, remaining: Math.max(0, remaining) } });
    if (list.length) list[0].quote = cardPlanQuote(settings, cardPlanView(plan), usage.mode === 'list' ? usage.listCount : 0);
    return list;
  }
  async preflightBlockers(design) {
    const { settings, active } = await this.state();
    if (!active || !design.document?.cardStudio) return [];
    return this.blockers(cardPlanUsage(design.document, settings), await this.planFor(design.id), settings);
  }
  /** Gọi trong lúc xuất bản: chặn khi thiếu gói, giữ lượt cho danh sách và gắn gói vào thiệp. */
  async publishTerms(design) {
    const { settings, active } = await this.state();
    if (!active || !design.document?.cardStudio) return null;
    const usage = cardPlanUsage(design.document, settings);
    const plan = await this.planFor(design.id);
    const blockers = this.blockers(usage, plan, settings);
    if (blockers.length) throw canvasError(422, 'PUBLISH_BLOCKED', 'Thiết kế chưa đủ điều kiện xuất bản.', blockers);
    let release = null;
    if (usage.mode === 'list') {
      if (!(await this.store.reserve(design.id, usage.listCount, this.timestamp())))
        throw canvasError(422, 'PUBLISH_BLOCKED', 'Thiết kế chưa đủ điều kiện xuất bản.', this.blockers(usage, { ...plan, used: plan.capacity }, settings));
      release = () => this.store.release(design.id, usage.listCount, this.timestamp());
    }
    return { release, giftFields: { cardPlan: { designId: design.id, freeLimit: settings.freeSelfRecipients } } };
  }
  /** Lượt xác nhận tên mới: dùng lượt của gói nếu đã mua, nếu không thì giới hạn miễn phí. */
  async seatFor(gift, token) {
    if (!gift.cardPlan?.designId || gift.recipientMode !== 'self') return null;
    if (!(await this.state()).active) return null;
    if (typeof token === 'string' && gift.recipients?.some(receipt => receipt.token === token)) return null;
    const plan = await this.planFor(gift.cardPlan.designId);
    if (plan?.paid) {
      if (!(await this.store.reserve(plan.designId, 1, this.timestamp()))) throw localizedError(409, 'recipient.error.planFull');
      return { limit: RECIPIENT_LIMIT, release: () => this.store.release(plan.designId, 1, this.timestamp()) };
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
    const record = await this.settingsRecord();
    const { payment, storage } = await this.state();
    return { ...record, payment, storage: { available: storage, migrationRequired: storage ? null : '031_card_plans' },
      webhookPath: '/api/checkout/payments/webhooks/payos' };
  }
  async saveSettings(actor, input) {
    requireAdminPermission(actor, 'finance');
    requireFields(input, ['settings', 'expectedRevision', 'reason']);
    const reason = requireAdminAuditReason(input.reason);
    if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0) throw invalid();
    if (!(await this.store.available())) throw localizedError(503, 'cardPlan.error.migration');
    let settings;
    try { settings = validateCardPlanSettings(input.settings); } catch { throw localizedError(422, 'cardPlan.error.settings'); }
    const before = await this.settingsRecord();
    const event = { actor, action: 'card_plan.settings_updated', targetType: 'card_plan', targetId: 'settings', reason,
      before: { status: before.settings.enabled ? 'enabled' : 'disabled', revision: before.revision, priceVnd: before.settings.basePriceVnd },
      after: { status: settings.enabled ? 'enabled' : 'disabled', revision: input.expectedRevision + 1, priceVnd: settings.basePriceVnd } };
    const record = this.store.mode === 'mysql' && this.adminAudit?.storage().mode === 'mysql'
      ? tx => this.adminAudit.record(event, { connection: tx }) : null;
    const saved = await this.store.saveSettings(settings, input.expectedRevision, actor.sub, this.timestamp(), record);
    if (!record) await this.adminAudit?.record(event).catch(() => {});
    this.cache = null;
    return this.adminSettings(actor).then(view => ({ ...view, revision: saved.revision }));
  }
  async adminOrders(actor, query) {
    requireAdminPermission(actor, 'finance');
    if (!(await this.store.available())) return { items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 }, storage: false };
    const status = query.get('status') || null;
    if (status && !statuses.includes(status)) throw invalid();
    const text = (query.get('q') || '').trim();
    if (text.length > 100) throw invalid();
    const page = Number(query.get('page') || 1);
    if (!Number.isSafeInteger(page) || page < 1) throw invalid();
    const pageSize = 20;
    const { total, items } = await this.store.listOrders({ status, terms: text.split(/\s+/).filter(Boolean), page, pageSize });
    const named = this.lookupUsers ? await this.lookupUsers(items.filter(item => !item.ownerEmail).map(item => item.ownerId)) : new Map();
    return { storage: true, pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      items: items.map(item => ({ ...item, idempotencyKey: undefined, ownerEmail: item.ownerEmail ?? named.get(item.ownerId)?.email ?? null,
        ownerName: item.ownerName ?? named.get(item.ownerId)?.name ?? null })) };
  }
  async adminReconcile(actor, orderId) {
    requireAdminPermission(actor, 'finance');
    const order = uuidPattern.test(orderId) && await this.store.order(orderId);
    if (!order) throw localizedError(404, 'errors.payment.notFound');
    if (order.provider !== 'payos') return { order };
    if (!this.reconcileLimiter.consume('admin:' + order.id)) throw localizedError(429, 'errors.payment.reviewCooldown');
    return { order: await this.reconcile(order) };
  }
  async grant(actor, input) {
    requireAdminPermission(actor, 'finance');
    requireFields(input, ['designId', 'recipients', 'reason']);
    const reason = requireAdminAuditReason(input.reason);
    if (typeof input.designId !== 'string' || !uuidPattern.test(input.designId) || !Number.isSafeInteger(input.recipients)
      || input.recipients < 1 || input.recipients > CARD_PLAN_LIMITS.maxRecipients) throw invalid();
    if (!(await this.store.available())) throw localizedError(503, 'cardPlan.error.migration');
    const design = await this.findDesign?.(input.designId);
    if (!design?.ownerId) throw localizedError(404, 'errors.notFound');
    const now = this.timestamp();
    const plan = await this.store.ensurePlan(input.designId, design.ownerId, now);
    if (plan.capacity + input.recipients > CARD_PLAN_LIMITS.maxRecipients) throw localizedError(422, 'cardPlan.error.capacity');
    const order = { id: randomUUID(), code: String(randomInt(100_000_000_000, 999_999_999_999)), planId: plan.id, designId: input.designId,
      ownerId: design.ownerId, idempotencyKey: randomUUID(), base: plan.capacity === 0, blocks: 0, recipients: input.recipients, amountVnd: 0,
      provider: 'grant', isTest: false, status: 'paid', checkoutUrl: null, providerPaymentId: null, reference: null, grantedBy: actor.sub,
      createdAt: now, updatedAt: now, paidAt: now };
    const event = { actor, action: 'card_plan.granted', targetType: 'design', targetId: input.designId, reason,
      before: { revision: plan.capacity }, after: { revision: plan.capacity + input.recipients } };
    const record = this.store.mode === 'mysql' && this.adminAudit?.storage().mode === 'mysql'
      ? tx => this.adminAudit.record(event, { connection: tx }) : null;
    await this.store.grant(order, now, record);
    if (!record) await this.adminAudit?.record(event).catch(() => {});
    return { order, plan: cardPlanView(await this.planFor(input.designId)) };
  }
}

export { createAdminAuditEvent };
