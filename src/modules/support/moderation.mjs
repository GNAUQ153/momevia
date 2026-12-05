import { MySqlClient } from '../../infrastructure/mysql/client.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { localizedError } from '../../shared/http.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { JsonRepository } from '../../shared/storage.mjs';
import { createAdminAuditEvent, requireAdminAuditReason, requireAdminPermission } from '../admin-audit/index.mjs';

const migration = '029_gift_moderation';
const giftStatuses = new Set(['active', 'expired', 'revoked']);
const initial = id => ({ id, status: 'active', revision: 0, changedAt: null });
const publicState = ({ id, status, revision, changedAt }) => ({ giftId: id, status, revision, changedAt });
const eventPayload = value => typeof value === 'string' ? JSON.parse(value) : value;
const stale = () => localizedError(409, 'errors.support.stale');
const unavailable = () => Object.assign(localizedError(503, 'errors.unavailable'), { code: 'GIFT_MODERATION_UNAVAILABLE' });
const giftNotFound = () => localizedError(404, 'errors.gift.notFound');

class JsonModerationRepository {
  constructor(filepath) { this.repository = new JsonRepository(filepath); }
  async state(id) { return this.repository.get(id) ?? initial(id); }
  async history(id, revision) {
    const events = this.repository.get(id)?.events || [];
    return events.filter(event => event.after.revision <= revision).slice(-100).reverse();
  }
  async transition(id, apply) {
    const previous = this.repository.get(id);
    const { state, historyEvent, ticketId } = apply(previous ?? initial(id));
    const item = { ...state, events: [...(previous?.events ?? []), { ...historyEvent, ticketId }] };
    if (previous) this.repository.update(id, item);
    else this.repository.insert(item);
    return state;
  }
  async auditEvents() { return this.repository.all().flatMap(item => item.events || []); }
}

class MySqlModerationRepository {
  constructor(client) { this.client = client; }
  async available() {
    if (!this.hasModeration) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', [migration]);
      this.hasModeration = rows.length > 0;
    }
    return this.hasModeration;
  }
  async readState(source, id, lock = false) {
    const [[row]] = await source.execute('SELECT status, revision, changed_at FROM gift_moderation WHERE gift_id=?'
      + (lock ? ' FOR UPDATE' : ''), [id]);
    return row ? { id, status: row.status, revision: Number(row.revision), changedAt: mysqlTimestampToIso(row.changed_at) } : initial(id);
  }
  async state(id) { return this.readState(this.client, id); }
  async history(id, revision) {
    const [rows] = await this.client.execute('SELECT event, ticket_id FROM gift_moderation_events WHERE gift_id=? AND revision<=? ORDER BY revision DESC LIMIT 100', [id, revision]);
    return rows.map(row => ({ ...eventPayload(row.event), ticketId: row.ticket_id }));
  }
  async transition(id, apply, record) {
    return this.client.withTransaction(async tx => {
      const [gifts] = await tx.execute('SELECT id FROM gifts WHERE id=? FOR UPDATE', [id]);
      if (!gifts.length) throw giftNotFound();
      const { state, event, historyEvent, ticketId } = apply(await this.readState(tx, id, true));
      const changed = mysqlDate(state.changedAt);
      await tx.execute(`INSERT INTO gift_moderation (gift_id,status,revision,changed_at) VALUES (?,?,?,?) AS next_state
        ON DUPLICATE KEY UPDATE status=next_state.status,revision=next_state.revision,changed_at=next_state.changed_at`,
      [id, state.status, state.revision, changed]);
      await tx.execute('INSERT INTO gift_moderation_events (id,gift_id,ticket_id,revision,event) VALUES (?,?,?,?,?)',
        [historyEvent.id, id, ticketId, state.revision, JSON.stringify(historyEvent)]);
      if (record) await record(event, tx);
      return state;
    });
  }
  async auditEvents() {
    if (!await this.available()) return [];
    const [rows] = await this.client.execute('SELECT event FROM gift_moderation_events');
    return rows.map(row => eventPayload(row.event));
  }
}

