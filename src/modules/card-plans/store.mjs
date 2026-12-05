// Lưu cấu hình gói, sức chứa người nhận và đơn gói thiệp.
// JSON chỉ dùng cho một tiến trình (phát triển, QA); MySQL khóa hàng đơn và hàng gói trong cùng giao dịch.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { replaceFileWithRetry } from '../../shared/atomic-file.mjs';
import { localizedError } from '../../shared/http.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';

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
    reference: row.provider_reference ?? null, grantedBy: row.granted_by ?? null,
    createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), paidAt: iso(row.paid_at) };
}

const orderConflict = () => localizedError(409, 'cardPlan.error.orderState');
const amountMismatch = () => localizedError(400, 'errors.payment.amountMismatch');

// Áp một khoản đã xác minh lên đơn: đơn hủy vẫn nhận khoản đến muộn để không mất tiền của người mua.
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
  async settings() { return clone(this.read().settings); }
  async saveSettings(payload, expectedRevision, actorId, now) {
    return this.change(state => {
      if ((state.settings?.revision ?? 0) !== expectedRevision) throw localizedError(409, 'cardPlan.error.stale');
      state.settings = { payload, revision: expectedRevision + 1, updatedAt: now, updatedBy: actorId };
      return state.settings;
    });
  }
  async planForDesign(designId) { return clone(this.read().plans[designId] ?? null); }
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
    return clone(Object.values(this.read().orders).find(order => order.ownerId === ownerId && order.idempotencyKey === key) ?? null);
  }
  async recentPending(designId, amountVnd, since) {
    return clone(Object.values(this.read().orders).find(order => order.designId === designId && order.status === 'pending'
      && order.amountVnd === amountVnd && order.provider === 'payos' && order.createdAt >= since) ?? null);
  }
  async insertOrder(order) {
    return this.change(state => {
      const previous = Object.values(state.orders).find(item => item.ownerId === order.ownerId && item.idempotencyKey === order.idempotencyKey);
      if (previous) return previous;
      if (Object.values(state.orders).some(item => item.code === order.code)) throw Object.assign(new Error('duplicate code'), { code: 'ER_DUP_ENTRY' });
      state.orders[order.id] = order;
      return order;
    });
  }
  async order(id) { return clone(this.read().orders[id] ?? null); }
  async orderByCode(code) { return clone(Object.values(this.read().orders).find(order => order.code === String(code)) ?? null); }
  async setLink(id, link, now) {
    return this.change(state => {
      const order = state.orders[id];
      if (!order || order.status !== 'pending') return null;
      if (!order.checkoutUrl) Object.assign(order, { checkoutUrl: link.checkoutUrl, providerPaymentId: link.providerPaymentId, updatedAt: now });
      return order;
    });
  }
  async setStatus(id, from, to, now) {
    return this.change(state => {
      const order = state.orders[id];
      if (order?.status === from) Object.assign(order, { status: to, updatedAt: now });
      return order ?? null;
    });
  }
  async settle(code, event, now) {
    return this.change(state => {
      const order = Object.values(state.orders).find(item => item.code === String(code));
      if (!order) return null;
      const next = settledOrder(order, event, now);
      if (!next) return { order, replay: true };
      state.orders[order.id] = next;
      const plan = Object.values(state.plans).find(item => item.id === order.planId);
      Object.assign(plan, { capacity: plan.capacity + order.recipients, paidVnd: plan.paidVnd + order.amountVnd, updatedAt: now });
      return { order: next, replay: false };
    });
  }
  async grant(order, now) {
    return this.change(state => {
      const plan = Object.values(state.plans).find(item => item.id === order.planId);
      state.orders[order.id] = order;
      Object.assign(plan, { capacity: plan.capacity + order.recipients, updatedAt: now });
      return order;
    });
  }
  async listOrders({ status, terms, page, pageSize }) {
    let rows = Object.values(this.read().orders).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    if (status) rows = rows.filter(row => row.status === status);
    if (terms.length) rows = rows.filter(row => terms.every(term => [row.id, row.code, row.designId, row.ownerId].some(value => value.includes(term))));
    return { total: rows.length, items: rows.slice((page - 1) * pageSize, page * pageSize) };
  }
  async allOrders() { return Object.values(this.read().orders); }
  async allPlans() { return Object.values(this.read().plans); }
}

