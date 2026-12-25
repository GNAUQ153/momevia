// Số liệu cho khu quản trị: bảng điều khiển doanh thu gói và danh sách thiệp đã gửi.
// MySQL đọc trực tiếp bằng truy vấn tổng hợp; JSON (một tiến trình) đọc từ các kho tệp tương ứng.
import { localizedError } from '../../shared/http.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { giftStatus } from '../gifts/access.mjs';
import { cardPlanView } from '../../../web/js/shared/card-plan.js';
import { notFullyRefundedSql } from './store.mjs';
import { contentEditUsage, supportsContentEdit } from '../gifts/publication/published-edits.mjs';
import { uuid } from '../designs/errors.mjs';
import { studioSearchSql } from '../../shared/studio-page.mjs';
import { defaultGiftEditSettings } from '../gifts/publication/edit-settings.mjs';
import { giftRecipientFilters, giftEditFilters, giftSearchText } from '../../../web/js/shared/admin-gift-search.js';

const VN_OFFSET_MS = 7 * 3600_000;
const PAGE_SIZE = 20;
const giftStatuses = ['active', 'expired', 'revoked', 'blocked'];
const vnDay = value => new Date(Date.parse(value) + VN_OFFSET_MS).toISOString().slice(0, 10);
const folded = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

function dayRange(days, now) {
  const today = vnDay(new Date(now).toISOString());
  const list = [];
  for (let index = days - 1; index >= 0; index--) list.push(new Date(Date.parse(today) - index * 86400_000).toISOString().slice(0, 10));
  // Mốc bắt đầu là 00:00 giờ Việt Nam của ngày đầu tiên, quy về UTC.
  return { list, since: new Date(Date.parse(list[0]) - VN_OFFSET_MS).toISOString() };
}

function pageQuery(query) {
  const page = Number(query.get('page') || 1);
  const text = giftSearchText(query.get('q') || '');
  const status = query.get('status') || '';
  const mode = query.get('mode') || '';
  const edits = query.get('edits') || '';
  if (!Number.isSafeInteger(page) || page < 1 || text.length > 160 || (status && !giftStatuses.includes(status)) ||
      !giftRecipientFilters.includes(mode) || !giftEditFilters.includes(edits))
    throw localizedError(400, 'errors.validation');
  return { page, terms: folded(text).split(/\s+/).filter(Boolean), status, mode, edits };
}