export function createModerationService({
  supportRepository, adminAudit, lookupModerationGift, mysqlClient, mode = 'json',
  filepath = dataPath('support', 'gift-moderation.json'),
} = {}) {
  if (!['mysql', 'json'].includes(mode)) throw new TypeError('Invalid moderation storage');
  const ownedClient = mode === 'mysql' && !mysqlClient ? new MySqlClient() : null;
  const repository = mode === 'mysql'
    ? new MySqlModerationRepository(mysqlClient ?? ownedClient)
    : new JsonModerationRepository(filepath);
  const available = () => repository.available?.() ?? true;

  async function target(actor, ticketId) {
    requireAdminPermission(actor, 'moderation');
    if (!lookupModerationGift || !await available() || (supportRepository.workflowAvailable && !await supportRepository.workflowAvailable()))
      throw unavailable();
    const ticket = await supportRepository.workItem(ticketId);
    if (!ticket) throw localizedError(404, 'errors.support.notFound');
    if (ticket.reportKind !== 'gift' || typeof ticket.reportTarget !== 'string')
      throw localizedError(422, 'errors.support.report');
    const gift = await lookupModerationGift(ticket.reportTarget);
    if (!gift) throw giftNotFound();
    return { id: ticket.reportTarget, giftStatus: giftStatuses.has(gift.giftStatus) ? gift.giftStatus : null };
  }

  return {
    async blocked(id) { return await available() && (await repository.state(id)).status === 'blocked'; },
    async info(actor, ticketId) {
      const { id, giftStatus } = await target(actor, ticketId);
      const state = await repository.state(id);
      return { ...publicState(state), giftStatus, history: await repository.history(id, state.revision) };
    },
    async state(id) { return await available() ? publicState(await repository.state(id)) : null; },
    // Màn Thiệp đã gửi chặn hoặc khôi phục link trực tiếp, không gắn hồ sơ báo cáo.
    async transitionGift(actor, giftId, data) {
      requireAdminPermission(actor, 'moderation');
      if (!lookupModerationGift || !await available()) throw unavailable();
      if (typeof giftId !== 'string' || !/^[0-9a-f-]{36}$/i.test(giftId) || !await lookupModerationGift(giftId)) throw giftNotFound();
      return this.transition(actor, null, data, giftId);
    },
    async transition(actor, ticketId, data, directGiftId) {
      const { id } = directGiftId ? { id: directGiftId } : await target(actor, ticketId);
      if (!data || typeof data !== 'object' || Array.isArray(data)
        || Object.keys(data).some(key => !['action', 'expectedRevision', 'reason'].includes(key))
        || !['block', 'restore'].includes(data.action)
        || !Number.isSafeInteger(data.expectedRevision) || data.expectedRevision < 0)
        throw localizedError(400, 'errors.validation');
      const reason = requireAdminAuditReason(data.reason);
      const status = data.action === 'block' ? 'blocked' : 'active';
      const record = adminAudit?.storage().mode === 'mysql'
        ? (event, connection) => adminAudit.record(event, { connection }) : undefined;
      const current = await repository.transition(id, previous => {
        if (previous.revision !== data.expectedRevision || previous.status === status || previous.revision === 4_294_967_295)
          throw stale();
        const revision = previous.revision + 1;
        const event = {
          actor, action: status === 'blocked' ? 'gift.moderation_blocked' : 'gift.moderation_restored',
          targetType: 'gift', targetId: id, reason,
          before: { moderationStatus: previous.status, revision: previous.revision },
          after: { moderationStatus: status, revision },
        };
        const historyEvent = createAdminAuditEvent(event);
        return { state: { id, status, revision, changedAt: historyEvent.at }, historyEvent, event, ticketId };
      }, record);
      return publicState(current);
    },
    async auditEvents() { return repository.auditEvents(); },
    async close() { await ownedClient?.close(); },
  };
}
