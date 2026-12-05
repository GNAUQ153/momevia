// Số liệu cho khu quản trị: bảng điều khiển doanh thu gói và danh sách thiệp đã gửi.
// MySQL đọc trực tiếp bằng truy vấn tổng hợp; JSON (một tiến trình) đọc từ các kho tệp tương ứng.
import { localizedError } from '../../shared/http.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { giftStatus } from '../gifts/access.mjs';
import { cardPlanView } from '../../../web/js/shared/card-plan.js';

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
  const text = (query.get('q') || '').trim();
  const status = query.get('status') || '';
  if (!Number.isSafeInteger(page) || page < 1 || text.length > 100 || (status && !giftStatuses.includes(status)))
    throw localizedError(400, 'errors.validation');
  return { page, terms: folded(text).split(/\s+/).filter(Boolean), status };
}

export function createCardPlanAdmin({ service, store, mysqlClient, env = process.env, designsRepository, users, moderation, now = Date.now }) {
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

  async function series(days) {
    const { list, since } = dayRange(days, now());
    const rows = new Map(list.map(date => [date, { date, revenueVnd: 0, testRevenueVnd: 0, orders: 0, gifts: 0, accounts: 0 }]));
    const add = (date, key, value) => { const row = rows.get(date); if (row) row[key] += value; };
    const orders = await store.available() ? (store.mode === 'mysql'
      ? (await mysqlClient.execute(`SELECT amount_vnd,is_test,provider,paid_at FROM card_plan_orders
          WHERE status='paid' AND provider<>'grant' AND paid_at>=?`, [mysqlDate(since)]))[0]
        .map(row => ({ amountVnd: Number(row.amount_vnd), isTest: Boolean(row.is_test), paidAt: mysqlTimestampToIso(row.paid_at) }))
      : (await store.allOrders()).filter(order => order.status === 'paid' && order.provider !== 'grant' && order.paidAt >= since)) : [];
    for (const order of orders) {
      const day = vnDay(order.paidAt);
      add(day, order.isTest ? 'testRevenueVnd' : 'revenueVnd', order.amountVnd);
      add(day, 'orders', 1);
    }
    const gifts = mysql('GIFTS_STORAGE')
      ? (await mysqlClient.execute('SELECT created_at FROM gifts WHERE created_at>=?', [mysqlDate(since)]))[0].map(row => mysqlTimestampToIso(row.created_at))
      : (await jsonGifts()).map(gift => gift.createdAt).filter(at => at >= since);
    for (const at of gifts) add(vnDay(at), 'gifts', 1);
    const accounts = mysql('IDENTITY_STORAGE')
      ? (await mysqlClient.execute('SELECT created_at FROM users WHERE created_at>=?', [mysqlDate(since)]))[0].map(row => mysqlTimestampToIso(row.created_at))
      : (await users.all()).map(user => user.createdAt).filter(at => typeof at === 'string' && at >= since);
    for (const at of accounts) add(vnDay(at), 'accounts', 1);
    return [...rows.values()];
  }

  async function totals() {
    if (!(await store.available())) return { pendingOrders: 0, reviewOrders: 0, activePlans: 0, recipientsUsed: 0, recipientsCapacity: 0 };
    if (store.mode === 'mysql') {
      const [states] = await mysqlClient.execute("SELECT status,COUNT(*) AS total FROM card_plan_orders WHERE provider<>'grant' GROUP BY status");
      const [[plans]] = await mysqlClient.execute(`SELECT COUNT(*) AS plans,COALESCE(SUM(recipients_used),0) AS used,
        COALESCE(SUM(recipient_capacity),0) AS capacity FROM card_plans WHERE recipient_capacity>0`);
      const count = status => Number(states.find(row => row.status === status)?.total ?? 0);
      return { pendingOrders: count('pending'), reviewOrders: count('review'), activePlans: Number(plans.plans),
        recipientsUsed: Number(plans.used), recipientsCapacity: Number(plans.capacity) };
    }
    const orders = (await store.allOrders()).filter(order => order.provider !== 'grant');
    const plans = (await store.allPlans()).filter(plan => plan.capacity > 0);
    return { pendingOrders: orders.filter(order => order.status === 'pending').length, reviewOrders: orders.filter(order => order.status === 'review').length,
      activePlans: plans.length, recipientsUsed: plans.reduce((sum, plan) => sum + plan.used, 0),
      recipientsCapacity: plans.reduce((sum, plan) => sum + plan.capacity, 0) };
  }

  async function giftRows({ page, terms, status }) {
    const at = now();
    if (mysql('GIFTS_STORAGE')) {
      const where = ['1=1'];
      const values = [];
      for (const term of terms) {
        where.push(`CONCAT_WS(' ',g.slug,g.id,u.email,u.name,JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.title'))) LIKE ? ESCAPE '!'`);
        values.push('%' + term.replace(/[!%_]/g, '!$&') + '%');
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
        WHERE ${where.join(' AND ')}`;
      const [[count]] = await mysqlClient.execute(`SELECT COUNT(*) AS total ${scope}`, values);
      const [rows] = await mysqlClient.execute(`SELECT g.id,g.slug,g.user_id,g.created_at,g.expires_at,g.reply_count,
        JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.title')) AS title, JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.recipientMode')) AS mode,
        COALESCE(JSON_LENGTH(g.payload,'$.recipients'),0) AS recipients, JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.revokedAt')) AS revoked_at,
        JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.cardPlan.designId')) AS plan_design, v.design_id, u.email, u.name,
        m.status AS moderation, m.revision AS moderation_revision
        ${scope} ORDER BY g.created_at DESC,g.id DESC LIMIT ? OFFSET ?`, [...values, PAGE_SIZE, (page - 1) * PAGE_SIZE]);
      return { total: Number(count.total), items: rows.map(row => ({
        id: row.id, slug: row.slug, title: row.title, ownerId: row.user_id, ownerEmail: row.email, ownerName: row.name,
        createdAt: mysqlTimestampToIso(row.created_at), expiresAt: mysqlTimestampToIso(row.expires_at), replies: Number(row.reply_count),
        mode: row.mode && row.mode !== 'null' ? row.mode : 'manual', recipients: Number(row.recipients),
        designId: row.plan_design && row.plan_design !== 'null' ? row.plan_design : row.design_id,
        status: giftStatus({ revokedAt: row.revoked_at && row.revoked_at !== 'null' ? row.revoked_at : null, expiresAt: mysqlTimestampToIso(row.expires_at) }, at),
        moderation: { status: row.moderation ?? 'active', revision: Number(row.moderation_revision ?? 0) },
      })) };
    }
    const gifts = (await jsonGifts()).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    const owners = await userMap(gifts.map(gift => gift.userId));
    const states = await Promise.all(gifts.map(async gift => (await moderation?.state(gift.id)) ?? { status: 'active', revision: 0 }));
    let rows = gifts.map((gift, index) => ({ id: gift.id, slug: gift.slug, title: gift.title, ownerId: gift.userId,
      ownerEmail: owners.get(gift.userId)?.email ?? null, ownerName: owners.get(gift.userId)?.name ?? null, createdAt: gift.createdAt,
      expiresAt: gift.expiresAt, replies: gift.replyCount ?? 0, mode: gift.recipientMode ?? 'manual', recipients: gift.recipients?.length ?? 0,
      designId: gift.cardPlan?.designId ?? designsRepository.read().versions[gift.designVersionId]?.designId ?? null,
      status: giftStatus(gift, at), moderation: { status: states[index].status, revision: states[index].revision } }));
    if (terms.length) rows = rows.filter(row => terms.every(term => folded([row.slug, row.id, row.title, row.ownerEmail, row.ownerName].join(' ')).includes(term)));
    if (status) rows = rows.filter(row => status === 'blocked' ? row.moderation.status === 'blocked'
      : row.status === status && (status !== 'active' || row.moderation.status !== 'blocked'));
    return { total: rows.length, items: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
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
    async dashboard(actor, query) {
      requireAdminPermission(actor, 'operations');
      const days = Number(query.get('days') || 30);
      if (![7, 30, 90].includes(days)) throw localizedError(400, 'errors.validation');
      const [rows, counts, state] = await Promise.all([series(days), totals(), service.state()]);
      const sum = key => rows.reduce((total, row) => total + row[key], 0);
      return { days, timeZone: 'Asia/Ho_Chi_Minh', series: rows, payment: state.payment, active: state.active, enabled: state.settings.enabled,
        totals: { ...counts, revenueVnd: sum('revenueVnd'), testRevenueVnd: sum('testRevenueVnd'), paidOrders: sum('orders'),
          gifts: sum('gifts'), accounts: sum('accounts') } };
    },
    async gifts(actor, query) {
      requireAdminPermission(actor, 'moderation');
      const filters = pageQuery(query);
      const { total, items } = await giftRows(filters);
      const plans = new Map((await store.available() ? await store.plansForDesigns([...new Set(items.map(item => item.designId).filter(Boolean))]) : [])
        .map(plan => [plan.designId, plan]));
      return { pagination: { page: filters.page, pageSize: PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) },
        items: items.map(item => ({ ...item, plan: plans.has(item.designId) ? cardPlanView({ ...plans.get(item.designId), paid: plans.get(item.designId).capacity > 0 }) : null })) };
    },
    async moderateGift(actor, giftId, input) {
      requireAdminPermission(actor, 'moderation');
      if (!moderation?.transitionGift) throw localizedError(503, 'errors.unavailable');
      if (store.mode === 'mysql' && !(await store.available())) throw localizedError(503, 'cardPlan.error.migration');
      return moderation.transitionGift(actor, giftId, input);
    },
  };
}
