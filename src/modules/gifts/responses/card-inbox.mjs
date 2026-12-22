// Hộp thư thiệp ẩn danh: chủ hộp thư đăng link /to/:code lên story, người đã đăng nhập gửi thiệp Card Studio vào.
// Chủ hộp thư chỉ thấy chữ ký trên thiệp (bí danh khi ẩn danh); sender_id chỉ dùng nội bộ để chặn và xử lý vi phạm.
import { randomBytes, randomUUID } from 'node:crypto';
import { JsonRepository } from '../../../shared/storage.mjs';
import { dataPath } from '../../../shared/paths.mjs';
import { localizedError, parseJson, sendJson } from '../../../shared/http.mjs';
import { requireSender } from '../../../shared/access/sender-only.mjs';
import { sanitizeText } from '../../../shared/security.mjs';
import { RateLimiter } from '../../../shared/rate-limit.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../../infrastructure/mysql/datetime.mjs';
import { fields } from '../../../shared/canvas-errors.mjs';
import { requireActiveGift } from '../access.mjs';
import { giftShareUrl } from '../links.mjs';

const migration = '043_card_inboxes';
const codePattern = /^[a-z0-9]{8,16}$/;
const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
const maxItems = 200;

export function newInboxCode(bytes = randomBytes(10)) {
  return [...bytes].map(byte => alphabet[byte % alphabet.length]).join('');
}

function displayName(value) {
  return sanitizeText(typeof value === 'string' ? value.replace(/\s+/g, ' ') : value, 40);
}

const unavailable = () => localizedError(503, 'inbox.error.unavailable');
const notFound = () => localizedError(404, 'inbox.error.notFound');

function jsonStore(filepath) {
  const repository = new JsonRepository(filepath, { inboxes: [], items: [], blocks: [] });
  const read = () => repository.read();
  const change = update => { const data = read(); const result = update(data); repository.write(data); return result; };
  return {
    async ready() { return true; },
    async inboxByOwner(ownerId) { return read().inboxes.find(row => row.ownerId === ownerId) ?? null; },
    async inboxByCode(code) { return read().inboxes.find(row => row.code === code) ?? null; },
    async createInbox(row) {
      return change(data => {
        const existing = data.inboxes.find(item => item.ownerId === row.ownerId);
        if (existing) return existing;
        data.inboxes.push(row);
        return row;
      });
    },
    async updateInbox(id, patch) { change(data => Object.assign(data.inboxes.find(row => row.id === id), patch)); },
    async items(inboxId) {
      return read().items.filter(row => row.inboxId === inboxId && !row.hiddenAt)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, maxItems);
    },
    async item(id) { return read().items.find(row => row.id === id) ?? null; },
    async insertItem(row) {
      return change(data => {
        if (data.items.some(item => item.giftId === row.giftId)) return false;
        data.items.push(row);
        return true;
      });
    },
    async updateItem(id, patch) { change(data => Object.assign(data.items.find(row => row.id === id), patch)); },
    async hideSender(inboxId, senderId, at) {
      change(data => data.items.filter(row => row.inboxId === inboxId && row.senderId === senderId && !row.hiddenAt)
        .forEach(row => { row.hiddenAt = at; }));
    },
    async blocked(inboxId, senderId) { return read().blocks.some(row => row.inboxId === inboxId && row.senderId === senderId); },
    async block(inboxId, senderId, at) {
      change(data => { if (!data.blocks.some(row => row.inboxId === inboxId && row.senderId === senderId)) data.blocks.push({ inboxId, senderId, createdAt: at }); });
    },
  };
}

const inboxColumns = 'id,owner_id AS ownerId,code,display_name AS displayName,enabled,created_at AS createdAt,updated_at AS updatedAt';
const itemColumns = `id,inbox_id AS inboxId,gift_id AS giftId,gift_slug AS giftSlug,sender_id AS senderId,
  sender_label AS senderLabel,anonymous,created_at AS createdAt,read_at AS readAt,hidden_at AS hiddenAt`;
const iso = value => value == null ? null : mysqlTimestampToIso(value);
const inboxRow = row => row && { ...row, enabled: Boolean(row.enabled), createdAt: iso(row.createdAt), updatedAt: iso(row.updatedAt) };
const itemRow = row => row && { ...row, anonymous: Boolean(row.anonymous), createdAt: iso(row.createdAt), readAt: iso(row.readAt), hiddenAt: iso(row.hiddenAt) };

