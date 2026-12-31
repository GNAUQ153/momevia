// Lưu cấu hình gói, sức chứa người nhận và đơn gói thiệp.
// JSON chỉ dùng cho một tiến trình (phát triển, QA); MySQL khóa hàng đơn và hàng gói trong cùng giao dịch.
import { CARD_PLAN_LIMITS } from '../../../web/js/shared/card-plan.js';
import { refundCase } from './refund-case.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { replaceFileWithRetry } from '../../shared/runtime/atomic-file.mjs';
import { buyerOrderStatus, pageInfo, pageStudioItems, sqlStudioPage, studioSearchSql } from '../../shared/studio-page.mjs';
import { localizedError } from '../../shared/http.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { JsonVoucherStore, MySqlVoucherStore, countVoucherUse, lockVoucherSql, voucherUseSql } from './voucher-store.mjs';
import { requireActiveVoucher, requireVoucherUse } from './voucher-policy.mjs';

export const CARD_PLAN_MIGRATION = '031_card_plans';

const clone = value => structuredClone(value);
const iso = value => value == null ? null : mysqlTimestampToIso(value);
const jsonValue = value => typeof value === 'string' ? JSON.parse(value) : value;

function planRow(row) {
  return row && { id: row.id, designId: row.design_id, ownerId: row.owner_id, capacity: Number(row.recipient_capacity),
    used: Number(row.recipients_used), paidVnd: Number(row.paid_vnd), createdAt: iso(row.created_at), updatedAt: iso(row.updated_at) };
}

export function orderRow(row) {
  return row && { id: row.id, code: String(row.code), planId: row.plan_id, designId: row.design_id, ownerId: row.owner_id,
    idempotencyKey: row.idempotency_key, base: Boolean(row.base_included), blocks: Number(row.addon_blocks),
    recipients: Number(row.recipients_added), amountVnd: Number(row.amount_vnd), provider: row.provider, isTest: Boolean(row.is_test),
    status: row.status, checkoutUrl: row.checkout_url ?? null, providerPaymentId: row.provider_payment_id ?? null,
    reference: row.provider_reference ?? null, grantedBy: row.granted_by ?? null, grantReason: row.grant_reason ?? null,
    createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), paidAt: iso(row.paid_at),
    // Cột có từ migration 051; đơn không dùng mã giữ null và 0.
    voucherId: row.voucher_id ?? null, voucherCode: row.voucher_code ?? null, discountVnd: Number(row.discount_vnd ?? 0) };
}

const orderConflict = () => localizedError(409, 'cardPlan.error.orderState');
const amountMismatch = () => localizedError(400, 'errors.payment.amountMismatch');

function validateQuote(plan, order, expectedCapacity) {
  if (plan.capacity !== expectedCapacity || order.base !== (plan.capacity === 0)) throw localizedError(409, 'cardPlan.error.stale');
  if (plan.capacity + order.recipients > CARD_PLAN_LIMITS.maxRecipients) throw localizedError(409, 'cardPlan.error.capacity');
}

// Fully refunded historical capacity exceptions no longer reserve seats.
export function notFullyRefundedSql(orderTable) {
  return `NOT EXISTS (SELECT 1 FROM card_plan_refund_cases f WHERE f.order_id=${orderTable}.id
    AND f.decision='refunded' AND f.refund_vnd=${orderTable}.amount_vnd)`;
}
const openOrderSql = `status IN ('pending','review','cancelled') AND ${notFullyRefundedSql('card_plan_orders')}`;
const unresolved = order => ['pending', 'review', 'cancelled'].includes(order.status);
function matchOpenOrder(open, order) {
  if (open.blocks !== order.blocks || open.base !== order.base || open.recipients !== order.recipients
    || open.amountVnd !== order.amountVnd || open.provider !== order.provider || open.isTest !== order.isTest
    || (open.voucherId ?? null) !== (order.voucherId ?? null))
    throw localizedError(409, 'cardPlan.error.openOrder');
}

function existingGrant(previous, order) {
  if (previous.provider !== 'grant' || previous.grantedBy !== order.grantedBy || previous.designId !== order.designId ||
    previous.recipients !== order.recipients || previous.grantReason !== order.grantReason) throw orderConflict();
  return previous;
}

function settledOrder(order, event, now) {
  if (order.amountVnd !== event.amount) throw amountMismatch();
  if (order.provider !== event.provider) throw orderConflict();
  if (event.provider === 'payos' && order.providerPaymentId && event.providerPaymentId && order.providerPaymentId !== event.providerPaymentId)
    throw orderConflict();
  if (order.status === 'paid') {
    if (order.reference !== event.reference) throw orderConflict();
    return null;
  }
  return { ...order, status: 'paid', reference: event.reference, paidAt: now, updatedAt: now,
    providerPaymentId: order.providerPaymentId || event.providerPaymentId || null };
}

