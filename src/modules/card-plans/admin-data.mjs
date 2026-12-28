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
import { giftRecipientFilters, giftEditFilters, giftPageSizes, giftSearchText, giftSortDirections, giftSorts } from '../../../web/js/shared/admin-gift-search.js';
import { rankCatalogUsage } from './catalog-usage.mjs';

const VN_OFFSET_MS = 7 * 3600_000;
// Top mục kho dùng nhiều nhất phải đọc nội dung mọi thiệp đã gửi: giữ kết quả 10 phút, đọc theo lô 200 thiệp.
const USAGE_TTL_MS = 10 * 60_000;
const USAGE_BATCH = 200;
const giftStatuses = ['active', 'expired', 'revoked', 'blocked'];
// Thứ tự sắp xếp của bảng Thiệp đã gửi; khớp các chỉ mục ở migration 055 (khóa chính id luôn ở cuối chỉ mục).
const sortKeys = { created: ['created_at', 'id'], expires: ['expires_at', 'id'], replies: ['reply_count', 'created_at', 'id'] };
const vnDay = value => new Date(Date.parse(value) + VN_OFFSET_MS).toISOString().slice(0, 10);
const safeJson = value => { try { return JSON.parse(value); } catch { return null; } };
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
  const size = Number(query.get('size') || giftPageSizes[0]);
  const sort = query.get('sort') || giftSorts[0];
  const dir = query.get('dir') || giftSortDirections[0];
  if (!Number.isSafeInteger(page) || page < 1 || text.length > 160 || (status && !giftStatuses.includes(status)) ||
      !giftRecipientFilters.includes(mode) || !giftEditFilters.includes(edits) || !giftPageSizes.includes(size) ||
      !giftSorts.includes(sort) || !giftSortDirections.includes(dir))
    throw localizedError(400, 'errors.validation');
  return { page, size, sort, dir, terms: folded(text).split(/\s+/).filter(Boolean), status, mode, edits };
}

