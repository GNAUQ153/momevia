import { MySqlClient } from '../../infrastructure/mysql/client.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { sqlStudioPage, studioSearchSql } from '../../shared/studio-page.mjs';
import { localizedError } from '../../shared/http.mjs';
import { privacyTopics } from '../../../web/js/shared/privacy-requests.js';

const workColumns = `id, code, report_kind AS reportKind, name, topic, status, created_at AS createdAt,
  assigned_to AS assignedTo, workflow_version AS workflowRevision, workflow_updated_at AS updatedAt`;
const detailColumns = `${workColumns}, COALESCE(user_id, legacy_user_id) AS userId, email, message,
  report_target AS reportTarget, resolution`;
const asWorkItem = row => ({ ...row, workflowRevision: Number(row.workflowRevision),
  createdAt: mysqlTimestampToIso(row.createdAt), updatedAt: row.updatedAt ? mysqlTimestampToIso(row.updatedAt) : null });
const asEvent = row => typeof row.event === 'string' ? JSON.parse(row.event) : row.event;
const privacyPlaceholders = privacyTopics.map(() => '?').join(', ');
const isPrivacy = `BINARY topic IN (${privacyPlaceholders})`;
const isNotPrivacy = `BINARY topic NOT IN (${privacyPlaceholders})`;

const scheduleColumns = `id, ticket_id AS ticketId, admin_id AS adminId, body, mode, locale, send_at AS sendAt,
  state, revision, failure, message_id AS messageId, created_at AS createdAt, updated_at AS updatedAt`;
const asSchedule = row => row && ({ ...row, revision: Number(row.revision), sendAt: mysqlTimestampToIso(row.sendAt),
  createdAt: mysqlTimestampToIso(row.createdAt), updatedAt: mysqlTimestampToIso(row.updatedAt) });
const scheduleExists = () => localizedError(409, 'errors.support.scheduleExists');

// Ghi một lượt trả lời trong transaction đang khoá đơn: dùng chung cho trả lời ngay và phản hồi hẹn giờ.
async function insertTurn(tx, id, { patch, message, historyEvent, event }, record) {
  const at = mysqlDate(patch.updatedAt);
  await tx.execute('UPDATE support_requests SET workflow_version=?, workflow_updated_at=? WHERE id=?',
    [patch.workflowRevision, at, id]);
  await tx.execute('INSERT INTO support_messages (id,ticket_id,revision,author,body,created_at,delivery) VALUES (?,?,?,?,?,?,?)',
    [message.id, id, message.revision, message.author, message.body, at, message.delivery]);
  if (historyEvent) {
    await tx.execute('INSERT INTO support_workflow_events (id,ticket_id,workflow_version,created_at,event) VALUES (?,?,?,?,?)',
      [historyEvent.id, id, patch.workflowRevision, at, JSON.stringify(historyEvent)]);
    if (record) await record(event, tx);
  }
  return message;
}

export class MySqlSupportRepository {
  constructor(client = new MySqlClient()) { this.client = client; }

