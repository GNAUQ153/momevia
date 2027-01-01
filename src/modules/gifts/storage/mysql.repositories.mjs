import { MySqlClient } from '../../../infrastructure/mysql/client.mjs';
import { localizedError } from '../../../shared/http.mjs';
import { readerRevision } from '../publication/reader-validator.mjs';
import { sqlStudioPage, studioSearchSql } from '../../../shared/studio-page.mjs';
import { mysqlDate, mysqlTimestampToIso as iso } from '../../../infrastructure/mysql/datetime.mjs';
import { checkFirstReply, checkReplyReplay, checkReplySubmissionScope, oneReplyPerRecipient } from '../responses/replies.mjs';

// Includes access settings, the snapshot and roster (payload), plus every authoritative
// column that asGift overlays. Compute on read so existing rows and all writers participate.
const readerRevisionSql = `SHA2(JSON_ARRAY(g.id,g.slug,g.user_id,g.template_id,g.recipient_name,
  g.sender_name,g.message,g.image_file,g.reply_count,g.created_at,g.expires_at,g.design_version_id,SHA2(g.payload,256)),256)`;

function asGift(row) {
  if (!row) return null;
  const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : (row.payload || {});
  return { ...payload, id: row.id, slug: row.slug, userId: row.user_id,
    templateId: row.template_id, recipientName: row.recipient_name, senderName: row.sender_name,
    message: row.message, imageFile: row.image_file, replyCount: Number(row.reply_count),
    createdAt: iso(row.created_at), expiresAt: iso(row.expires_at), unreadCount: Number(row.unread_count ?? 0) };
}
export function asReply(row) {
  return { id: row.id, giftId: row.gift_id, name: row.name,
    recipientId: row.recipient_id || undefined, cardName: row.card_name || undefined,
    message: row.message, createdAt: iso(row.created_at), readStatus: row.read_status,
    ...(row.edit_key_hash ? { editKeyHash: row.edit_key_hash, originalMessageHash: row.original_message_hash,
      editRevision: Number(row.edit_revision) } : {}) };
}

async function lockedReplyGift(tx, giftId) {
  const [rows] = await tx.execute('SELECT expires_at,payload FROM gifts WHERE id=? FOR UPDATE', [giftId]);
  if (!rows.length) throw localizedError(404, 'errors.gift.notFound');
  const { expires_at, payload } = rows[0];
  return { ...(typeof payload === 'string' ? JSON.parse(payload) : payload), id: giftId, expiresAt: iso(expires_at) };
}

