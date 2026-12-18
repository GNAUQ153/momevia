// Lưu mã giảm giá Gói thiệp. Số lượt đã dùng không có bộ đếm riêng: đếm từ đơn, bỏ qua đơn closed_unpaid.
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { localizedError } from '../../shared/http.mjs';
import { voucherError } from './voucher-policy.mjs';

export const VOUCHER_MIGRATION = '051_card_plan_vouchers';
// Danh sách quản trị hiện tối đa chừng này mã, mới nhất trước.
const LIST_LIMIT = 500;

const stale = () => localizedError(409, 'cardPlan.error.stale');
const iso = value => value == null ? null : mysqlTimestampToIso(value);
const day = value => value == null ? null : mysqlDate(value);

const voucherRow = row => row && { id: row.id, code: row.code, percent: Number(row.percent), quantity: Number(row.quantity),
  withSale: Boolean(row.with_sale), enabled: Boolean(row.enabled), startsAt: iso(row.starts_at), endsAt: iso(row.ends_at),
  revision: Number(row.revision), createdBy: row.created_by, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at) };

/**
 * Lượt dùng của một mã: `total` mọi người, `settled` và `held` của riêng `ownerId` (đã mua / đơn đang chờ).
 * `designId` là thiệp đang mua: đơn đang chờ của chính thiệp đó không tính, vì sẽ được dùng lại hoặc thay thế.
 */
export function countVoucherUse(orders, voucherId, ownerId, designId = null) {
  const use = { total: 0, settled: 0, held: 0 };
  for (const order of orders) {
    if (order.voucherId !== voucherId || order.status === 'closed_unpaid') continue;
    const own = order.ownerId === ownerId;
    if (own && order.status === 'pending' && order.designId === designId) continue;
    use.total++;
    if (own) use[order.status === 'paid' ? 'settled' : 'held']++;
  }
  return use;
}

export async function voucherUseSql(client, voucherId, ownerId, designId = null) {
  const [[row]] = await client.execute(`SELECT COUNT(*) AS total,
      COALESCE(SUM(owner_id=? AND status='paid'),0) AS settled, COALESCE(SUM(owner_id=? AND status<>'paid'),0) AS held
    FROM card_plan_orders WHERE voucher_id=? AND status<>'closed_unpaid' AND NOT (owner_id=? AND status='pending' AND design_id=?)`,
  [ownerId, ownerId, voucherId, ownerId, designId ?? '']);
  return { total: Number(row.total), settled: Number(row.settled), held: Number(row.held) };
}

/** Khoá hàng mã: gọi đầu giao dịch để các đơn cùng mã xếp hàng và lượt cuối không bị bán hai lần. */
export async function lockVoucherSql(tx, id) {
  const [[row]] = await tx.execute('SELECT * FROM card_plan_vouchers WHERE id=? FOR UPDATE', [id]);
  return voucherRow(row) ?? null;
}

const emptyUsage = () => ({ used: 0, paid: 0, orders: 0, revenueVnd: 0, discountVnd: 0 });

export class JsonVoucherStore {
  /** @param plans kho JSON của Gói thiệp: dùng chung tệp và hàng đợi ghi. */
  constructor(plans) { this.plans = plans; }
  async ready() { return true; }
  all() { return Object.values(this.plans.read().vouchers ?? {}); }
  async anyOpen(now) { return this.all().some(item => item.enabled && (!item.startsAt || item.startsAt <= now) && (!item.endsAt || item.endsAt > now)); }
  async byCode(code) { return this.all().find(item => item.code === code) ?? null; }
  async use(voucherId, ownerId, designId) { return countVoucherUse(Object.values(this.plans.read().orders), voucherId, ownerId, designId); }
  async list() {
    const orders = Object.values(this.plans.read().orders);
    return this.all().sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, LIST_LIMIT).map(voucher => {
      const usage = emptyUsage();
      for (const order of orders.filter(item => item.voucherId === voucher.id)) {
        usage.orders++;
        if (order.status !== 'closed_unpaid') usage.used++;
        if (order.status !== 'paid') continue;
        usage.paid++;
        usage.revenueVnd += order.amountVnd;
        usage.discountVnd += order.discountVnd ?? 0;
      }
      return { ...voucher, usage };
    });
  }
  async create(voucher) {
    return this.plans.change(state => {
      state.vouchers ??= {};
      if (Object.values(state.vouchers).some(item => item.code === voucher.code)) throw voucherError(409, 'duplicate');
      return state.vouchers[voucher.id] = voucher;
    });
  }
  async update(id, expectedRevision, changes) {
    return this.plans.change(state => {
      const voucher = this.#current(state, id, expectedRevision);
      const used = countVoucherUse(Object.values(state.orders), id).total;
      if (changes.quantity < used) throw voucherError(422, 'quantityUsed', { count: used });
      return Object.assign(voucher, changes, { revision: expectedRevision + 1 });
    });
  }
  async remove(id, expectedRevision) {
    return this.plans.change(state => {
      const voucher = this.#current(state, id, expectedRevision);
      if (Object.values(state.orders).some(order => order.voucherId === id)) throw voucherError(409, 'hasOrders');
      delete state.vouchers[id];
      return voucher;
    });
  }
  #current(state, id, expectedRevision) {
    const voucher = state.vouchers?.[id];
    if (!voucher) throw localizedError(404, 'errors.notFound');
    if (voucher.revision !== expectedRevision) throw stale();
    return voucher;
  }
}