  async settingsAvailable() {
    if (!this.hasSettings) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', ['048_support_phone_settings']);
      this.hasSettings = rows.length > 0;
    }
    return this.hasSettings;
  }

  async receiptSettings() {
    if (!await this.settingsAvailable()) return null;
    const [[row]] = await this.client.execute('SELECT automatic_receipts, revision FROM support_mail_settings WHERE id=1');
    return row ? { automaticReceipts: Number(row.automatic_receipts) === 1, revision: Number(row.revision) } : null;
  }

  async saveReceiptSettings(automaticReceipts, expectedRevision, actorId) {
    if (!await this.settingsAvailable()) throw localizedError(503, 'errors.support.settingsMigration');
    const [result] = await this.client.execute(`UPDATE support_mail_settings SET automatic_receipts=?,
      revision=revision+1, updated_by=?, updated_at=UTC_TIMESTAMP(3) WHERE id=1 AND revision=?`,
    [automaticReceipts, actorId, expectedRevision]);
    if (result.affectedRows !== 1) throw localizedError(409, 'errors.support.settingsStale');
    return { automaticReceipts, revision: expectedRevision + 1 };
  }

  async confirmationAvailable() {
    if (!this.hasConfirmation) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', ['047_support_contact_confirmation']);
      this.hasConfirmation = rows.length > 0;
    }
    return this.hasConfirmation;
  }

  async contextAvailable() {
    if (!this.hasContext) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', ['046_support_context']);
      this.hasContext = rows.length > 0;
    }
    return this.hasContext;
  }

  async context(id, { includePhone = false } = {}) {
    if (!await this.contextAvailable()) return null;
    const phone = includePhone && await this.settingsAvailable() ? ', phone' : '';
    const [[row]] = await this.client.execute(`SELECT order_code AS orderCode, gift_path AS giftPath,
      photo_type AS photoType, photo${phone} FROM support_context WHERE ticket_id=?`, [id]);
    return row;
  }

  async messagesAvailable() {
    if (!this.hasMessages) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', ['045_support_messages']);
      this.hasMessages = rows.length > 0;
    }
    return this.hasMessages;
  }

  async inbox(userId, page) {
    const [rows] = await this.client.execute(`SELECT ${workColumns} FROM support_requests
      WHERE user_id=? OR (user_id IS NULL AND legacy_user_id=?)
      ORDER BY COALESCE(workflow_updated_at,created_at) DESC, id DESC LIMIT 11 OFFSET ?`, [userId, userId, (page - 1) * 10]);
    return rows.map(asWorkItem);
  }

  async guestTicket(code) {
    const [[row]] = await this.client.execute(`SELECT id, email, code, topic FROM support_requests
      WHERE user_id IS NULL AND legacy_user_id IS NULL AND code=?`, [code]);
    return row;
  }

  async messages(id, revision) {
    const [rows] = await this.client.execute(`SELECT id, revision, author, body, created_at AS createdAt, delivery
      FROM support_messages WHERE ticket_id=? AND revision<=? ORDER BY revision`, [id, revision]);
    return rows.map(row => ({ ...row, createdAt: mysqlTimestampToIso(row.createdAt) }));
  }

  async appendMessage(id, build, record) {
    return this.client.withTransaction(async tx => {
      const [[row]] = await tx.execute(`SELECT ${detailColumns} FROM support_requests WHERE id=? FOR UPDATE`, [id]);
      if (!row) return null;
      return insertTurn(tx, id, build(asWorkItem(row)), record);
    });
  }

  async scheduleAvailable() {
    if (!this.hasSchedule) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', ['049_support_scheduled_replies']);
      this.hasSchedule = rows.length > 0;
    }
    return this.hasSchedule;
  }

  // Phản hồi đang chờ gửi hoặc gửi lỗi của một đơn; bản đã gửi nằm trong support_messages.
  async scheduledReplies(id) {
    const [rows] = await this.client.execute(`SELECT ${scheduleColumns} FROM support_scheduled_replies
      WHERE ticket_id=? AND state IN ('scheduled','failed') ORDER BY send_at, id`, [id]);
    return rows.map(asSchedule);
  }

  async scheduledQueue() {
    const [rows] = await this.client.execute(`SELECT s.id, s.ticket_id AS ticketId, s.admin_id AS adminId, s.mode,
      s.send_at AS sendAt, s.state, s.failure, s.revision, s.created_at AS createdAt, s.updated_at AS updatedAt,
      r.code, r.topic, r.report_kind AS reportKind
      FROM support_scheduled_replies s JOIN support_requests r ON r.id=s.ticket_id
      WHERE s.state IN ('scheduled','failed') ORDER BY s.send_at, s.id LIMIT 200`);
    return rows.map(asSchedule);
  }

  // build(ticket, schedule) trả về { schedule, created, event }; schedule là bản ghi đầy đủ sau khi đổi.
  async changeSchedule(id, scheduleId, build, record) {
    try {
      return await this.client.withTransaction(async tx => {
        const [[row]] = await tx.execute(`SELECT ${detailColumns} FROM support_requests WHERE id=? FOR UPDATE`, [id]);
        if (!row) return null;
        const [[current]] = await tx.execute(scheduleId
          ? `SELECT ${scheduleColumns} FROM support_scheduled_replies WHERE id=? AND ticket_id=? FOR UPDATE`
          : `SELECT ${scheduleColumns} FROM support_scheduled_replies WHERE ticket_id=? AND state='scheduled' FOR UPDATE`,
        scheduleId ? [scheduleId, id] : [id]);
        const { schedule, created, event } = build(asWorkItem(row), asSchedule(current));
        if (created) {
          await tx.execute(`INSERT INTO support_scheduled_replies
            (id,ticket_id,admin_id,body,mode,locale,send_at,state,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          [schedule.id, id, schedule.adminId, schedule.body, schedule.mode, schedule.locale, mysqlDate(schedule.sendAt),
            schedule.state, schedule.revision, mysqlDate(schedule.createdAt), mysqlDate(schedule.updatedAt)]);
        } else {
          await tx.execute(`UPDATE support_scheduled_replies SET body=?, mode=?, locale=?, send_at=?, state=?,
            revision=?, updated_at=? WHERE id=?`, [schedule.body, schedule.mode, schedule.locale, mysqlDate(schedule.sendAt),
            schedule.state, schedule.revision, mysqlDate(schedule.updatedAt), schedule.id]);
        }
        if (record && event) await record(event, tx);
        return schedule;
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') throw scheduleExists();
      throw error;
    }
  }

  async dueSchedules(at, limit) {
    const [rows] = await this.client.execute(`SELECT id FROM support_scheduled_replies
      WHERE state='scheduled' AND send_at<=? ORDER BY send_at, id LIMIT ${Math.max(1, Math.min(100, Number(limit) || 1))}`,
    [mysqlDate(at)]);
    return rows.map(row => row.id);
  }

  // Đăng phản hồi đến giờ: tin nhắn và trạng thái 'sent' cùng một transaction nên mỗi phản hồi chỉ đăng một lần.
  async publishSchedule(scheduleId, build, record) {
    const [[pointer]] = await this.client.execute('SELECT ticket_id AS ticketId FROM support_scheduled_replies WHERE id=?', [scheduleId]);
    if (!pointer) return null;
    return this.client.withTransaction(async tx => {
      const [[row]] = await tx.execute(`SELECT ${detailColumns} FROM support_requests WHERE id=? FOR UPDATE`, [pointer.ticketId]);
      const [[current]] = await tx.execute(`SELECT ${scheduleColumns} FROM support_scheduled_replies WHERE id=? FOR UPDATE`, [scheduleId]);
      if (!row || current?.state !== 'scheduled') return null;
      const turn = await build(asWorkItem(row), asSchedule(current), tx);
      if (!turn) return null;
      const message = await insertTurn(tx, pointer.ticketId, turn, record);
      await tx.execute(`UPDATE support_scheduled_replies SET state='sent', message_id=?, revision=revision+1, updated_at=?
        WHERE id=?`, [message.id, mysqlDate(turn.patch.updatedAt), scheduleId]);
      return { message, schedule: asSchedule(current) };
    });
  }

  async failSchedule(scheduleId, failure, at) {
    await this.client.execute(`UPDATE support_scheduled_replies SET state='failed', failure=?, revision=revision+1, updated_at=?
      WHERE id=? AND state='scheduled'`, [failure, mysqlDate(at), scheduleId]);
  }

  async setDelivery(id, messageId, delivery) {
    await this.client.execute('UPDATE support_messages SET delivery=? WHERE ticket_id=? AND id=?', [delivery, id, messageId]);
  }

  async overview() {
    const [[row]] = await this.client.execute(`SELECT COUNT(*) AS total,
      COUNT(CASE WHEN status='new' AND ${isPrivacy} THEN 1 END) AS privacy,
      COUNT(CASE WHEN status='new' AND ${isNotPrivacy} AND report_kind IS NOT NULL THEN 1 END) AS reports,
      COUNT(CASE WHEN status='new' AND ${isNotPrivacy} AND report_kind IS NULL THEN 1 END) AS support
      FROM support_requests`, [...privacyTopics, ...privacyTopics, ...privacyTopics]);
    return { total: Number(row.total), queues: { support: Number(row.support), privacy: Number(row.privacy), reports: Number(row.reports) } };
  }

  async all() {
    const [rows] = await this.client.execute(`
      SELECT id, code, COALESCE(user_id, legacy_user_id) AS userId,
             name, email, topic, message, status, created_at AS createdAt,
             report_kind AS reportKind, report_target AS reportTarget, assigned_to AS assignedTo, resolution
      FROM support_requests
      ORDER BY created_at DESC
    `);
    return rows.map(row => ({ ...row, createdAt: mysqlTimestampToIso(row.createdAt) }));
  }

  async workflowAvailable() {
    if (!this.hasWorkflow) {
      const [rows] = await this.client.execute('SELECT version FROM schema_migrations WHERE version=?', ['028_support_workflow']);
      this.hasWorkflow = rows.length > 0;
    }
    return this.hasWorkflow;
  }

  async workItems(query) {
    const { category, status, assignment, assignedTo, from, to } = query;
    const categoryClause = {
      support: `${isNotPrivacy} AND report_kind IS NULL`,
      privacy: isPrivacy,
      reports: `${isNotPrivacy} AND report_kind IS NOT NULL`,
    }[category];
    const conditions = [categoryClause];
    const values = [...privacyTopics];
    if (status) {
      conditions.push('status=?');
      values.push(status);
    }
    if (assignment === 'unassigned') conditions.push("(assigned_to IS NULL OR assigned_to='')");
    if (assignment === 'me') {
      conditions.push('assigned_to=?');
      values.push(assignedTo);
    }
    if (from) {
      conditions.push('created_at>=?');
      values.push(mysqlDate(from));
    }
    if (to) {
      conditions.push('created_at<=?');
      values.push(mysqlDate(to));
    }
    const search = studioSearchSql(query.terms, "CONCAT_WS(' ', code, name, email, topic)");
    const withMessages = await this.messagesAvailable();
    const latest = 'FROM support_messages m WHERE m.ticket_id=support_requests.id ORDER BY m.revision DESC LIMIT 1';
    const result = await sqlStudioPage(this.client, {
      page: query.page, select: withMessages ? workColumns + `, (SELECT m.author ${latest}) AS lastAuthor` : workColumns,
      scope: 'FROM support_requests WHERE ' + conditions.join(' AND ') + search.clause,
      values: [...values, ...search.values],
      order: withMessages ? `COALESCE((SELECT m.created_at ${latest}), created_at) DESC, id DESC` : 'created_at DESC, id DESC',
    });
    return { items: result.items.map(asWorkItem), pagination: result.pagination };
  }

  async workItem(id) {
    const confirmation = await this.confirmationAvailable() ? ', contact_confirmed AS contactConfirmed' : '';
    const [[row]] = await this.client.execute(`SELECT ${detailColumns}${confirmation} FROM support_requests WHERE id=?`, [id]);
    return row ? asWorkItem(row) : null;
  }

  async workHistory(id, revision) {
    const [rows] = await this.client.execute('SELECT event FROM support_workflow_events WHERE ticket_id=? AND workflow_version<=? ORDER BY workflow_version DESC LIMIT 100', [id, revision]);
    return rows.map(asEvent);
  }

  async transitionWorkflow(id, apply, { record, validateAssignee } = {}) {
    return this.client.withTransaction(async tx => {
      const [[row]] = await tx.execute(`SELECT ${detailColumns} FROM support_requests WHERE id=? FOR UPDATE`, [id]);
      if (!row) return null;
      const ticket = asWorkItem(row);
      const { patch, event, historyEvent } = apply(ticket);
      if (validateAssignee && !await validateAssignee(tx)) throw localizedError(422, 'errors.validation');
      await tx.execute(`UPDATE support_requests
        SET status=?, assigned_to=?, resolution=?, workflow_version=?, workflow_updated_at=?
        WHERE id=?`, [patch.status, patch.assignedTo, patch.resolution, patch.workflowRevision, mysqlDate(patch.updatedAt), id]);
      await tx.execute('INSERT INTO support_workflow_events (id,ticket_id,workflow_version,created_at,event) VALUES (?,?,?,?,?)',
        [historyEvent.id, id, patch.workflowRevision, mysqlDate(patch.updatedAt), JSON.stringify(historyEvent)]);
      if (record) await record(event, tx);
      return { ...ticket, ...patch };
    });
  }

  async auditEvents() {
    if (!await this.workflowAvailable()) return [];
    const [rows] = await this.client.execute('SELECT event FROM support_workflow_events');
    return rows.map(asEvent);
  }

  async findPrivacyRequests(userId, topic, limit) {
    const [rows] = await this.client.execute(`SELECT code, status, created_at AS createdAt,
      COALESCE(user_id, legacy_user_id) AS userId, topic
      FROM support_requests
      WHERE (user_id = ? OR (user_id IS NULL AND legacy_user_id = ?)) AND topic = ?
      ORDER BY created_at DESC, code DESC LIMIT ?`, [userId, userId, topic, limit]);
    return rows.map(row => ({ ...row, createdAt: mysqlTimestampToIso(row.createdAt) }));
  }

  async insert(ticket) {
    // Identity on MySQL: enforce the actual user FK. Legacy JSON: keep the ID
    // in the bridge column rather than inventing a user row.
    const identityMysql = process.env.IDENTITY_STORAGE === 'mysql';
    const utcDate = ticket.createdAt.replace('T', ' ').replace('Z', '');
    const values = identityMysql ? '?, ?, ?, NULL, ?, ?, ?, ?, ?, ?' : '?, ?, NULL, ?, ?, ?, ?, ?, ?, ?';
    const reportColumns = ticket.reportKind ? ', report_kind, report_target' : '';
    const reportParameters = ticket.reportKind ? ', ?, ?' : '';
    const saveConfirmation = ticket.contactConfirmed && await this.confirmationAvailable();
    const insertRequest = client => client.execute(`
      INSERT INTO support_requests
        (id, code, user_id, legacy_user_id, name, email, topic, message, status, created_at${reportColumns}${saveConfirmation ? ', contact_confirmed' : ''})
      VALUES (${values}${reportParameters}${saveConfirmation ? ', TRUE' : ''})
    `, [ticket.id, ticket.code, ticket.userId, ticket.name,
      ticket.email, ticket.topic, ticket.message, ticket.status, utcDate,
      ...(ticket.reportKind ? [ticket.reportKind, ticket.reportTarget] : [])]);
    if (!ticket.context) await insertRequest(this.client);
    else {
      if (!await this.contextAvailable()) throw localizedError(503, 'errors.unavailable');
      const { orderCode, giftPath, photoType, photo, phone } = ticket.context;
      if (phone && !await this.settingsAvailable()) throw localizedError(503, 'errors.support.settingsMigration');
      await this.client.withTransaction(async tx => {
        await insertRequest(tx);
        await tx.execute(`INSERT INTO support_context (ticket_id,order_code,gift_path,photo_type,photo${phone ? ',phone' : ''})
          VALUES (?,?,?,?,?${phone ? ',?' : ''})`,
        [ticket.id, orderCode || null, giftPath || null, photoType || null, photo ? Buffer.from(photo, 'base64') : null,
          ...(phone ? [phone] : [])]);
      });
    }
    return ticket;
  }

  async updateRequest(id, patch, expected) {
    const [result] = await this.client.execute(`UPDATE support_requests SET status=?, assigned_to=?, resolution=?
      WHERE id=? AND status=? AND assigned_to <=> ?`,
    [patch.status, patch.assignedTo, patch.resolution, id, expected.status, expected.assignedTo || null]);
    return result.affectedRows === 1;
  }
  async updateReport(id, patch, expected) { return this.updateRequest(id, patch, expected); }

  async close() { await this.client.close(); }
}