export function createCardPlanAdmin({ service, store, mysqlClient, env = process.env, designsRepository, users, logins, studioDays, moderation, giftService, now = Date.now }) {
  const mysql = key => env[key] === 'mysql';

  async function jsonGifts() {
    if (!designsRepository?.read) return [];
    return Object.values(designsRepository.read().publications).map(publication => publication.result.gift);
  }
  async function userMap(ids) {
    const wanted = new Set(ids.filter(Boolean));
    if (!wanted.size) return new Map();
    if (mysql('IDENTITY_STORAGE')) {
      const list = [...wanted];
      const [rows] = await mysqlClient.execute(`SELECT id,name,email FROM users WHERE id IN (${list.map(() => '?').join(',')})`, list);
      return new Map(rows.map(row => [row.id, { name: row.name, email: row.email }]));
    }
    return new Map((await users.all()).filter(user => wanted.has(user.id)).map(user => [user.id, { name: user.name, email: user.email }]));
  }
  service.lookupUsers = userMap;

  // Số liệu theo ngày (giờ Việt Nam). Người gửi và người đăng nhập đếm mỗi tài khoản một lần mỗi ngày;
  // tổng của cả khoảng đếm lại không trùng (một người đăng nhập nhiều ngày vẫn là một người).
  // at: một thời điểm trong ngày cuối của khoảng (mặc định hôm nay); dữ liệu sau ngày cuối bị bỏ qua.
  async function series(days, at = now()) {
    const { list, since } = dayRange(days, at);
    const rows = new Map(list.map(date => [date, { date, revenueVnd: 0, testRevenueVnd: 0, refundedVnd: 0, orders: 0, paidOrders: 0,
      newPlans: 0, gifts: 0, senders: 0, accounts: 0, logins: 0, loginUsers: 0, creators: 0 }]));
    const add = (date, key, value) => { const row = rows.get(date); if (row) row[key] += value; };
    // Đếm người không trùng theo ngày và cả khoảng.
    const people = key => {
      const daily = new Map();
      const all = new Set();
      return {
        add(date, userId) {
          if (!userId || !rows.has(date)) return;
          if (!daily.has(date)) daily.set(date, new Set());
          daily.get(date).add(userId);
          all.add(userId);
        },
        finish() {
          for (const [date, ids] of daily) rows.get(date)[key] = ids.size;
          return all.size;
        },
      };
    };
    const orders = await store.available() ? (store.mode === 'mysql'
      ? (await mysqlClient.execute(`SELECT amount_vnd,is_test,provider,paid_at,base_included FROM card_plan_orders
          WHERE status='paid' AND provider<>'grant' AND paid_at>=?`, [mysqlDate(since)]))[0]
        .map(row => ({ amountVnd: Number(row.amount_vnd), isTest: Boolean(row.is_test), paidAt: mysqlTimestampToIso(row.paid_at),
          base: Boolean(row.base_included) }))
      : (await store.allOrders()).filter(order => order.status === 'paid' && order.provider !== 'grant' && order.paidAt >= since)) : [];
    for (const order of orders) {
      const day = vnDay(order.paidAt);
      add(day, order.isTest ? 'testRevenueVnd' : 'revenueVnd', order.amountVnd);
      add(day, 'orders', 1);
      // Đơn thật (không phải đơn thử): gói mới là đơn có gói cơ bản, còn lại là mua thêm người.
      if (!order.isTest) {
        add(day, 'paidOrders', 1);
        if (order.base) add(day, 'newPlans', 1);
      }
    }
    if (store.mode === 'mysql' && await store.available()) {
      const [refunds] = await mysqlClient.execute(`SELECT refund_vnd,decided_at FROM card_plan_refund_cases
        WHERE decision='refunded' AND decided_at>=?`, [mysqlDate(since)]);
      for (const refund of refunds) add(vnDay(mysqlTimestampToIso(refund.decided_at)), 'refundedVnd', Number(refund.refund_vnd));
    }
    const gifts = mysql('GIFTS_STORAGE')
      ? (await mysqlClient.execute('SELECT created_at,user_id FROM gifts WHERE created_at>=?', [mysqlDate(since)]))[0]
        .map(row => ({ at: mysqlTimestampToIso(row.created_at), userId: row.user_id }))
      : (await jsonGifts()).map(gift => ({ at: gift.createdAt, userId: gift.userId })).filter(gift => gift.at >= since);
    const senders = people('senders');
    for (const gift of gifts) {
      add(vnDay(gift.at), 'gifts', 1);
      senders.add(vnDay(gift.at), gift.userId);
    }
    const accounts = mysql('IDENTITY_STORAGE')
      ? (await mysqlClient.execute('SELECT created_at FROM users WHERE created_at>=?', [mysqlDate(since)]))[0].map(row => mysqlTimestampToIso(row.created_at))
      : (await users.all()).map(user => user.createdAt).filter(at => typeof at === 'string' && at >= since);
    for (const at of accounts) add(vnDay(at), 'accounts', 1);
    // Lượt đăng nhập: null khi chưa có bảng (chưa chạy migration) để trang Tổng quan hiện "–" thay vì 0.
    const loginRows = logins ? await logins.since(since).catch(() => null) : null;
    const loginUsers = people('loginUsers');
    for (const login of loginRows ?? []) {
      add(vnDay(login.at), 'logins', 1);
      loginUsers.add(vnDay(login.at), login.userId);
    }
    // Người làm thiệp: tài khoản đã tạo, nhân bản hoặc lưu thiệp trong ngày; null khi chưa có bảng (chưa chạy migration).
    const studioRows = studioDays ? await studioDays.since(list[0]).catch(() => null) : null;
    const creators = people('creators');
    for (const row of studioRows ?? []) creators.add(row.day, row.userId);
    return { rows: [...rows.values()], senders: senders.finish(), loginUsers: loginRows ? loginUsers.finish() : null,
      creators: studioRows ? creators.finish() : null };
  }

  async function totals() {
    if (!(await store.available())) return { pendingOrders: 0, reviewOrders: 0, activePlans: 0, recipientsUsed: 0, recipientsCapacity: 0 };
    if (store.mode === 'mysql') {
      const [states] = await mysqlClient.execute(`SELECT o.status,COUNT(*) AS total FROM card_plan_orders o
        WHERE o.provider<>'grant' AND (o.status<>'review' OR ${notFullyRefundedSql('o')}) GROUP BY o.status`);
      const [[plans]] = await mysqlClient.execute(`SELECT COUNT(*) AS plans,COALESCE(SUM(recipients_used),0) AS used,
        COALESCE(SUM(recipient_capacity),0) AS capacity FROM card_plans WHERE recipient_capacity>0`);
      const count = status => Number(states.find(row => row.status === status)?.total ?? 0);
      const [[held]] = await mysqlClient.execute(`SELECT COALESCE(SUM(o.amount_vnd - COALESCE(f.refund_vnd,0)),0) AS vnd
        FROM card_plan_orders o LEFT JOIN card_plan_refund_cases f ON f.order_id=o.id AND f.decision='refunded'
        WHERE o.provider='payos' AND o.is_test=0 AND o.status='review' AND o.provider_reference IS NOT NULL`);
      return { pendingReviewVnd: Number(held.vnd), pendingOrders: count('pending'), reviewOrders: count('review'), activePlans: Number(plans.plans),
        recipientsUsed: Number(plans.used), recipientsCapacity: Number(plans.capacity) };
    }
    const orders = (await store.allOrders()).filter(order => order.provider !== 'grant');
    const plans = (await store.allPlans()).filter(plan => plan.capacity > 0);
    return { pendingReviewVnd: orders.filter(o => o.provider === 'payos' && !o.isTest && o.status === 'review' && o.reference)
      .reduce((total, o) => total + o.amountVnd, 0),
      pendingOrders: orders.filter(order => order.status === 'pending').length, reviewOrders: orders.filter(order => order.status === 'review').length,
      activePlans: plans.length, recipientsUsed: plans.reduce((sum, plan) => sum + plan.used, 0),
      recipientsCapacity: plans.reduce((sum, plan) => sum + plan.capacity, 0) };
  }

  async function giftRows({ page, terms, status, mode, edits }, systemLimit) {
    const at = now();
    if (mysql('GIFTS_STORAGE')) {
      const where = ['1=1'];
      const values = [];
      const title = `COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.title')),''), JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.templateTitle')))`;
      const recipientMode = `COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.recipientMode')),'null'),'manual')`;
      const searchable = `CONCAT_WS(' ',g.slug,g.id,u.email,u.name,${title},v.design_id,
        JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.cardPlan.designId')),
        (SELECT r.design_id FROM gift_publication_requests r WHERE r.gift_id=g.id LIMIT 1))`;
      const search = studioSearchSql(terms, searchable);
      const editable = `g.source_kind='blank' AND JSON_CONTAINS_PATH(g.payload,'one','$.documentSnapshot.cardStudio')`;
      const editCount = `COALESCE(JSON_LENGTH(g.payload,'$.contentEdits'),0)`;
      if (mode) { where.push(`${recipientMode}=?`); values.push(mode); }
      if (edits) {
        const operator = edits === 'remaining' ? '<' : '>=';
        where.push(`${editable} AND ${editCount} ${operator} GREATEST(?, COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.available_edit')) AS UNSIGNED),1))`);
        values.push(systemLimit);
      }
      const nowSql = mysqlDate(new Date(at).toISOString());
      const revoked = "JSON_TYPE(JSON_EXTRACT(g.payload,'$.revokedAt')) = 'STRING'";
      const conditions = {
        blocked: "m.status='blocked'",
        revoked: `${revoked}`,
        expired: `NOT ${revoked} AND g.expires_at<=?`,
        active: `NOT ${revoked} AND g.expires_at>? AND COALESCE(m.status,'active')<>'blocked'`,
      };
      if (status) {
        where.push(conditions[status]);
        if (['expired', 'active'].includes(status)) values.push(nowSql);
      }
      const hasModeration = await moderationTable();
      const scope = `FROM gifts g LEFT JOIN users u ON u.id=g.user_id LEFT JOIN design_versions v ON v.id=g.design_version_id
        ${hasModeration ? 'LEFT JOIN gift_moderation m ON m.gift_id=g.id' : 'LEFT JOIN (SELECT NULL AS gift_id, NULL AS status, 0 AS revision) m ON FALSE'}
        WHERE ${where.join(' AND ')}${search.clause}`;
      values.push(...search.values);
      const [[count]] = await mysqlClient.execute(`SELECT COUNT(*) AS total ${scope}`, values);
      const resolvedPage = Math.min(page, Math.max(1, Math.ceil(Number(count.total) / PAGE_SIZE)));
      const [rows] = await mysqlClient.execute(`SELECT g.id,g.slug,g.user_id,g.created_at,g.expires_at,g.reply_count,
        ${title} AS title, ${recipientMode} AS mode,
        COALESCE(JSON_LENGTH(g.payload,'$.recipients'),0) AS recipients, JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.revokedAt')) AS revoked_at,
        JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.cardPlan.designId')) AS plan_design, v.design_id, u.email, u.name,
        m.status AS moderation, m.revision AS moderation_revision,
        ${editable} AS editable,
        JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.available_edit')) AS available_edit,
        JSON_LENGTH(g.payload,'$.contentEdits') AS edited
        ${scope} ORDER BY g.created_at DESC,g.id DESC LIMIT ? OFFSET ?`, [...values, PAGE_SIZE, (resolvedPage - 1) * PAGE_SIZE]);
      return { total: Number(count.total), page: resolvedPage, items: rows.map(row => ({
        id: row.id, slug: row.slug, title: row.title, ownerId: row.user_id, ownerEmail: row.email, ownerName: row.name,
        createdAt: mysqlTimestampToIso(row.created_at), expiresAt: mysqlTimestampToIso(row.expires_at), replies: Number(row.reply_count),
        mode: row.mode && row.mode !== 'null' ? row.mode : 'manual', recipients: Number(row.recipients),
        designId: row.plan_design && row.plan_design !== 'null' ? row.plan_design : row.design_id,
        status: giftStatus({ revokedAt: row.revoked_at && row.revoked_at !== 'null' ? row.revoked_at : null, expiresAt: mysqlTimestampToIso(row.expires_at) }, at),
        moderation: { status: row.moderation ?? 'active', revision: Number(row.moderation_revision ?? 0) },
        ...(Number(row.editable) ? { contentEdit: { available_edit: Math.max(systemLimit, Number(row.available_edit ?? 1)), edited: Number(row.edited ?? 0) } } : {}),
      })) };
    }
    const state = designsRepository?.read();
    const publications = Object.values(state?.publications ?? {});
    const originalDesigns = new Map(publications.map(item => [item.result.gift.id, item.initialDesignId]));
    const gifts = publications.map(publication => publication.result.gift).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    const owners = await userMap(gifts.map(gift => gift.userId));
    const states = await Promise.all(gifts.map(async gift => (await moderation?.state(gift.id)) ?? { status: 'active', revision: 0 }));
    let rows = gifts.map((gift, index) => ({ id: gift.id, slug: gift.slug, title: gift.title || gift.templateTitle, ownerId: gift.userId,
      ownerEmail: owners.get(gift.userId)?.email ?? null, ownerName: owners.get(gift.userId)?.name ?? null, createdAt: gift.createdAt,
      expiresAt: gift.expiresAt, replies: gift.replyCount ?? 0, mode: gift.recipientMode ?? 'manual', recipients: gift.recipients?.length ?? 0,
      designId: gift.cardPlan?.designId ?? state.versions[gift.designVersionId]?.designId ?? null,
      status: giftStatus(gift, at), moderation: { status: states[index].status, revision: states[index].revision },
      ...(supportsContentEdit(gift) ? { contentEdit: contentEditUsage(gift, systemLimit) } : {}) }));
    if (terms.length) rows = rows.filter(row => {
      const searchable = folded([row.slug, row.id, row.title, row.ownerEmail, row.ownerName, row.designId, originalDesigns.get(row.id)].join(' '));
      return terms.every(term => searchable.includes(term));
    });
    if (mode) rows = rows.filter(row => row.mode === mode);
    if (edits) rows = rows.filter(({ contentEdit }) => contentEdit && (contentEdit.edited < contentEdit.available_edit) === (edits === 'remaining'));
    if (status) rows = rows.filter(row => status === 'blocked' ? row.moderation.status === 'blocked'
      : row.status === status && (status !== 'active' || row.moderation.status !== 'blocked'));
    const resolvedPage = Math.min(page, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)));
    return { total: rows.length, page: resolvedPage, items: rows.slice((resolvedPage - 1) * PAGE_SIZE, resolvedPage * PAGE_SIZE) };
  }
  let moderationReady = null;
  async function moderationTable() {
    if (moderationReady === null) {
      const [rows] = await mysqlClient.execute("SELECT version FROM schema_migrations WHERE version='029_gift_moderation'");
      moderationReady = rows.length > 0;
    }
    return moderationReady;
  }

  return {
    // Dùng nội bộ cho báo cáo định kỳ (không qua HTTP): kiểm quyền ở nơi gọi.
    periodSeries: (days, at) => series(days, at),
    async dashboard(actor, query) {
      requireAdminPermission(actor, 'operations');
      const days = Number(query.get('days') || 30);
      if (![7, 30, 90].includes(days)) throw localizedError(400, 'errors.validation');
      const [{ rows, senders, loginUsers, creators }, counts, state] = await Promise.all([series(days), totals(), service.state()]);
      const sum = key => rows.reduce((total, row) => total + row[key], 0);
      return { days, timeZone: 'Asia/Ho_Chi_Minh', series: rows, payment: state.payment, active: state.active && !state.purchasePaused, enabled: state.settings.enabled,
        totals: { ...counts, revenueVnd: sum('revenueVnd'), testRevenueVnd: sum('testRevenueVnd'), refundedVnd: sum('refundedVnd'), paidOrders: sum('orders'),
          gifts: sum('gifts'), senders, accounts: sum('accounts'), logins: loginUsers === null ? null : sum('logins'), loginUsers,
          creators } };
    },
    async gifts(actor, query) {
      requireAdminPermission(actor, 'moderation');
      const filters = pageQuery(query);
      const editSettings = await giftService?.contentEditSettings() ?? defaultGiftEditSettings();
      const { total, items, page } = await giftRows(filters, editSettings.available_edit);
      const plans = new Map((await store.available() ? await store.plansForDesigns([...new Set(items.map(item => item.designId).filter(Boolean))]) : [])
        .map(plan => [plan.designId, plan]));
      return { editSettings, pagination: { page, pageSize: PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) },
        items: items.map(item => ({ ...item, plan: plans.has(item.designId) ? cardPlanView({ ...plans.get(item.designId), paid: plans.get(item.designId).capacity > 0 }) : null })) };
    },
    async moderateGift(actor, giftId, input) {
      requireAdminPermission(actor, 'moderation');
      if (!moderation?.transitionGift) throw localizedError(503, 'errors.unavailable');
      if (store.mode === 'mysql' && !(await store.available())) throw localizedError(503, 'cardPlan.error.migration');
      return moderation.transitionGift(actor, giftId, input);
    },
    async changeContentEditLimit(actor, giftId, input) {
      requireAdminPermission(actor, 'moderation');
      return giftService.changeContentEditLimit(uuid(giftId, 'giftId'), input);
    },
    async saveContentEditSettings(actor, input) {
      requireAdminPermission(actor, 'moderation');
      if (!giftService?.editSettings) throw localizedError(503, 'admin.gifts.systemEditUnavailable');
      return giftService.editSettings.save(actor, input);
    },
  };
}