export class MySqlVoucherStore {
  constructor(client) {
    this.client = client;
    this.migrated = false;
  }
  async ready() {
    if (!this.migrated) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', [VOUCHER_MIGRATION]);
      this.migrated = rows.length > 0;
    }
    return this.migrated;
  }
  async anyOpen(now) {
    const [rows] = await this.client.execute(`SELECT id FROM card_plan_vouchers WHERE enabled=1
      AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>?) LIMIT 1`, [mysqlDate(now), mysqlDate(now)]);
    return rows.length > 0;
  }
  async byCode(code) {
    const [[row]] = await this.client.execute('SELECT * FROM card_plan_vouchers WHERE code=?', [code]);
    return voucherRow(row) ?? null;
  }
  async use(voucherId, ownerId, designId) { return voucherUseSql(this.client, voucherId, ownerId, designId); }
  async list() {
    const [rows] = await this.client.execute(`SELECT v.*,COUNT(o.id) AS orders,COALESCE(SUM(o.status<>'closed_unpaid'),0) AS used,
        COALESCE(SUM(o.status='paid'),0) AS paid,COALESCE(SUM(IF(o.status='paid',o.amount_vnd,0)),0) AS revenue,
        COALESCE(SUM(IF(o.status='paid',o.discount_vnd,0)),0) AS discount
      FROM card_plan_vouchers v LEFT JOIN card_plan_orders o ON o.voucher_id=v.id
      GROUP BY v.id ORDER BY v.created_at DESC,v.id DESC LIMIT ${LIST_LIMIT}`);
    return rows.map(row => ({ ...voucherRow(row), usage: { used: Number(row.used), paid: Number(row.paid), orders: Number(row.orders),
      revenueVnd: Number(row.revenue), discountVnd: Number(row.discount) } }));
  }
  async create(voucher, record) {
    return this.client.withTransaction(async tx => {
      try {
        await tx.execute(`INSERT INTO card_plan_vouchers(id,code,percent,quantity,with_sale,enabled,starts_at,ends_at,revision,created_by,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, [voucher.id, voucher.code, voucher.percent, voucher.quantity, voucher.withSale, voucher.enabled,
          day(voucher.startsAt), day(voucher.endsAt), voucher.revision, voucher.createdBy, mysqlDate(voucher.createdAt), mysqlDate(voucher.updatedAt)]);
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') throw voucherError(409, 'duplicate');
        throw error;
      }
      await record?.(tx);
      return voucher;
    });
  }
  async update(id, expectedRevision, changes, record) {
    return this.client.withTransaction(async tx => {
      const voucher = await this.#current(tx, id, expectedRevision);
      const { total: used } = await voucherUseSql(tx, id, '');
      if (changes.quantity < used) throw voucherError(422, 'quantityUsed', { count: used });
      const next = { ...voucher, ...changes, revision: expectedRevision + 1 };
      await tx.execute('UPDATE card_plan_vouchers SET quantity=?,with_sale=?,enabled=?,starts_at=?,ends_at=?,revision=?,updated_at=? WHERE id=?',
        [next.quantity, next.withSale, next.enabled, day(next.startsAt), day(next.endsAt), next.revision, mysqlDate(next.updatedAt), id]);
      await record?.(tx);
      return next;
    });
  }
  async remove(id, expectedRevision, record) {
    return this.client.withTransaction(async tx => {
      const voucher = await this.#current(tx, id, expectedRevision);
      const [orders] = await tx.execute('SELECT id FROM card_plan_orders WHERE voucher_id=? LIMIT 1', [id]);
      if (orders.length) throw voucherError(409, 'hasOrders');
      await tx.execute('DELETE FROM card_plan_vouchers WHERE id=?', [id]);
      await record?.(tx);
      return voucher;
    });
  }
  async #current(tx, id, expectedRevision) {
    const voucher = await lockVoucherSql(tx, id);
    if (!voucher) throw localizedError(404, 'errors.notFound');
    if (voucher.revision !== expectedRevision) throw stale();
    return voucher;
  }
}