export function createCardPlanAdmin({ service, store, mysqlClient, env = process.env, designsRepository, users, logins, studioDays, moderation, giftService, catalog, now = Date.now }) {
  const mysql = key => env[key] === 'mysql';
  let usageCache = null;
  let usagePending = null;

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

  // Danh sách thiệp cho bảng quản trị. counts đếm từng trạng thái theo các bộ lọc còn lại (từ khóa, người nhận,
  // lượt sửa) để thẻ trạng thái hiện số thiệp sẽ thấy khi bấm vào. Thứ tự luôn có g.id cuối để trang ổn định.
  async function giftRows({ page, size, sort, dir, terms, status, mode, edits }, systemLimit) {
    const at = now();
    if (mysql('GIFTS_STORAGE')) {
      const where = ['1=1'];
      const values = [];
      // Migration 055 thêm cột sinh có chỉ mục cho trạng thái thu hồi và người nhận. Chưa chạy migration thì
      // dùng biểu thức JSON tương đương, nên bản code này deploy được trước khi cập nhật cơ sở dữ liệu.
      const { moderation: hasModeration, adminIndexes } = await giftSchema();
      const title = `COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.title')),''), JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.templateTitle')))`;
      const recipientMode = adminIndexes ? 'g.admin_recipient_mode'
        : `COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.recipientMode')),'null'),'manual')`;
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
      // Thiệp không có khóa revokedAt cho JSON_TYPE ra NULL: phải quy về '' để NOT revoked vẫn là TRUE,
      // nếu không các thiệp đó rơi khỏi cả bộ lọc Đang mở lẫn Hết hạn. Cột admin_revoked dùng đúng biểu thức này.
      const revoked = adminIndexes ? '(g.admin_revoked=1)' : "(COALESCE(JSON_TYPE(JSON_EXTRACT(g.payload,'$.revokedAt')),'') = 'STRING')";
      const conditions = {
        blocked: "m.status='blocked'",
        revoked: `${revoked}`,
        expired: `NOT ${revoked} AND g.expires_at<=?`,
        active: `NOT ${revoked} AND g.expires_at>? AND COALESCE(m.status,'active')<>'blocked'`,
      };
      const timed = key => ['expired', 'active'].includes(key) ? [nowSql] : [];
      const moderationJoin = hasModeration ? 'LEFT JOIN gift_moderation m ON m.gift_id=g.id'
        : 'LEFT JOIN (SELECT NULL AS gift_id, NULL AS status, 0 AS revision) m ON FALSE';
      const ownerJoins = 'LEFT JOIN users u ON u.id=g.user_id LEFT JOIN design_versions v ON v.id=g.design_version_id';
      const condition = `WHERE ${where.join(' AND ')}${search.clause}`;
      const filtered = `FROM gifts g ${ownerJoins} ${moderationJoin} ${condition}`;
      values.push(...search.values);
      // Tổng và số theo từng trạng thái trong cùng một lần quét. Không tìm theo từ khóa thì bỏ hai bảng người
      // gửi và phiên bản thiết kế (chỉ phần tìm kiếm cần), để MySQL đếm thẳng trên chỉ mục trạng thái.
      const tally = giftStatuses.map(key => `SUM(CASE WHEN ${conditions[key]} THEN 1 ELSE 0 END) AS n_${key}`).join(',');
      const counted = terms.length ? filtered : `FROM gifts g ${moderationJoin} ${condition}`;
      const [[count]] = await mysqlClient.execute(`SELECT COUNT(*) AS total,${tally} ${counted}`,
        [...giftStatuses.flatMap(timed), ...values]);
      const counts = { all: Number(count.total), ...Object.fromEntries(giftStatuses.map(key => [key, Number(count['n_' + key] ?? 0)])) };
      const total = status ? counts[status] : counts.all;
      const scope = status ? `${filtered} AND (${conditions[status]})` : filtered;
      values.push(...(status ? timed(status) : []));
      const resolvedPage = Math.min(page, Math.max(1, Math.ceil(total / size)));
      // Mọi cột của ORDER BY cùng một chiều và khớp thứ tự chỉ mục (migration 055), để MySQL đọc theo chỉ mục thay vì sắp lại.
      const direction = dir === 'asc' ? 'ASC' : 'DESC';
      const order = sortKeys[sort].map(column => `g.${column} ${direction}`).join(',');
      const [rows] = await mysqlClient.execute(`SELECT g.id,g.slug,g.user_id,g.created_at,g.expires_at,g.reply_count,
        ${title} AS title, ${recipientMode} AS mode,
        COALESCE(JSON_LENGTH(g.payload,'$.recipients'),0) AS recipients, JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.revokedAt')) AS revoked_at,
        JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.cardPlan.designId')) AS plan_design, v.design_id, u.email, u.name,
        m.status AS moderation, m.revision AS moderation_revision,
        ${editable} AS editable,
        JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.available_edit')) AS available_edit,
        JSON_LENGTH(g.payload,'$.contentEdits') AS edited
        ${scope} ORDER BY ${order} LIMIT ? OFFSET ?`, [...values, size, (resolvedPage - 1) * size]);
      return { total, counts, page: resolvedPage, items: rows.map(row => ({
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
    const inStatus = (row, key) => key === 'blocked' ? row.moderation.status === 'blocked'
      : row.status === key && (key !== 'active' || row.moderation.status !== 'blocked');
    const counts = { all: rows.length, ...Object.fromEntries(giftStatuses.map(key => [key, rows.filter(row => inStatus(row, key)).length])) };
    if (status) rows = rows.filter(row => inStatus(row, status));
    const sign = dir === 'asc' ? 1 : -1;
    const fields = { created_at: 'createdAt', expires_at: 'expiresAt', reply_count: 'replies', id: 'id' };
    rows.sort((a, b) => {
      for (const field of sortKeys[sort].map(column => fields[column])) {
        const order = field === 'replies' ? a.replies - b.replies : String(a[field] ?? '').localeCompare(String(b[field] ?? ''));
        if (order) return sign * order;
      }
      return 0;
    });
    const resolvedPage = Math.min(page, Math.max(1, Math.ceil(rows.length / size)));
    return { total: rows.length, counts, page: resolvedPage, items: rows.slice((resolvedPage - 1) * size, resolvedPage * size) };
  }
  // Migration nào đã chạy. Đã có thì nhớ luôn; chưa có thì hỏi lại sau một phút, để chạy migration trên
  // production xong không cần khởi động lại Backend.
  let schemaState = { moderation: false, adminIndexes: false, checkedAt: -Infinity };
  // Thiết kế Card Studio của từng thiệp đã gửi (gồm cả thiệp hết hạn, thu hồi, bị chặn).
  async function* sentDesigns() {
    if (!mysql('GIFTS_STORAGE')) {
      for (const gift of await jsonGifts()) yield gift?.documentSnapshot?.cardStudio;
      return;
    }
    let after = '';
    for (;;) {
      const [rows] = await mysqlClient.execute(`SELECT id,JSON_EXTRACT(payload,'$.documentSnapshot.cardStudio') AS design
        FROM gifts WHERE id>? ORDER BY id LIMIT ${USAGE_BATCH}`, [after]);
      for (const row of rows) yield typeof row.design === 'string' ? safeJson(row.design) : row.design;
      if (rows.length < USAGE_BATCH) return;
      after = rows.at(-1).id;
    }
  }

  async function computeUsage() {
    const designs = [];
    for await (const design of sentDesigns()) designs.push(design);
    const items = catalog ? await catalog.usageItems() : [];
    return { ...rankCatalogUsage(designs, items), computedAt: new Date(now()).toISOString() };
  }

  async function giftSchema() {
    if ((schemaState.moderation && schemaState.adminIndexes) || now() - schemaState.checkedAt < 60_000) return schemaState;
    const [rows] = await mysqlClient.execute(
      "SELECT version FROM schema_migrations WHERE version IN ('029_gift_moderation','055_gift_admin_indexes')");
    const versions = new Set(rows.map(row => row.version));
    schemaState = { moderation: versions.has('029_gift_moderation'), adminIndexes: versions.has('055_gift_admin_indexes'), checkedAt: now() };
    return schemaState;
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
    async catalogUsage(actor) {
      requireAdminPermission(actor, 'operations');
      if (usageCache && now() - usageCache.at < USAGE_TTL_MS) return usageCache.value;
      // Nhiều admin mở cùng lúc chỉ đọc một lần.
      usagePending ??= computeUsage().then(value => {
        usageCache = { at: now(), value };
        return value;
      }).finally(() => { usagePending = null; });
      return usagePending;
    },
    async gifts(actor, query) {
      requireAdminPermission(actor, 'moderation');
      const filters = pageQuery(query);
      const editSettings = await giftService?.contentEditSettings() ?? defaultGiftEditSettings();
      const { total, counts, items, page } = await giftRows(filters, editSettings.available_edit);
      const plans = new Map((await store.available() ? await store.plansForDesigns([...new Set(items.map(item => item.designId).filter(Boolean))]) : [])
        .map(plan => [plan.designId, plan]));
      return { editSettings, counts, pagination: { page, pageSize: filters.size, total, totalPages: Math.max(1, Math.ceil(total / filters.size)) },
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