export class MySqlCardPlanStore {
  constructor(client) { this.client = client; this.ready = false; }
  mode = 'mysql';
  async available() {
    if (!this.ready) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', [CARD_PLAN_MIGRATION]);
      this.ready = rows.length === 1;
    }
    return this.ready;
  }
  async settings() {
    const [[row]] = await this.client.execute('SELECT payload,revision,updated_at,updated_by FROM card_plan_settings WHERE id=1');
    return row ? { payload: jsonValue(row.payload), revision: Number(row.revision), updatedAt: iso(row.updated_at), updatedBy: row.updated_by } : null;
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
  async planForDesign(designId) {
    const [[row]] = await this.client.execute('SELECT * FROM card_plans WHERE design_id=?', [designId]);
    return planRow(row);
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
  async findOrderRequest(ownerId, key) {
    const [[row]] = await this.client.execute('SELECT * FROM card_plan_orders WHERE owner_id=? AND idempotency_key=?', [ownerId, key]);
    return orderRow(row);
  }
  async recentPending(designId, amountVnd, since) {
    const [[row]] = await this.client.execute(`SELECT * FROM card_plan_orders WHERE design_id=? AND status='pending' AND provider='payos'
      AND amount_vnd=? AND created_at>=? ORDER BY created_at DESC LIMIT 1`, [designId, amountVnd, mysqlDate(since)]);
    return orderRow(row);
  }
  async insertOrder(order) {
    try {
      await this.client.execute(`INSERT INTO card_plan_orders(id,code,plan_id,design_id,owner_id,idempotency_key,base_included,addon_blocks,
        recipients_added,amount_vnd,provider,is_test,status,checkout_url,provider_payment_id,provider_reference,granted_by,created_at,updated_at,paid_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,NULL,NULL,NULL,?,?,NULL)`, [order.id, order.code, order.planId, order.designId, order.ownerId,
        order.idempotencyKey, order.base, order.blocks, order.recipients, order.amountVnd, order.provider, order.isTest, order.status,
        mysqlDate(order.createdAt), mysqlDate(order.updatedAt)]);
      return order;
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      const previous = await this.findOrderRequest(order.ownerId, order.idempotencyKey);
      if (previous) return previous;
      throw error;
    }
  }
  async order(id) {
    const [[row]] = await this.client.execute('SELECT * FROM card_plan_orders WHERE id=?', [id]);
    return orderRow(row);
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
    await this.client.execute('UPDATE card_plan_orders SET status=?,updated_at=? WHERE id=? AND status=?', [to, mysqlDate(now), id, from]);
    return this.order(id);
  }
  // Lock order: hàng đơn rồi hàng gói; giữ lượt chỉ khóa hàng gói nên không tạo vòng chờ.
  async settle(code, event, now) {
    return this.client.withTransaction(async tx => {
      const [[row]] = await tx.execute('SELECT * FROM card_plan_orders WHERE code=? FOR UPDATE', [String(code)]);
      const order = orderRow(row);
      if (!order) return null;
      const next = settledOrder(order, event, now);
      if (!next) return { order, replay: true };
      await tx.execute(`UPDATE card_plan_orders SET status='paid',provider_reference=?,paid_at=?,updated_at=?,
        provider_payment_id=COALESCE(provider_payment_id,?) WHERE id=?`, [next.reference, mysqlDate(now), mysqlDate(now), event.providerPaymentId ?? null, order.id]);
      await tx.execute(`UPDATE card_plans SET recipient_capacity=recipient_capacity+?,paid_vnd=paid_vnd+?,updated_at=? WHERE id=?`,
        [order.recipients, order.amountVnd, mysqlDate(now), order.planId]);
      return { order: next, replay: false };
    });
  }
  async grant(order, now, record) {
    return this.client.withTransaction(async tx => {
      await tx.execute('SELECT id FROM card_plans WHERE id=? FOR UPDATE', [order.planId]);
      await tx.execute(`INSERT INTO card_plan_orders(id,code,plan_id,design_id,owner_id,idempotency_key,base_included,addon_blocks,
        recipients_added,amount_vnd,provider,is_test,status,granted_by,created_at,updated_at,paid_at)
        VALUES (?,?,?,?,?,?,?,?,?,0,'grant',0,'paid',?,?,?,?)`, [order.id, order.code, order.planId, order.designId, order.ownerId,
        order.idempotencyKey, order.base, order.blocks, order.recipients, order.grantedBy, mysqlDate(now), mysqlDate(now), mysqlDate(now)]);
      await tx.execute('UPDATE card_plans SET recipient_capacity=recipient_capacity+?,updated_at=? WHERE id=?', [order.recipients, mysqlDate(now), order.planId]);
      await record?.(tx);
      return order;
    });
  }
  async listOrders({ status, terms, page, pageSize }) {
    const where = ['1=1'];
    const values = [];
    if (status) { where.push('o.status=?'); values.push(status); }
    for (const term of terms) {
      where.push(`CONCAT_WS(' ',o.id,o.code,o.design_id,o.owner_id,u.email,u.name) LIKE ? ESCAPE '!'`);
      values.push('%' + term.replace(/[!%_]/g, '!$&') + '%');
    }
    const scope = `FROM card_plan_orders o LEFT JOIN users u ON u.id=o.owner_id WHERE ${where.join(' AND ')}`;
    const [[count]] = await this.client.execute(`SELECT COUNT(*) AS total ${scope}`, values);
    const [rows] = await this.client.execute(`SELECT o.*,u.email AS owner_email,u.name AS owner_name ${scope}
      ORDER BY o.created_at DESC,o.id DESC LIMIT ? OFFSET ?`, [...values, pageSize, (page - 1) * pageSize]);
    return { total: Number(count.total), items: rows.map(row => ({ ...orderRow(row), ownerEmail: row.owner_email, ownerName: row.owner_name })) };
  }
}
