import { localizedError } from '../../shared/http.mjs';
import { pageStudioItems, sqlStudioPage, studioQuery } from '../../shared/studio-page.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { entitlementStateSql, legacyOrderGroup } from './entitlement-policy.mjs';

const invalid = () => localizedError(400, 'errors.validation');

function identifier(url, key) {
  const value = url.searchParams.get(key)?.trim() || '';
  if (value && !/^[a-zA-Z0-9:_-]{1,128}$/.test(value)) throw invalid();
  return value;
}

function boundary(url, key, suffix) {
  const date = url.searchParams.get(key) || '';
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(0, 4) < '1000') throw invalid();
  const instant = new Date(date + suffix);
  if (!Number.isFinite(instant.valueOf()) || instant.toISOString().slice(0, 10) !== date) throw invalid();
  return instant.toISOString();
}

export function adminOrderQuery(url) {
  const { page } = studioQuery(url);
  const from = boundary(url, 'from', 'T00:00:00.000Z');
  const to = boundary(url, 'to', 'T23:59:59.999Z');
  if (from && to && from > to) throw invalid();
  return { page, from, to, userId: identifier(url, 'userId'), order: identifier(url, 'order'), provider: identifier(url, 'provider') };
}

function money(value) {
  const amount = Number(value);
  if (value == null || value === '' || !Number.isSafeInteger(amount) || amount < 0)
    throw new Error('Invalid historical order amount');
  return amount;
}

function pageResult({ items, pagination }, summary, storage) {
  return { items, pagination, summary: { currency: 'VND',
    orders: pagination.total, grossVnd: money(summary.grossVnd), active: Number(summary.active),
    inactive: Number(summary.inactive), revoked: Number(summary.revoked) }, storage };
}

export function adminJsonOrders(rows, query) {
  const { userId, order, provider, from, to } = query;
  const data = rows.filter(item => {
    const timestamp = new Date(item.createdAt).valueOf();
    return (!userId || userId === item.userId) && (!order || order === item.id || order === item.providerOrderCode) &&
      (!provider || provider === item.paymentProvider) &&
      (!from || timestamp >= Date.parse(from)) && (!to || timestamp <= Date.parse(to));
  }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id));
  const totals = { grossVnd: 0, active: 0, inactive: 0, revoked: 0 };
  for (const item of data) {
    totals.grossVnd += money(item.grossAmount);
    totals[legacyOrderGroup(item).state]++;
  }
  const result = pageStudioItems(data, { page: query.page, terms: [] });
  return pageResult({ ...result, items: result.items.map(item => ({
    orderId: item.id, userId: item.userId, templateId: item.templateId,
    title: String(item.templateTitle ?? '').slice(0, 120), provider: item.paymentProvider, status: item.status,
    grossVnd: money(item.grossAmount), createdAt: item.createdAt,
    test: item.status === 'demo_paid' ? true : typeof item.isTest === 'boolean' ? item.isTest : null,
    entitlementState: legacyOrderGroup(item).state, refund: null, operatorReview: false,
  })) }, totals, { mode: 'json', entitlementBasis: 'legacy_orders', refundReviewConfigured: false });
}

export async function adminMysqlOrders(client, query) {
  const { userId, order, provider, from, to } = query;
  const conditions = [], values = [];
  function add(value, condition, ...parameters) {
    if (!value) return;
    conditions.push(condition);
    values.push(...parameters);
  }
  add(userId, 'o.user_id=?', userId);
  add(order, `(o.id=? OR EXISTS(SELECT 1 FROM payment_intents pi
    WHERE pi.order_id=o.id AND pi.provider_order_code=?))`, order, order);
  add(provider, 'o.payment_provider=?', provider);
  if (from) add(from, 'o.created_at>=?', mysqlDate(from));
  if (to) add(to, 'o.created_at<=?', mysqlDate(to));
  const entitlement = `CASE WHEN e.id IS NULL THEN 'none' ELSE (${entitlementStateSql}) END`;
  const result = await sqlStudioPage(client, {
    page: query.page,
    scope: `FROM orders o LEFT JOIN templates t ON t.id=o.template_id
      LEFT JOIN template_entitlements e ON e.order_id=o.id
      LEFT JOIN refund_review_requests r ON r.order_id=o.id
      ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}`,
    values, order: 'o.created_at DESC, o.id DESC',
    select: `o.id AS orderId,o.user_id AS userId,o.template_id AS templateId,
      LEFT(COALESCE(NULLIF(NULLIF(o.payload->>'$.templateTitle',''),'null'),t.title,''),120) AS title,
      o.created_at AS createdAt,o.payment_provider AS provider,o.status,o.gross_vnd AS grossVnd,
      o.is_test AS test, ${entitlement} AS entitlementState, r.id AS refundId,r.status AS refundStatus`,
    aggregate: `COUNT(*) AS total,COALESCE(SUM(o.gross_vnd),0) AS grossVnd,
      COALESCE(SUM((${entitlement})='active'),0) AS active,
      COALESCE(SUM((${entitlement})='inactive'),0) AS inactive,
      COALESCE(SUM((${entitlement})='revoked'),0) AS revoked`,
  });
  const items = result.items.map(({ refundId, refundStatus, ...item }) => ({
    ...item, grossVnd: money(item.grossVnd), createdAt: mysqlTimestampToIso(item.createdAt), test: Boolean(item.test),
    refund: refundId ? { id: refundId, status: refundStatus } : null,
    operatorReview: ['momo', 'payos'].includes(item.provider),
  }));
  return pageResult({ ...result, items }, result.summary, { mode: 'mysql', entitlementBasis: 'entitlements', refundReviewConfigured: true });
}
