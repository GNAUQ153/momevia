// Mã giảm giá Gói thiệp: người gửi kiểm tra và áp mã, Admin tạo, sửa, tắt và xoá mã.
import { randomUUID } from 'node:crypto';
import { CARD_PLAN_VOUCHER_LIMITS, normalizeVoucherCode } from '../../../web/js/shared/card-plan-voucher.js';
import { localizedError } from '../../shared/http.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { requireAdminAuditReason, requireAdminPermission } from '../admin-audit/index.mjs';
import { requireActiveVoucher, requireVoucherUse, voucherError, voucherStatus } from './voucher-policy.mjs';

const invalid = () => localizedError(422, 'errors.validation');
const createFields = ['code', 'percent', 'quantity', 'withSale', 'startsAt', 'endsAt'];
const updateFields = ['quantity', 'withSale', 'enabled', 'startsAt', 'endsAt'];

function requireFields(input, allowed, required = allowed) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !allowed.includes(key))
    || required.some(key => input[key] === undefined)) throw invalid();
  return input;
}

function wholeNumber(value, max) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw voucherError(422, 'settings');
  return value;
}

function flag(value) {
  if (typeof value !== 'boolean') throw invalid();
  return value;
}

// Giờ bắt đầu và kết thúc không bắt buộc: null là dùng ngay / không hết hạn.
function period({ startsAt, endsAt }) {
  const [start, end] = [startsAt, endsAt].map(value => {
    if (value === null) return null;
    const time = typeof value === 'string' && value.length <= 40 ? Date.parse(value) : NaN;
    if (!Number.isFinite(time) || time > Date.UTC(2100, 0)) throw voucherError(422, 'period');
    return new Date(time).toISOString();
  });
  if (end && start && end <= start) throw voucherError(422, 'period');
  return { startsAt: start, endsAt: end };
}

export class CardPlanVouchers {
  constructor({ store, adminAudit = null, now = Date.now }) {
    Object.assign(this, { store: store.vouchers, mode: store.mode, adminAudit, now });
    // Chặn dò mã: mỗi tài khoản thử tối đa 20 lượt trong 10 phút, tính cả lượt gửi đơn kèm mã.
    this.attempts = new RateLimiter({ limit: 20, windowMs: 600_000, now });
  }
  close() { this.attempts.close(); }
  timestamp() { return new Date(this.now()).toISOString(); }

  /** Có mã nào đang phát hành không: không có thì hộp thoại mua gói ẩn ô nhập mã. */
  async offered() { return (await this.store.ready()) && this.store.anyOpen(this.timestamp()); }

  /** Mã hợp lệ cho người mua này ở thiệp này; lỗi nêu rõ lý do để hiển thị cạnh ô nhập. */
  async resolve(user, designId, value, onSale) {
    if (!this.attempts.consume(user.sub)) throw localizedError(429, 'errors.rateLimit');
    const code = normalizeVoucherCode(value);
    const voucher = code && await this.store.ready() ? await this.store.byCode(code) : null;
    requireActiveVoucher(voucher, this.timestamp(), onSale);
    requireVoucherUse(voucher, await this.store.use(voucher.id, user.sub, designId));
    return voucher;
  }

  async adminList(actor) {
    requireAdminPermission(actor, 'finance');
    const now = this.timestamp();
    const available = await this.store.ready();
    const vouchers = available ? await this.store.list() : [];
    return { now, available, limits: { maxQuantity: CARD_PLAN_VOUCHER_LIMITS.maxQuantity },
      vouchers: vouchers.map(({ createdBy: _createdBy, ...voucher }) => ({ ...voucher, status: voucherStatus(voucher, voucher.usage.used, now) })) };
  }

  async change(actor, input) {
    requireAdminPermission(actor, 'finance');
    requireFields(input, ['action', 'id', 'voucher', 'expectedRevision', 'reason'], ['action', 'reason']);
    const reason = requireAdminAuditReason(input.reason);
    if (!['create', 'update', 'delete'].includes(input.action)) throw invalid();
    if (!(await this.store.ready())) throw localizedError(503, 'cardPlan.error.migration');
    if (input.action === 'create') await this.#create(actor, input.voucher, reason);
    else {
      if (typeof input.id !== 'string' || !Number.isSafeInteger(input.expectedRevision)) throw invalid();
      await (input.action === 'update' ? this.#update(actor, input, reason) : this.#remove(actor, input, reason));
    }
    return this.adminList(actor);
  }

  async #create(actor, value, reason) {
    requireFields(value, createFields);
    const now = this.timestamp();
    const code = normalizeVoucherCode(value.code);
    if (!code) throw voucherError(422, 'code');
    const voucher = { id: randomUUID(), code, percent: wholeNumber(value.percent, 100),
      quantity: wholeNumber(value.quantity, CARD_PLAN_VOUCHER_LIMITS.maxQuantity), withSale: flag(value.withSale), enabled: true,
      ...period(value), revision: 1, createdBy: actor.sub, createdAt: now, updatedAt: now };
    if (voucher.endsAt && voucher.endsAt <= now) throw voucherError(422, 'period');
    await this.#record({ actor, action: 'card_plan.voucher_created', targetId: voucher.id, reason, before: null,
      after: { status: 'enabled', revision: 1 } }, record => this.store.create(voucher, record));
  }

  // Mã và phần trăm giảm cố định sau khi tạo: mã đã phát cho khách phải giữ đúng lời hứa. Muốn đổi thì tắt mã và tạo mã mới.
  async #update(actor, { id, voucher, expectedRevision }, reason) {
    requireFields(voucher, updateFields);
    const changes = { quantity: wholeNumber(voucher.quantity, CARD_PLAN_VOUCHER_LIMITS.maxQuantity), withSale: flag(voucher.withSale),
      enabled: flag(voucher.enabled), ...period(voucher), updatedAt: this.timestamp() };
    await this.#record({ actor, action: 'card_plan.voucher_updated', targetId: id, reason, before: { revision: expectedRevision },
      after: { status: changes.enabled ? 'enabled' : 'disabled', revision: expectedRevision + 1 } },
    record => this.store.update(id, expectedRevision, changes, record));
  }

  async #remove(actor, { id, expectedRevision }, reason) {
    await this.#record({ actor, action: 'card_plan.voucher_deleted', targetId: id, reason, before: { revision: expectedRevision },
      after: { status: 'retired' } }, record => this.store.remove(id, expectedRevision, record));
  }

  // MySQL ghi nhật ký quản trị trong cùng giao dịch với thay đổi; JSON ghi ngay sau đó.
  async #record({ targetId, ...details }, work) {
    const event = { ...details, targetType: 'card_plan', targetId: 'voucher:' + targetId };
    const record = this.mode === 'mysql' && this.adminAudit?.storage().mode === 'mysql'
      ? tx => this.adminAudit.record(event, { connection: tx }) : null;
    await work(record);
    if (!record) await this.adminAudit?.record(event).catch(() => {});
  }
}