function mysqlStore(client) {
  let available = false;
  const one = async (sql, values) => (await client.execute(sql, values))[0][0] ?? null;
  return {
    // Bảng chỉ có sau migration 043: trước đó hộp thư báo "đang cập nhật" thay vì lỗi 500.
    async ready() {
      if (!available) {
        const [rows] = await client.execute('SELECT version FROM schema_migrations WHERE version=?', [migration]);
        available = rows.length === 1;
      }
      return available;
    },
    async inboxByOwner(ownerId) { return inboxRow(await one(`SELECT ${inboxColumns} FROM card_inboxes WHERE owner_id=?`, [ownerId])); },
    async inboxByCode(code) { return inboxRow(await one(`SELECT ${inboxColumns} FROM card_inboxes WHERE code=?`, [code])); },
    async createInbox(row) {
      await client.execute(`INSERT IGNORE INTO card_inboxes (id,owner_id,code,display_name,enabled,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?)`, [row.id, row.ownerId, row.code, row.displayName, row.enabled ? 1 : 0, mysqlDate(row.createdAt), mysqlDate(row.updatedAt)]);
      return this.inboxByOwner(row.ownerId);
    },
    async updateInbox(id, patch) {
      await client.execute('UPDATE card_inboxes SET display_name=?,enabled=?,updated_at=? WHERE id=?',
        [patch.displayName, patch.enabled ? 1 : 0, mysqlDate(patch.updatedAt), id]);
    },
    async items(inboxId) {
      const [rows] = await client.execute(`SELECT ${itemColumns} FROM card_inbox_items WHERE inbox_id=? AND hidden_at IS NULL
        ORDER BY created_at DESC LIMIT ${maxItems}`, [inboxId]);
      return rows.map(itemRow);
    },
    async item(id) { return itemRow(await one(`SELECT ${itemColumns} FROM card_inbox_items WHERE id=?`, [id])); },
    async insertItem(row) {
      const [result] = await client.execute(`INSERT IGNORE INTO card_inbox_items
        (id,inbox_id,gift_id,gift_slug,sender_id,sender_label,anonymous,created_at) VALUES (?,?,?,?,?,?,?,?)`,
      [row.id, row.inboxId, row.giftId, row.giftSlug, row.senderId, row.senderLabel, row.anonymous ? 1 : 0, mysqlDate(row.createdAt)]);
      return result.affectedRows === 1;
    },
    async updateItem(id, patch) {
      const sets = [], values = [];
      if ('readAt' in patch) { sets.push('read_at=?'); values.push(mysqlDate(patch.readAt)); }
      if ('hiddenAt' in patch) { sets.push('hidden_at=?'); values.push(mysqlDate(patch.hiddenAt)); }
      await client.execute(`UPDATE card_inbox_items SET ${sets.join(',')} WHERE id=?`, [...values, id]);
    },
    async hideSender(inboxId, senderId, at) {
      await client.execute('UPDATE card_inbox_items SET hidden_at=? WHERE inbox_id=? AND sender_id=? AND hidden_at IS NULL',
        [mysqlDate(at), inboxId, senderId]);
    },
    async blocked(inboxId, senderId) {
      return Boolean(await one('SELECT 1 AS hit FROM card_inbox_blocks WHERE inbox_id=? AND sender_id=?', [inboxId, senderId]));
    },
    async block(inboxId, senderId, at) {
      await client.execute('INSERT IGNORE INTO card_inbox_blocks (inbox_id,sender_id,created_at) VALUES (?,?,?)', [inboxId, senderId, mysqlDate(at)]);
    },
  };
}