export class MySqlGiftsRepository {
  constructor(client = new MySqlClient()) { this.client = client; }
  async get(id) {
    const [rows] = await this.client.execute('SELECT * FROM gifts WHERE id=? LIMIT 1', [id]);
    return asGift(rows[0]);
  }
  async mutateGift(giftId, update) {
    return this.client.withTransaction(async tx => {
      const [rows] = await tx.execute('SELECT * FROM gifts WHERE id=? FOR UPDATE', [giftId]);
      if (!rows.length) throw localizedError(404, 'errors.gift.notFound');
      const gift = asGift(rows[0]);
      const previousExpiry = gift.expiresAt;
      const result = await update(gift, tx);
      // Hạn trong cột SQL là nguồn đọc chính; ghi cùng payload trong transaction.
      if (gift.expiresAt !== previousExpiry) {
        await tx.execute('UPDATE gifts SET expires_at=?,payload=? WHERE id=?', [mysqlDate(gift.expiresAt), JSON.stringify(gift), giftId]);
      } else await tx.execute('UPDATE gifts SET payload=? WHERE id=?', [JSON.stringify(gift), giftId]);
      return result;
    });
  }
  async getBySlug(slug, { includeInboxCounts = true, withReaderRevision = false } = {}) {
    const select = includeInboxCounts
      ? "g.*, (SELECT COUNT(*) FROM gift_replies r WHERE r.gift_id=g.id AND r.read_status='unread') AS unread_count"
      : 'g.*';
    const stamp = withReaderRevision ? ', ' + readerRevisionSql + ' AS reader_revision' : '';
    const [rows] = await this.client.execute(`SELECT ${select}${stamp} FROM gifts g WHERE g.slug=? LIMIT 1`, [slug]);
    const gift = asGift(rows[0]);
    if (gift && withReaderRevision) gift[readerRevision] = rows[0].reader_revision;
    return gift;
  }
  async readerState(slug, recipientId) {
    const count = recipientId ? ', (SELECT COUNT(*) FROM gift_replies WHERE gift_id=g.id AND recipient_id=?) AS own_count' : '';
    const [[row]] = await this.client.execute(`SELECT g.id, ${readerRevisionSql} AS revision${count}
      FROM gifts g WHERE g.slug=? LIMIT 1`, recipientId ? [recipientId,slug] : [slug]);
    return row && { id: row.id, revision: row.revision, ownCount: recipientId ? Number(row.own_count) : undefined };
  }
  // Không gian của tôi chỉ liệt kê thiệp Card Studio; quà cũ (từ mẫu/Canvas cũ) đã gỡ.
  async allForUser(userId) {
    const [rows] = await this.client.execute(`SELECT g.*, (SELECT COUNT(*) FROM gift_replies r WHERE r.gift_id=g.id AND r.read_status='unread') AS unread_count
      FROM gifts g WHERE g.user_id=? AND EXISTS (SELECT 1 FROM design_versions v WHERE v.id=g.design_version_id AND JSON_CONTAINS_PATH(v.document,'one','$.cardStudio')) ORDER BY g.created_at DESC, g.id DESC`, [userId]);
    return rows.map(asGift);
  }
  async studioPage(userId, { page, terms }) {
    const title = "COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.payload, '$.title')), ''), JSON_UNQUOTE(JSON_EXTRACT(g.payload, '$.templateTitle')))";
    const fields = `${title}, g.recipient_name`;
    const search = studioSearchSql(terms, `CONCAT_WS(' ', ${fields})`);
    if (terms.length) {
      // Match all terms against the title and one display name. EXISTS keeps pagination per gift.
      const guest = studioSearchSql(terms, `CONCAT_WS(' ', ${fields}, guest.display_name)`);
      search.clause = ` AND ((TRUE ${search.clause}) OR EXISTS (
        SELECT 1 FROM JSON_TABLE(g.payload, '$.recipients[*]'
          COLUMNS(display_name VARCHAR(255) PATH '$.name')) AS guest
        WHERE guest.display_name IS NOT NULL ${guest.clause}))`;
      search.values.push(...guest.values);
    }
    const archived = "COALESCE(JSON_UNQUOTE(JSON_EXTRACT(g.payload, '$.senderArchivedAt')), '') NOT IN ('', 'null')";
    // Like usedTemplate(), normalize catalog-set:<id>:<revision> to the stable set id.
    const setId = "CONVERT(JSON_VALUE(g.payload, '$.documentSnapshot.cardStudio.templateId') USING ascii) COLLATE ascii_bin";
    const usedTemplate = `COALESCE(SUBSTRING_INDEX(SUBSTRING_INDEX(${setId}, ':', 2), ':', -1), g.template_id)`;
    const { items, pagination, summary } = await sqlStudioPage(this.client, {
      page,
      select: "g.*, (SELECT COUNT(*) FROM gift_replies r WHERE r.gift_id=g.id AND r.read_status='unread') AS unread_count",
      aggregate: terms.length ? undefined : `COUNT(*) AS total, SUM(g.reply_count) AS replies, COUNT(DISTINCT NULLIF(${usedTemplate}, '')) AS templates`,
      scope: "FROM gifts g WHERE g.user_id=? AND EXISTS (SELECT 1 FROM design_versions v WHERE v.id=g.design_version_id AND JSON_CONTAINS_PATH(v.document,'one','$.cardStudio'))" + search.clause,
      values: [userId, ...search.values],
      order: `(${archived}), g.created_at DESC, g.id DESC`,
    });
    return {
      items: items.map(asGift), pagination,
      stats: terms.length ? null : { gifts: pagination.total, replies: Number(summary.replies || 0), templates: Number(summary.templates) },
    };
  }
  async insert(gift) {
    await this.client.execute(`INSERT INTO gifts
      (id, slug, user_id, template_id, recipient_name, sender_name, message,
       image_file, reply_count, created_at, expires_at, payload)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [gift.id, gift.slug, gift.userId, gift.templateId, gift.recipientName, gift.senderName,
      gift.message, gift.imageFile, 0, mysqlDate(gift.createdAt), mysqlDate(gift.expiresAt), JSON.stringify(gift)]);
    return gift;
  }
  async revoke(ownerId, giftId, revokedAt) {
    return this.client.withTransaction(async tx => {
      const [rows] = await tx.execute('SELECT * FROM gifts WHERE id=? AND user_id=? FOR UPDATE', [giftId, ownerId]);
      if (!rows.length) throw localizedError(404, 'errors.gift.notFound');
      const gift = asGift(rows[0]);
      if (!gift.revokedAt) {
        gift.revokedAt = revokedAt;
        await tx.execute("UPDATE gifts SET payload=JSON_SET(payload,'$.revokedAt',?) WHERE id=?", [revokedAt, giftId]);
      }
      return gift;
    });
  }
  async addReply(giftId, reply, invite, acceptNew = () => {}, token) {
    return this.client.withTransaction(async tx => {
      const gift = await lockedReplyGift(tx, giftId);
      checkReplySubmissionScope(gift, invite, token, reply.recipientId);
      const [existing] = await tx.execute('SELECT * FROM gift_replies WHERE gift_id=? AND id=?', [giftId, reply.id]);
      if (existing.length) return checkReplyReplay(asReply(existing[0]), reply);
      if (oneReplyPerRecipient(gift, reply.recipientId)) {
        const [taken] = await tx.execute('SELECT recipient_id FROM gift_replies WHERE gift_id=? AND recipient_id <=> ? LIMIT 1',
          [giftId, reply.recipientId || null]);
        checkFirstReply(gift, reply, taken.map(row => ({ recipientId: row.recipient_id })));
      }
      acceptNew();
      const { editKeyHash, originalMessageHash, editRevision, ...ordinary } = reply;
      const columns = ['id', 'gift_id', 'name', 'message', 'created_at', 'read_status', 'recipient_id', 'card_name'];
      const values = [reply.id, giftId, reply.name, reply.message, mysqlDate(reply.createdAt), reply.readStatus ?? null, reply.recipientId || null, reply.cardName || null];
      let stored = ordinary;
      if (editKeyHash) {
        const [schema] = await tx.execute("SELECT version FROM schema_migrations WHERE version='023_reply_author_edits'");
        if (schema.length) {
          columns.push('edit_key_hash', 'original_message_hash', 'edit_revision');
          values.push(editKeyHash, originalMessageHash, editRevision);
          stored = reply;
        }
      }
      await tx.execute(`INSERT INTO gift_replies(${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, values);
      await tx.execute('UPDATE gifts SET reply_count=reply_count+1 WHERE id=?', [giftId]);
      return stored;
    });
  }
  async authorReply(giftId, id, apply) {
    return this.client.withTransaction(async tx => {
      const gift = await lockedReplyGift(tx, giftId);
      const [rows] = await tx.execute('SELECT * FROM gift_replies WHERE gift_id=? AND id=? FOR UPDATE', [giftId, id]);
      const reply = rows.length ? asReply(rows[0]) : null;
      const { changed, response } = apply(gift, reply);
      if (changed) {
        const [updated] = await tx.execute(`UPDATE gift_replies SET message=?,edit_revision=?
          WHERE gift_id=? AND id=? AND edit_revision=? AND created_at>UTC_TIMESTAMP(3)-INTERVAL 24 HOUR`,
        [response.reply.message, response.author.revision, giftId, id, reply.editRevision]);
        if (updated.affectedRows !== 1) throw localizedError(410, 'errors.gift.replyEditExpired');
      }
      return response;
    });
  }
}

export class MySqlRepliesRepository {
  constructor(client) { this.client = client; }
  async countForRecipient(giftId, recipientId) {
    const [[row]] = await this.client.execute(
      'SELECT COUNT(*) AS count FROM gift_replies WHERE gift_id=? AND recipient_id=?', [giftId, recipientId]);
    return Number(row.count);
  }
  async allForGift(giftId) {
    const [rows] = await this.client.execute(`SELECT id,gift_id,name,message,created_at,read_status,recipient_id,card_name
      FROM gift_replies WHERE gift_id=? ORDER BY created_at, id`, [giftId]);
    return rows.map(asReply);
  }
  async markRead(giftId, ids) {
    await this.client.execute(`UPDATE gift_replies SET read_status='read' WHERE gift_id=? AND read_status='unread'
      AND id IN (${[...ids].map(() => '?').join(',')})`, [giftId, ...ids]);
    const [[{ count }]] = await this.client.execute("SELECT COUNT(*) AS count FROM gift_replies WHERE gift_id=? AND read_status='unread'", [giftId]);
    return Number(count);
  }
}