export class JsonCardPlanStore {
  constructor(filepath) {
    this.filepath = path.resolve(filepath);
    this.queue = Promise.resolve();
    this.vouchers = new JsonVoucherStore(this);
    fs.mkdirSync(path.dirname(this.filepath), { recursive: true });
    if (!fs.existsSync(this.filepath)) this.write({ settings: null, plans: {}, orders: {} });
  }
  mode = 'json';
  read() { return JSON.parse(fs.readFileSync(this.filepath, 'utf8')); }
  write(state) {
    const temporary = `${this.filepath}.${randomUUID()}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
    replaceFileWithRetry(temporary, this.filepath);
  }
  // Ghi tuần tự trong một tiến trình: đọc, áp thay đổi, ghi thay thế nguyên tử.
  change(work) {
    const run = this.queue.then(async () => {
      const state = this.read();
      const result = await work(state);
      this.write(state);
      return clone(result);
    });
    this.queue = run.catch(() => {});
    return run;
  }
  async available() { return true; }
  async openPayOsOrder(planId) {
    return Object.values(this.read().orders).find(order => order.planId === planId && order.provider === 'payos' && unresolved(order));
  }
  async settings() { return clone(this.read().settings); }
  async saveSettings(payload, expectedRevision, actorId, now) {
    return this.change(state => {
      if ((state.settings?.revision ?? 0) !== expectedRevision) throw localizedError(409, 'cardPlan.error.stale');
      state.settings = { pauseId: state.settings?.pauseId ?? null, payload, revision: expectedRevision + 1, updatedAt: now, updatedBy: actorId };
      return state.settings;
    });
  }
  async pauseIfOpen() {
    return this.change(state => state.settings ? (state.settings.pauseId ??= randomUUID()) : null);
  }
  async setPurchasePause(pauseId, { expected, uncertainOrder, now } = {}) {
    return this.change(state => {
      if (expected !== undefined && (state.settings?.pauseId ?? null) !== expected) throw localizedError(409, 'cardPlan.error.stale');
      if (state.settings) state.settings.pauseId = pauseId;
      const order = state.orders[uncertainOrder];
      if (order?.status === 'pending') Object.assign(order, { status: 'review', updatedAt: now });
      return order ?? null;
    });
  }
  async planForDesign(designId) { return clone(this.read().plans[designId] ?? null); }
  async paidPlansForOwner(ownerId, limit = 20) {
    return clone(Object.values(this.read().plans).filter(plan => plan.ownerId === ownerId && plan.capacity > 0 && plan.used === 0)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit));
  }
  async plansForDesigns(ids) {
    const plans = this.read().plans;
    return ids.map(id => plans[id]).filter(Boolean).map(clone);
  }
  async ensurePlan(designId, ownerId, now) {
    return this.change(state => state.plans[designId] ??= { id: randomUUID(), designId, ownerId, capacity: 0, used: 0, paidVnd: 0, createdAt: now, updatedAt: now });
  }
  async reserve(designId, count, now) {
    return this.change(state => {
      const plan = state.plans[designId];
      if (!plan || plan.used + count > plan.capacity) return false;
      Object.assign(plan, { used: plan.used + count, updatedAt: now });
      return true;
    });
  }
  async release(designId, count, now) {
    return this.change(state => {
      const plan = state.plans[designId];
      if (plan && plan.used >= count) Object.assign(plan, { used: plan.used - count, updatedAt: now });
    });
  }
  async findOrderRequest(ownerId, key) {
    const state = this.read();
    return clone(state.orders[state.requests?.[ownerId + ':' + key]] ?? Object.values(state.orders)
      .find(order => order.ownerId === ownerId && order.idempotencyKey === key) ?? null);
  }
  async insertOrder(order, expectedCapacity, revision) {
    return this.change(state => {
      const orders = Object.values(state.orders);
      const key = order.ownerId + ':' + order.idempotencyKey;
      state.requests ??= {};
      const previous = state.orders[state.requests[key]] ?? orders.find(item => item.ownerId === order.ownerId && item.idempotencyKey === order.idempotencyKey);
      if (previous) return previous;
      if (order.provider === 'payos' && state.settings?.pauseId) throw localizedError(503, 'cardPlan.error.paymentUnavailable');
      if (state.settings?.revision !== revision) throw localizedError(409, 'cardPlan.error.quoteChanged');
      validateQuote(state.plans[order.designId], order, expectedCapacity);
      const open = orders.find(item => item.designId === order.designId && unresolved(item));
      if (open) {
        matchOpenOrder(open, order);
        state.requests[key] = open.id;
        return open;
      }
      if (Object.values(state.orders).some(item => item.code === order.code)) throw Object.assign(new Error('duplicate code'), { code: 'ER_DUP_ENTRY' });
      if (order.voucherId) {
        const voucher = requireActiveVoucher(state.vouchers?.[order.voucherId], order.createdAt);
        requireVoucherUse(voucher, countVoucherUse(orders, voucher.id, order.ownerId));
      }
      state.orders[order.id] = order;
      // Đơn mã giảm hết tiền ghi thẳng là đã thanh toán: mở lượt ngay trong cùng lần ghi.
      if (order.status === 'paid') Object.assign(state.plans[order.designId],
        { capacity: state.plans[order.designId].capacity + order.recipients, updatedAt: order.createdAt });
      return order;
    });
  }
  async order(id) { return clone(this.read().orders[id] ?? null); }
  // Đơn payOS còn "Chờ thanh toán" tạo trước mốc `before` (đã quá hạn link), cũ nhất trước.
  async expiredPendingOrders(before, isTest, limit) {
    return clone(Object.values(this.read().orders).filter(order => order.provider === 'payos' && order.status === 'pending'
      && !order.reference && order.isTest === isTest && order.createdAt < before)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, limit));
  }
  async orderByCode(code) { return clone(Object.values(this.read().orders).find(order => order.code === String(code)) ?? null); }
  async setLink(id, link, now) {
    return this.change(state => {
      const order = state.orders[id];
      if (!order || order.status !== 'pending') return order ?? null;
      if (!order.checkoutUrl) Object.assign(order, { checkoutUrl: link.checkoutUrl, providerPaymentId: link.providerPaymentId, updatedAt: now });
      return order;
    });
  }
  async setStatus(id, from, to, now) {
    return this.change(state => {
      const order = state.orders[id];
      if (order?.status === from && !order.reference) Object.assign(order, { status: to, updatedAt: now });
      return order ?? null;
    });
  }
  async settle(code, event, now) {
    return this.change(state => {
      const order = Object.values(state.orders).find(item => item.code === String(code));
      if (!order) return null;
      const next = settledOrder(order, event, now);
      if (!next) return { order, replay: true };
      if (order.reference && order.reference !== event.reference) throw orderConflict();
      if (order.status === 'review' && order.reference) return { order, replay: true };
      if (order.status === 'closed_unpaid' || state.plans[order.designId].capacity + order.recipients > CARD_PLAN_LIMITS.maxRecipients) {
        Object.assign(order, { status: 'review', reference: event.reference, updatedAt: now });
        return { order, replay: false };
      }
      state.orders[order.id] = next;
      const plan = Object.values(state.plans).find(item => item.id === order.planId);
      Object.assign(plan, { capacity: plan.capacity + order.recipients, paidVnd: plan.paidVnd + order.amountVnd, updatedAt: now });
      return { order: next, replay: false };
    });
  }
  async grant(order, now) {
    return this.change(state => {
      const plan = Object.values(state.plans).find(item => item.id === order.planId);
      const prior = Object.values(state.orders).find(item => item.ownerId === order.ownerId && item.idempotencyKey === order.idempotencyKey);
      if (prior) return existingGrant(prior, order);
      const reserved = Object.values(state.orders).filter(item => item.planId === plan.id && unresolved(item))
        .reduce((sum, item) => sum + item.recipients, 0);
      if (plan.capacity + reserved + order.recipients > CARD_PLAN_LIMITS.maxRecipients) throw localizedError(409, 'cardPlan.error.capacity');
      state.orders[order.id] = order;
      Object.assign(plan, { capacity: plan.capacity + order.recipients, updatedAt: now });
      return order;
    });
  }
  async listOrders({ status, terms, page, pageSize, exportAll = false }) {
    let rows = Object.values(this.read().orders).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    if (status) rows = rows.filter(row => row.status === status);
    if (terms.length) rows = rows.filter(row => terms.every(term => [row.id, row.code, row.designId, row.ownerId, row.voucherCode ?? ''].some(value => value.includes(term))));
    const pagination = pageInfo(rows.length, page, pageSize);
    const offset = (pagination.page - 1) * pageSize;
    return { pagination, items: exportAll ? rows : rows.slice(offset, offset + pageSize) };
  }
  // JSON không có hồ sơ hoàn tiền nên không đơn nào ở trạng thái 'refunded'.
  async ownerHistory(ownerId, { status = '', sort = 'newest', ...query }) {
    const direction = sort === 'oldest' ? -1 : 1;
    const orders = Object.values(this.read().orders)
      .filter(order => order.ownerId === ownerId && (!status || buyerOrderStatus(order) === status))
      .sort((a, b) => direction * (b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)));
    return pageStudioItems(orders, query, order => [order.code, order.designId].join(' '));
  }
  async allOrders() { return Object.values(this.read().orders); }
  async allPlans() { return Object.values(this.read().plans); }
  // Đơn tạo trong [from, to): dùng cho thống kê đợt sale; JSON không có hồ sơ hoàn tiền.
  async ordersBetween(from, to) {
    return Object.values(this.read().orders).filter(order => order.provider !== 'grant' && order.createdAt >= from && order.createdAt < to)
      .map(order => ({ ...order, refundVnd: 0 }));
  }
}

// Lọc đơn theo trạng thái người mua thấy (buyerOrderStatus): đơn hoàn đủ tiền chỉ thuộc nhóm 'refunded'.
const ownerFullRefund = `EXISTS (SELECT 1 FROM card_plan_refund_cases f WHERE f.order_id=card_plan_orders.id
  AND f.decision='refunded' AND f.refund_vnd=card_plan_orders.amount_vnd AND card_plan_orders.amount_vnd>0)`;
export function ownerOrderFilter(status) {
  if (!status) return { clause: '', values: [] };
  if (status === 'refunded') return { clause: ` AND ${ownerFullRefund}`, values: [] };
  const statuses = status === 'review' ? ['review', 'cancelled'] : [status];
  return { clause: ` AND status IN (${statuses.map(() => '?').join(',')}) AND NOT ${ownerFullRefund}`, values: statuses };
}

export class MySqlCardPlanStore {
  constructor(client) {
    this.client = client;
    this.ready = false;
    this.vouchers = new MySqlVoucherStore(client);
  }
  mode = 'mysql';
  onTransaction(tx) {
    const store = new MySqlCardPlanStore(tx);
    store.ready = this.ready;
    return store;
  }
  async available() {
    if (!this.ready) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', [CARD_PLAN_MIGRATION]);
      if (rows.length) {
        const [updated] = await this.client.execute("SELECT version FROM schema_migrations WHERE version='036_card_plan_purchase_pause'");
        if (!updated.length) throw localizedError(503, 'cardPlan.error.migration');
        this.ready = true;
      }
    }
    return this.ready;
  }
  async missingPurchaseMigration() {
    const [[row]] = await this.client.execute(`SELECT
      EXISTS(SELECT 1 FROM schema_migrations WHERE version='037_payos_merchant_budget') AND
      EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='payos_merchant_budget') AS budget_ready,
      EXISTS(SELECT 1 FROM schema_migrations WHERE version='038_card_plan_unpaid_closure') AS closure_ready`);
    if (!row.budget_ready) return '037_payos_merchant_budget';
    return row.closure_ready ? null : '038_card_plan_unpaid_closure';
  }
  async openPayOsOrder(planId) {
    const [[row]] = await this.client.execute(`SELECT * FROM card_plan_orders WHERE plan_id=? AND provider='payos'
      AND ${openOrderSql} ORDER BY created_at,id LIMIT 1`, [planId]);
    return orderRow(row);
  }
  async settings() {
    const [[row]] = await this.client.execute('SELECT payload,revision,updated_at,updated_by,payos_pause_id FROM card_plan_settings WHERE id=1');
    return row ? { pauseId: row.payos_pause_id, payload: jsonValue(row.payload), revision: Number(row.revision), updatedAt: iso(row.updated_at), updatedBy: row.updated_by } : null;
  }
  async saveSettings(payload, expectedRevision, actorId, now, record) {
    return this.client.withTransaction(async tx => {
      const [[row]] = await tx.execute('SELECT revision FROM card_plan_settings WHERE id=1 FOR UPDATE');
      if ((row ? Number(row.revision) : 0) !== expectedRevision) throw localizedError(409, 'cardPlan.error.stale');
      const revision = expectedRevision + 1;
      await tx.execute(`INSERT INTO card_plan_settings(id,payload,revision,updated_at,updated_by) VALUES (1,?,?,?,?) AS next
        ON DUPLICATE KEY UPDATE payload=next.payload,revision=next.revision,updated_at=next.updated_at,updated_by=next.updated_by`,
      [JSON.stringify(payload), revision, mysqlDate(now), actorId]);
      await record?.(tx);
      return { payload, revision, updatedAt: now, updatedBy: actorId };
    });
  }
  async pauseIfOpen() {
    await this.client.execute('UPDATE card_plan_settings SET payos_pause_id=? WHERE id=1 AND payos_pause_id IS NULL', [randomUUID()]);
    const [[row]] = await this.client.execute('SELECT payos_pause_id FROM card_plan_settings WHERE id=1');
    return row?.payos_pause_id ?? null;
  }
  async setPurchasePause(pauseId, { expected, uncertainOrder, now, record, checkResume } = {}) {
    return this.client.withTransaction(async tx => {
      const [[settings]] = await tx.execute('SELECT payos_pause_id FROM card_plan_settings WHERE id=1 FOR UPDATE');
      if (expected !== undefined && (!settings || settings.payos_pause_id !== expected)) throw localizedError(409, 'cardPlan.error.stale');
      await checkResume?.(tx);
      await tx.execute('UPDATE card_plan_settings SET payos_pause_id=? WHERE id=1', [pauseId]);
      await record?.(tx);
      if (!uncertainOrder) return null;
      await tx.execute("UPDATE card_plan_orders SET status='review',updated_at=? WHERE id=? AND status='pending'", [mysqlDate(now), uncertainOrder]);
      const [[order]] = await tx.execute('SELECT * FROM card_plan_orders WHERE id=?', [uncertainOrder]);
      return orderRow(order);
    });
  }
  async planForDesign(designId) {
    const [[row]] = await this.client.execute('SELECT * FROM card_plans WHERE design_id=?', [designId]);
    return planRow(row);
  }
  // Gói đã trả nhưng chưa giữ lượt nào; dùng chỉ mục (owner_id, updated_at).
  async paidPlansForOwner(ownerId, limit = 20) {
    const [rows] = await this.client.execute(`SELECT * FROM card_plans WHERE owner_id=? AND recipient_capacity>0 AND recipients_used=0
      ORDER BY updated_at DESC LIMIT ${Number(limit)}`, [ownerId]);
    return rows.map(planRow);
  }
  async plansForDesigns(ids) {
    if (!ids.length) return [];
    const [rows] = await this.client.execute(`SELECT * FROM card_plans WHERE design_id IN (${ids.map(() => '?').join(',')})`, ids);
    return rows.map(planRow);
  }
  async ensurePlan(designId, ownerId, now) {
    await this.client.execute(`INSERT IGNORE INTO card_plans(id,design_id,owner_id,recipient_capacity,recipients_used,paid_vnd,created_at,updated_at)
      VALUES (?,?,?,0,0,0,?,?)`, [randomUUID(), designId, ownerId, mysqlDate(now), mysqlDate(now)]);
    return this.planForDesign(designId);
  }
  // Giữ lượt bằng một câu UPDATE có điều kiện: hai yêu cầu đồng thời không vượt sức chứa.
  async reserve(designId, count, now) {
    const [result] = await this.client.execute(`UPDATE card_plans SET recipients_used=recipients_used+?,updated_at=?
      WHERE design_id=? AND recipients_used+?<=recipient_capacity`, [count, mysqlDate(now), designId, count]);
    return result.affectedRows === 1;
  }
  async release(designId, count, now) {
    await this.client.execute(`UPDATE card_plans SET recipients_used=recipients_used-?,updated_at=?
      WHERE design_id=? AND recipients_used>=?`, [count, mysqlDate(now), designId, count]);
  }
  async ownerHistory(ownerId, { page, terms, status = '', sort = 'newest' }) {
    const search = studioSearchSql(terms, "CONCAT_WS(' ',code,design_id)");
    const filter = ownerOrderFilter(status);
    const { items, pagination } = await sqlStudioPage(this.client, {
      page, select: `id,code,status,amount_vnd AS amountVnd,created_at AS createdAt,design_id AS designId,
        base_included AS base,addon_blocks AS blocks,recipients_added AS recipients,provider,
        COALESCE((SELECT f.refund_vnd FROM card_plan_refund_cases f WHERE f.order_id=card_plan_orders.id AND f.decision='refunded'),0) AS refundVnd`,
      scope: 'FROM card_plan_orders WHERE owner_id=?' + filter.clause + search.clause,
      values: [ownerId, ...filter.values, ...search.values],
      order: sort === 'oldest' ? 'created_at ASC,id ASC' : 'created_at DESC,id DESC',
    });
    return { items, pagination };
  }
  async beginInquiry(orderId, actor, source) {
    return this.client.withTransaction(async tx => {
      await tx.execute('SELECT id FROM card_plan_orders WHERE id=? FOR UPDATE', [orderId]);
      const [[last]] = await tx.execute(`SELECT outcome, CEIL(TIMESTAMPDIFF(MICROSECOND, UTC_TIMESTAMP(3),
        TIMESTAMPADD(SECOND, CASE WHEN outcome='started' THEN 60 WHEN outcome IN ('deferred','backoff') THEN 1 ELSE 8 END,
          COALESCE(finished_at, started_at))) / 1000000) AS wait_seconds
        FROM card_plan_inquiries WHERE order_id=? ORDER BY id DESC LIMIT 1`, [orderId]);
      if (Number(last?.wait_seconds) > 0) return { waitSeconds: Number(last.wait_seconds), unavailable: ['error','backoff'].includes(last.outcome) };
      const [result] = await tx.execute(`INSERT INTO card_plan_inquiries(order_id,actor_id,source,outcome,started_at)
        VALUES (?,?,?,'started',UTC_TIMESTAMP(3))`, [orderId, actor, source]);
      return { id: result.insertId };
    });
  }
  async endInquiry(id, outcome) {
    await this.client.execute('UPDATE card_plan_inquiries SET outcome=?,finished_at=UTC_TIMESTAMP(3) WHERE id=?', [outcome,id]);
  }
  async inquiries(orderId) {
    const [rows] = await this.client.execute('SELECT actor_id,source,outcome,started_at,finished_at FROM card_plan_inquiries WHERE order_id=? ORDER BY id DESC LIMIT 50', [orderId]);
    return rows.map(row => ({ ...row, started_at: iso(row.started_at), finished_at: iso(row.finished_at) }));
  }
  async caseFor(orderId) {
    const [[row]] = await this.client.execute('SELECT decision,refund_vnd,revoked_seats,decision_note FROM card_plan_refund_cases WHERE order_id=?', [orderId]);
    return row ?? null;
  }
  refundCase(orderId, actor, input, now, decide) {
    return refundCase(this.client, orderId, actor, input, now, decide);
  }
  async findOrderRequest(ownerId, key) {
    const [[row]] = await this.client.execute(`SELECT o.* FROM card_plan_requests r JOIN card_plan_orders o ON o.id=r.order_id
      WHERE r.owner_id=? AND r.request_key=?`, [ownerId, key]);
    return orderRow(row);
  }
  async insertOrder(order, expectedCapacity, revision, confirmSlot) {
    return this.client.withTransaction(async tx => {
      // Khoá mã trước mọi lệnh đọc thường: ảnh chụp dữ liệu của giao dịch chụp sau khoá nên thấy đủ các đơn cùng mã đã ghi.
      const voucher = order.voucherId ? await lockVoucherSql(tx, order.voucherId) : null;
      const [[plan]] = await tx.execute('SELECT * FROM card_plans WHERE id=? FOR UPDATE', [order.planId]);
      const [[prior]] = await tx.execute(`SELECT o.* FROM card_plan_requests r JOIN card_plan_orders o ON o.id=r.order_id
        WHERE r.owner_id=? AND r.request_key=?`, [order.ownerId, order.idempotencyKey]);
      if (prior) return orderRow(prior);
      const [[settings]] = await tx.execute('SELECT revision,payos_pause_id FROM card_plan_settings WHERE id=1 FOR SHARE');
      if (order.provider === 'payos' && settings?.payos_pause_id) throw localizedError(503, 'cardPlan.error.paymentUnavailable');
      if (Number(settings?.revision) !== revision) throw localizedError(409, 'cardPlan.error.quoteChanged');
      validateQuote(planRow(plan), order, expectedCapacity);
      const [[row]] = await tx.execute(`SELECT * FROM card_plan_orders WHERE plan_id=? AND ${openOrderSql}
        ORDER BY created_at,id LIMIT 1`, [order.planId]);
      const remember = id => tx.execute('INSERT INTO card_plan_requests(owner_id,request_key,order_id) VALUES (?,?,?)',
        [order.ownerId, order.idempotencyKey, id]);
      if (row) {
        const open = orderRow(row);
        matchOpenOrder(open, order);
        await remember(open.id);
        return open;
      }
      if (order.voucherId) {
        requireActiveVoucher(voucher, order.createdAt);
        requireVoucherUse(voucher, await voucherUseSql(tx, voucher.id, order.ownerId));
      }
      await confirmSlot?.(tx);
      await tx.execute(`INSERT INTO card_plan_orders(id,code,plan_id,design_id,owner_id,idempotency_key,base_included,addon_blocks,
        recipients_added,amount_vnd,provider,is_test,status,checkout_url,provider_payment_id,provider_reference,granted_by,created_at,updated_at,paid_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,NULL,?,NULL,?,?,?)`, [order.id, order.code, order.planId, order.designId, order.ownerId,
        order.idempotencyKey, order.base, order.blocks, order.recipients, order.amountVnd, order.provider, order.isTest, order.status,
        order.reference, mysqlDate(order.createdAt), mysqlDate(order.updatedAt), order.paidAt && mysqlDate(order.paidAt)]);
      // Ghi riêng để đơn không dùng mã vẫn tạo được khi chưa chạy migration 051.
      if (order.voucherId) await tx.execute('UPDATE card_plan_orders SET voucher_id=?,voucher_code=?,discount_vnd=? WHERE id=?',
        [order.voucherId, order.voucherCode, order.discountVnd, order.id]);
      // Đơn mã giảm hết tiền ghi thẳng là đã thanh toán: mở lượt ngay trong cùng giao dịch.
      if (order.status === 'paid') await tx.execute('UPDATE card_plans SET recipient_capacity=recipient_capacity+?,updated_at=? WHERE id=?',
        [order.recipients, mysqlDate(order.createdAt), order.planId]);
      await remember(order.id);
      return order;
    });
  }
  async order(id) {
    const [[row]] = await this.client.execute('SELECT * FROM card_plan_orders WHERE id=?', [id]);
    return orderRow(row);
  }
  // Đơn payOS còn "Chờ thanh toán" tạo trước mốc `before` (đã quá hạn link), cũ nhất trước.
  async expiredPendingOrders(before, isTest, limit) {
    const [rows] = await this.client.execute(`SELECT * FROM card_plan_orders WHERE provider='payos' AND status='pending'
      AND provider_reference IS NULL AND is_test=? AND created_at<? ORDER BY created_at,id LIMIT ${Number(limit)}`,
    [isTest ? 1 : 0, mysqlDate(before)]);
    return rows.map(orderRow);
  }
  // Nhật ký đối soát nhận nguồn "system" sau migration 044.
  async systemInquiryReady() {
    const [rows] = await this.client.execute("SELECT version FROM schema_migrations WHERE version='044_card_plan_system_inquiry'");
    return rows.length > 0;
  }
  async orderByCode(code) {
    const [[row]] = await this.client.execute('SELECT * FROM card_plan_orders WHERE code=?', [String(code)]);
    return orderRow(row);
  }
  async setLink(id, link, now) {
    await this.client.execute(`UPDATE card_plan_orders SET checkout_url=?,provider_payment_id=?,updated_at=?
      WHERE id=? AND status='pending' AND checkout_url IS NULL`, [link.checkoutUrl, link.providerPaymentId, mysqlDate(now), id]);
    return this.order(id);
  }
  async setStatus(id, from, to, now) {
    await this.client.execute('UPDATE card_plan_orders SET status=?,updated_at=? WHERE id=? AND status=? AND provider_reference IS NULL', [to, mysqlDate(now), id, from]);
    return this.order(id);
  }
  // Creation, settlement, grants and refund decisions all lock the plan first.
  async settle(code, event, now) {
    return this.client.withTransaction(async tx => {
      const [[scope]] = await tx.execute('SELECT plan_id FROM card_plan_orders WHERE code=?', [String(code)]);
      if (!scope) return null;
      const [[plan]] = await tx.execute('SELECT recipient_capacity FROM card_plans WHERE id=? FOR UPDATE', [scope.plan_id]);
      const [[row]] = await tx.execute('SELECT * FROM card_plan_orders WHERE code=? FOR UPDATE', [String(code)]);
      const order = orderRow(row);
      if (!order) return null;
      const next = settledOrder(order, event, now);
      if (!next) return { order, replay: true };
      if (order.reference && order.reference !== event.reference) throw orderConflict();
      if (order.status === 'review' && order.reference) return { order, replay: true };
      if (order.status === 'closed_unpaid' || Number(plan.recipient_capacity) + order.recipients > CARD_PLAN_LIMITS.maxRecipients) {
        await tx.execute("UPDATE card_plan_orders SET status='review',provider_reference=?,updated_at=? WHERE id=?",
          [event.reference, mysqlDate(now), order.id]);
        return { order: { ...order, status: 'review', reference: event.reference }, replay: false };
      }
      await tx.execute(`UPDATE card_plan_orders SET status='paid',provider_reference=?,paid_at=?,updated_at=?,
        provider_payment_id=COALESCE(provider_payment_id,?) WHERE id=?`, [next.reference, mysqlDate(now), mysqlDate(now), event.providerPaymentId ?? null, order.id]);
      await tx.execute(`UPDATE card_plans SET recipient_capacity=recipient_capacity+?,paid_vnd=paid_vnd+?,updated_at=? WHERE id=?`,
        [order.recipients, order.amountVnd, mysqlDate(now), order.planId]);
      return { order: next, replay: false };
    });
  }
  async grant(order, now, record) {
    return this.client.withTransaction(async tx => {
      const [[plan]] = await tx.execute('SELECT recipient_capacity FROM card_plans WHERE id=? FOR UPDATE', [order.planId]);
      const [[prior]] = await tx.execute('SELECT * FROM card_plan_orders WHERE owner_id=? AND idempotency_key=?', [order.ownerId, order.idempotencyKey]);
      if (prior) return existingGrant(orderRow(prior), order);
      const [[holds]] = await tx.execute(`SELECT COALESCE(SUM(recipients_added),0) AS seats FROM card_plan_orders WHERE plan_id=? AND ${openOrderSql}`, [order.planId]);
      if (Number(plan.recipient_capacity) + Number(holds.seats) + order.recipients > CARD_PLAN_LIMITS.maxRecipients)
        throw localizedError(409, 'cardPlan.error.capacity');
      await tx.execute(`INSERT INTO card_plan_orders(id,code,plan_id,design_id,owner_id,idempotency_key,base_included,addon_blocks,
        recipients_added,amount_vnd,provider,is_test,status,granted_by,grant_reason,created_at,updated_at,paid_at)
        VALUES (?,?,?,?,?,?,?,?,?,0,'grant',0,'paid',?,?,?,?,?)`, [order.id, order.code, order.planId, order.designId, order.ownerId,
        order.idempotencyKey, order.base, order.blocks, order.recipients, order.grantedBy, order.grantReason, mysqlDate(now), mysqlDate(now), mysqlDate(now)]);
      await tx.execute('UPDATE card_plans SET recipient_capacity=recipient_capacity+?,updated_at=? WHERE id=?', [order.recipients, mysqlDate(now), order.planId]);
      await record?.(tx);
      return order;
    });
  }
  // Đơn tạo trong [from, to) kèm số tiền đã hoàn: dùng cho thống kê đợt sale.
  async ordersBetween(from, to) {
    const [rows] = await this.client.execute(`SELECT o.*,COALESCE(c.refund_vnd,0) AS refund_total FROM card_plan_orders o
      LEFT JOIN card_plan_refund_cases c ON c.order_id=o.id AND c.decision='refunded'
      WHERE o.provider<>'grant' AND o.created_at>=? AND o.created_at<? ORDER BY o.created_at LIMIT 20000`, [mysqlDate(from), mysqlDate(to)]);
    return rows.map(row => ({ ...orderRow(row), refundVnd: Number(row.refund_total) }));
  }
  async listOrders({ status, terms, page, pageSize, exportAll = false }) {
    const where = ['1=1'];
    const values = [];
    const voucherColumn = terms.length && await this.vouchers.ready() ? ',o.voucher_code' : '';
    if (status) { where.push('o.status=?'); values.push(status); }
    if (status === 'review') where.push(notFullyRefundedSql('o'));
    for (const term of terms) {
      where.push(`CONCAT_WS(' ',o.id,o.code,o.design_id,o.owner_id,u.email,u.name${voucherColumn}) LIKE ? ESCAPE '!'`);
      values.push('%' + term.replace(/[!%_]/g, '!$&') + '%');
    }
    const scope = `FROM card_plan_orders o LEFT JOIN card_plan_refund_cases c ON c.order_id=o.id LEFT JOIN users u ON u.id=o.owner_id WHERE ${where.join(' AND ')}`;
    const select = 'o.*,c.reason AS refund_reason,c.decision,c.refund_vnd,c.revoked_seats,c.refund_reference,c.decision_note,u.email AS owner_email,u.name AS owner_name';
    const order = 'o.created_at DESC,o.id DESC';
    const result = exportAll
      ? { items: (await this.client.execute(`SELECT ${select} ${scope} ORDER BY ${order}`, values))[0] }
      : await sqlStudioPage(this.client, { page, pageSize, select, scope, values, order });
    return { pagination: result.pagination, items: result.items.map(row => ({ ...orderRow(row), ownerEmail: row.owner_email, ownerName: row.owner_name, refundCase: row.decision ? { reason: row.refund_reason, decision: row.decision, amountVnd: row.refund_vnd, seats: row.revoked_seats, reference: row.refund_reference, note: row.decision_note } : null })) };
  }
}