export function createCardInbox({ gifts, config, mode, client, now = () => new Date().toISOString(),
  filepath = dataPath('gifts', 'card-inboxes.json') }) {
  const store = mode === 'mysql' ? mysqlStore(client) : jsonStore(filepath);
  // Chống spam: mỗi người gửi 10 thiệp/giờ, mỗi hộp thư nhận 100 thiệp/ngày (theo tiến trình).
  const senderLimit = new RateLimiter({ limit: 10, windowMs: 3_600_000 });
  const inboxLimit = new RateLimiter({ limit: 100, windowMs: 86_400_000 });
  const inboxUrl = code => new URL('/to/' + code, config.baseUrl).href;
  const ownerView = inbox => inbox && { code: inbox.code, displayName: inbox.displayName, enabled: inbox.enabled, url: inboxUrl(inbox.code) };
  const requireReady = async () => { if (!await store.ready()) throw unavailable(); };
  const itemView = item => ({ id: item.id, slug: item.giftSlug, url: giftShareUrl(config.baseUrl, item.giftSlug),
    senderLabel: item.senderLabel, anonymous: item.anonymous, createdAt: item.createdAt, unread: !item.readAt });

  async function ownedItem(user, id) {
    if (typeof id !== 'string' || !/^[\da-f-]{36}$/.test(id)) throw notFound();
    const inbox = await store.inboxByOwner(user.sub);
    const item = inbox && await store.item(id);
    if (!item || item.inboxId !== inbox.id || item.hiddenAt) throw notFound();
    return { inbox, item };
  }

  const service = {
    async mine(user) {
      if (!await store.ready()) return { available: false, inbox: null, items: [], unread: 0 };
      const inbox = await store.inboxByOwner(user.sub);
      const items = inbox ? (await store.items(inbox.id)).map(itemView) : [];
      return { available: true, inbox: ownerView(inbox), items, unread: items.filter(item => item.unread).length };
    },
    async save(user, input) {
      await requireReady();
      fields(input ?? {}, ['displayName', 'enabled']);
      if (input.enabled !== undefined && typeof input.enabled !== 'boolean') throw localizedError(422, 'errors.validation');
      const at = now();
      const current = await store.inboxByOwner(user.sub);
      if (!current) {
        const name = displayName(input.displayName ?? user.name ?? '');
        for (let attempt = 0; attempt < 3; attempt++) {
          const created = await store.createInbox({ id: randomUUID(), ownerId: user.sub, code: newInboxCode(), displayName: name,
            enabled: input.enabled ?? true, createdAt: at, updatedAt: at });
          if (created) return { inbox: ownerView(created) };
        }
        throw unavailable();
      }
      const patch = { displayName: input.displayName === undefined ? current.displayName : displayName(input.displayName),
        enabled: input.enabled ?? current.enabled, updatedAt: at };
      await store.updateInbox(current.id, patch);
      return { inbox: ownerView({ ...current, ...patch }) };
    },
    async publicInbox(code) {
      if (!codePattern.test(code || '')) throw notFound();
      await requireReady();
      const inbox = await store.inboxByCode(code);
      if (!inbox) throw notFound();
      return { displayName: inbox.displayName, open: inbox.enabled };
    },
    async deliver(user, code, input) {
      requireSender(user, 'errors.admin.sendCard');
      fields(input ?? {}, ['slug']);
      if (!codePattern.test(code || '') || typeof input.slug !== 'string') throw notFound();
      await requireReady();
      const inbox = await store.inboxByCode(code);
      if (!inbox) throw notFound();
      if (!inbox.enabled) throw localizedError(410, 'inbox.error.closed');
      if (inbox.ownerId === user.sub) throw localizedError(422, 'inbox.error.self');
      const gift = await gifts.ownGift(user, input.slug);
      requireActiveGift(gift);
      // Chủ hộp thư mở thiệp bằng link thường: thiệp có mật khẩu, mã mời hoặc danh sách người nhận không gửi vào được.
      if (!gifts.openToLink(gift)) throw localizedError(422, 'inbox.error.linkOnly');
      // Không cho người gửi biết mình bị chặn: cùng một thông báo như hộp thư tạm không nhận.
      if (await store.blocked(inbox.id, user.sub)) throw localizedError(403, 'inbox.error.refused');
      if (!senderLimit.consume(user.sub) || !inboxLimit.consume(inbox.id)) throw localizedError(429, 'inbox.error.rate');
      const inserted = await store.insertItem({ id: randomUUID(), inboxId: inbox.id, giftId: gift.id, giftSlug: gift.slug,
        senderId: user.sub, senderLabel: String(gift.senderName || '').slice(0, 100), anonymous: gift.anonymous === true, createdAt: now() });
      if (!inserted) throw localizedError(409, 'inbox.error.duplicate');
      return { delivered: true, displayName: inbox.displayName };
    },
    async act(user, id, action) {
      await requireReady();
      const { inbox, item } = await ownedItem(user, id);
      const at = now();
      if (action === 'read') { if (!item.readAt) await store.updateItem(item.id, { readAt: at }); }
      else if (action === 'hide') await store.updateItem(item.id, { hiddenAt: at });
      else if (action === 'block') {
        await store.block(inbox.id, item.senderId, at);
        await store.hideSender(inbox.id, item.senderId, at);
      } else throw notFound();
      return { ok: true };
    },
    close() { senderLimit.close(); inboxLimit.close(); },
  };
  return service;
}

export function registerInboxRoutes(router, { inbox, resolveUser, config }) {
  const owner = req => resolveUser(req, config.jwtSecret);
  const privateJson = (res, status, data) => sendJson(res, status, data, { 'cache-control': 'private, no-store' });
  router.on('GET', '/inbox', async ({ req, res }) => privateJson(res, 200, await inbox.mine(await owner(req))));
  router.on('POST', '/inbox', async ({ req, res }) => privateJson(res, 200, await inbox.save(await owner(req), await parseJson(req, 2048))));
  router.on('POST', '/inbox/items/:id/:action', async ({ req, res, params }) =>
    privateJson(res, 200, await inbox.act(await owner(req), params.id, params.action)));
  router.on('GET', '/inboxes/:code', async ({ res, params }) => privateJson(res, 200, await inbox.publicInbox(params.code)));
  router.on('POST', '/inboxes/:code/cards', async ({ req, res, params }) =>
    privateJson(res, 201, await inbox.deliver(await owner(req), params.code, await parseJson(req, 1024))));
}
