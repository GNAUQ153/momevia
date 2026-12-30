import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';

// The caller serializes the verified order, license and ledger in one transaction.
const money = (n, min = 1) => Number.isSafeInteger(n) && n >= min && n <= 999_999_999;
const validRate = value => Number.isSafeInteger(value) && value >= 0 && value <= 500;
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,190}$/.test(value);
const now = () => new Date().toISOString();

function fail(status, code) {
  const key = { 401: 'errors.unauthorized', 403: 'errors.forbidden', 404: 'errors.notFound' }[status] ?? 'errors.validation';
  throw Object.assign(localizedError(status, key), { code });
}
const invalid = () => fail(422, 'LEDGER_INVALID');
const conflict = () => fail(409, 'LEDGER_CONFLICT');
const forbidden = () => fail(403, 'LEDGER_FORBIDDEN');
const missing = () => fail(404, 'LEDGER_NOT_FOUND');

function check(actor, input, keys, role = 'admin') {
  if (!id(actor?.sub)) fail(401, 'CREATOR_AUTH_REQUIRED');
  if (actor.role !== role) forbidden();
  if (!input || Object.getPrototypeOf(input) !== Object.prototype ||
    Object.keys(input).length !== keys.length || !keys.every(key => Object.hasOwn(input, key))) invalid();
  if (keys.includes('eventId') && !id(input.eventId)) invalid();
  if (role === 'admin' && (typeof input.reason !== 'string' || !input.reason.trim() ||
    input.reason.length > 300 || /[\u0000-\u001f\u007f]/u.test(input.reason))) invalid();
}

function safe(value) {
  if (!Number.isSafeInteger(value)) fail(409, 'LEDGER_OVERFLOW');
  return value;
}

const sum = (rows, key) => rows.reduce((n, row) => safe(n + safe(row[key])), 0);

function totals(rows) {
  const grossVnd = sum(rows.filter(row => row.type === 'sale'), 'amountVnd');
  const refundedVnd = Math.abs(sum(rows.filter(row => row.type === 'refund'), 'amountVnd'));
  const revenueVnd = safe(grossVnd - refundedVnd);
  const feeVnd = sum(rows, 'feeVnd');
  const creditedVnd = sum(rows, 'creditedVnd');
  const pendingVnd = sum(rows, 'pendingVnd');
  const net = sum(rows, 'availableVnd');
  const availableVnd = Math.max(0, net);
  const deficitVnd = Math.max(0, -net);
  const heldVnd = sum(rows, 'heldVnd');
  const withdrawnVnd = sum(rows, 'withdrawnVnd');
  const balanced = [grossVnd, revenueVnd, creditedVnd, pendingVnd, feeVnd, heldVnd, withdrawnVnd].every(n => n >= 0) &&
    safe(creditedVnd + feeVnd) === revenueVnd && safe(safe(pendingVnd + net) + safe(heldVnd + withdrawnVnd)) === creditedVnd;
  return { grossVnd, revenueVnd, refundedVnd, feeVnd, creditedVnd, pendingVnd, availableVnd,
    deficitVnd, heldVnd, withdrawnVnd, balanced };
}

function payoutView({ id, ownerId, amountVnd, status, createdAt, updatedAt }) {
  return { id, ownerId, amountVnd, status, createdAt, updatedAt };
}

export function statement(state, ownerId) {
  if (!id(ownerId)) invalid();
  const entries = state.ledger.filter(row => row.ownerId === ownerId);
  const payouts = state.payouts.filter(row => row.ownerId === ownerId).map(payoutView);
  const balance = totals(entries);
  balance.balanced &&= balance.heldVnd === sum(payouts.filter(row => ['held', 'unknown'].includes(row.status)), 'amountVnd') &&
    balance.withdrawnVnd === sum(payouts.filter(row => row.status === 'paid'), 'amountVnd');
  return { ...balance, entries: entries.map(({ eventId, ...entry }) => entry), payouts };
}

function account(state, ownerId) {
  const balance = statement(state, ownerId);
  if (!balance.balanced) fail(409, 'LEDGER_UNBALANCED');
  return balance;
}

function append(state, data, actor, reason) {
  const row = { id: randomUUID(), at: now(), feeVnd: 0, creditedVnd: 0, pendingVnd: 0,
    availableVnd: 0, heldVnd: 0, withdrawnVnd: 0, ...data };
  const rows = account(state, row.ownerId).entries;
  if (!totals([...rows, row]).balanced) fail(409, 'LEDGER_UNBALANCED');
  state.ledger.push(row);
  state.audit.push({ type: 'ledger', targetId: row.id, actorId: actor?.sub ?? null, ownerId: row.ownerId,
    decision: row.type, reason, at: row.at });
  return { ...row };
}

function replay(state, actor, input, facts) {
  const row = state.ledger.find(entry => entry.eventId === input.eventId);
  if (!row) return null;
  const audit = state.audit.find(item => item.type === 'ledger' && item.targetId === row.id);
  if (audit?.actorId !== actor.sub || audit.reason !== input.reason ||
    Object.entries(facts).some(([key, value]) => row[key] !== value)) conflict();
  return { ...row };
}

export function costFor(state, workId) {
  const row = state.costs.findLast(item => item.workId === workId);
  return row ? { ...row } : null;
}

// A configured 0% is valid. An absent rate cannot be used to sell a product.
export function salesConfigured(flags) {
  return flags?.sales === true && flags.profiles === true && flags.publish === true &&
    flags.paymentReady !== false && validRate(flags.feeBps);
}

// Apply cost once to the oldest remaining revenue. Preserve each sale's rate and floor only the final VND total.
function feeCeiling(rows, costVnd) {
  const refunds = new Map();
  for (const row of rows) {
    if (row.type === 'refund') refunds.set(row.orderId, safe((refunds.get(row.orderId) ?? 0) - row.amountVnd));
  }
  let remaining = BigInt(costVnd);
  let weighted = 0n;
  for (const row of rows) {
    if (row.type !== 'sale') continue;
    const net = BigInt(row.amountVnd) - BigInt(refunds.get(row.orderId) ?? 0);
    if (net < 0n || !validRate(row.feeBps)) conflict();
    const applied = remaining < net ? remaining : net;
    remaining -= applied;
    weighted += (net - applied) * BigInt(row.feeBps);
  }
  return safe(Number(weighted / 10_000n));
}

function workRows(state, workId, ownerId) {
  const rows = state.ledger.filter(row => row.workId === workId);
  if (rows.some(row => row.ownerId !== ownerId)) conflict();
  return rows;
}

export function approveCost(state, admin, input) {
  check(admin, input, ['workId', 'costVnd', 'sourceId', 'expectedRevision', 'reason']);
  const { workId, costVnd, sourceId, expectedRevision, reason } = input;
  if (!id(workId) || !money(costVnd, 0) || !id(sourceId) ||
    !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 0xFFFFFFFF) invalid();
  // One approved cost per product. A bundle never inherits
  // component costs, and evidence cannot be claimed by a second product.
  const work = state.works.find(item => item.id === workId) ??
    state.bundleVersions?.find(item => item.workId === workId);
  if (!work) missing();
  const { ownerId } = work;
  if (admin.sub === ownerId) forbidden();
  const prior = costFor(state, workId);
  if ((prior?.revision ?? 0) !== expectedRevision || (prior && prior.ownerId !== ownerId)) conflict();
  if (state.costs.some(row => row.workId !== workId && row.sourceId.toLowerCase() === sourceId.toLowerCase()))
    fail(409, 'COST_SOURCE_USED');
  const revision = expectedRevision + 1;
  const rows = workRows(state, workId, ownerId);
  const cost = { workId, ownerId, costVnd, sourceId, revision, reason, actorId: admin.sub, at: now() };
  if (prior) {
    const feeVnd = Math.min(0, feeCeiling(rows, costVnd) - sum(rows, 'feeVnd'));
    const credit = Math.abs(feeVnd);
    append(state, { type: 'adjustment', ownerId, workId, costRevision: revision, amountVnd: credit,
      feeVnd, creditedVnd: credit, pendingVnd: credit }, admin, reason);
  }
  state.costs.push(cost);
  state.audit.push({ type: 'cost', actorId: admin.sub, workId, revision, decision: prior ? 'correct' : 'approve',
    sourceId, costVnd, reason, at: cost.at });
  return { ...cost };
}

export function recordSale(state, order) {
  if (!order || typeof order !== 'object') invalid();
  const { id: orderId, workId, ownerId, amountVnd, feeBps, costRevision } = order;
  if (order.status !== 'paid' || ![orderId, workId, ownerId].every(id) || !money(amountVnd) ||
    !validRate(feeBps) || !Number.isSafeInteger(costRevision)) invalid();
  if (!id(order.buyerId) || order.buyerId === ownerId || order.environment !== 'payos') forbidden();
  const sale = { type: 'sale', orderId, workId, ownerId, amountVnd, feeBps, costRevision };
  const bundle = order.kind === 'bundle';
  if (bundle) {
    if (!id(order.versionId)) forbidden();
    Object.assign(sale, { kind: 'bundle', versionId: order.versionId });
  }
  const prior = state.ledger.find(row => row.type === 'sale' && row.orderId === orderId);
  if (prior) {
    if (Object.keys(sale).some(key => sale[key] !== prior[key])) conflict();
    return { ...prior };
  }
  const cost = costFor(state, workId);
  if (!cost || cost.ownerId !== ownerId || cost.revision !== costRevision ||
    !(bundle ? state.bundles : state.works)?.some(work => work.id === workId && work.ownerId === ownerId)) conflict();
  const rows = workRows(state, workId, ownerId);
  // Only collect this sale's marginal fee. An earlier correction or waiver cannot be billed retroactively.
  const feeVnd = feeCeiling([...rows, sale], cost.costVnd) - feeCeiling(rows, cost.costVnd);
  const creditedVnd = amountVnd - feeVnd;
  return append(state, { ...sale, feeVnd, creditedVnd, pendingVnd: creditedVnd }, null, 'verified_payos');
}

export function refund(state, admin, input) {
  check(admin, input, ['orderId', 'amountVnd', 'eventId', 'reason']);
  const { orderId, amountVnd, eventId, reason } = input;
  if (!id(orderId) || !money(amountVnd)) invalid();
  const sale = state.ledger.find(row => row.type === 'sale' && row.orderId === orderId);
  if (!sale) missing();
  const { ownerId, workId } = sale;
  if (admin.sub === ownerId || state.orders.find(order => order.id === orderId)?.buyerId === admin.sub) forbidden();
  const reversal = { type: 'refund', orderId, workId, ownerId, amountVnd: -amountVnd, eventId };
  const repeat = replay(state, admin, input, reversal);
  if (repeat) return repeat;
  const cost = costFor(state, workId);
  if (!cost || cost.ownerId !== ownerId) conflict();
  const rows = workRows(state, workId, ownerId);
  const feeVnd = Math.min(0, feeCeiling([...rows, reversal], cost.costVnd) - sum(rows, 'feeVnd'));
  const creditedVnd = -amountVnd - feeVnd;
  // Released funds, including completed payouts, can produce a deficit. Never unwind a hold or a paid transfer.
  const { entries, pendingVnd, availableVnd } = account(state, ownerId);
  const released = entries.findLastIndex(row => row.type === 'release') > entries.findIndex(row => row.id === sale.id);
  // A cost correction may have credited pending funds after this sale was released.
  // Apply the available balance first for released sales and consume any residual credit before recording debt.
  const pending = Math.max(-pendingVnd, Math.min(0, creditedVnd + (released ? availableVnd : 0)));
  return append(state, { ...reversal, costRevision: cost.revision, feeVnd, creditedVnd,
    pendingVnd: pending, availableVnd: creditedVnd - pending }, admin, reason);
}

export function release(state, admin, input) {
  check(admin, input, ['ownerId', 'eventId', 'reason']);
  const { ownerId, eventId, reason } = input;
  if (!id(ownerId)) invalid();
  if (ownerId === admin.sub) forbidden();
  const repeat = replay(state, admin, input, { type: 'release', ownerId });
  if (repeat) return repeat;
  const { pendingVnd } = account(state, ownerId);
  if (!pendingVnd) conflict();
  return append(state, { type: 'release', ownerId, eventId, amountVnd: pendingVnd,
    pendingVnd: -pendingVnd, availableVnd: pendingVnd }, admin, reason);
}

export function requestPayout(state, actor, input) {
  check(actor, input, ['amountVnd', 'mutationId'], 'sender');
  const { amountVnd, mutationId } = input;
  if (!money(amountVnd) || !id(mutationId)) invalid();
  const ownerId = actor.sub;
  const prior = state.payouts.find(row => row.ownerId === ownerId && row.mutationId === mutationId);
  if (prior) {
    if (prior.amountVnd !== amountVnd) conflict();
    return { payout: payoutView(prior) };
  }
  if (!state.flags?.payouts || state.flags.accepting === false) forbidden();
  if (amountVnd > account(state, ownerId).availableVnd) fail(409, 'PAYOUT_INSUFFICIENT');
  const at = now();
  const payout = { id: randomUUID(), ownerId, mutationId, amountVnd, status: 'held', createdAt: at, updatedAt: at };
  append(state, { type: 'hold', ownerId, payoutId: payout.id, amountVnd,
    availableVnd: -amountVnd, heldVnd: amountVnd }, actor, 'payout_request');
  state.payouts.push(payout);
  return { payout: payoutView(payout) };
}

export function decidePayout(state, admin, input) {
  check(admin, input, ['id', 'decision', 'eventId', 'reason']);
  const { id: payoutId, decision, eventId, reason } = input;
  if (!id(payoutId) || !['paid', 'unknown', 'failed'].includes(decision)) invalid();
  const payout = state.payouts.find(row => row.id === payoutId);
  if (!payout) missing();
  const { ownerId, amountVnd } = payout;
  if (admin.sub === ownerId) forbidden();
  if (replay(state, admin, input, { type: decision, payoutId, ownerId })) return { payout: payoutView(payout) };
  if (!['held', 'unknown'].includes(payout.status) || payout.status === decision) conflict();
  // Only an already outstanding transfer may be reconciled after a deficit appears.
  if (payout.status === 'held' && decision !== 'failed' && account(state, ownerId).deficitVnd) conflict();
  const entry = append(state, { type: decision, ownerId, eventId, payoutId, amountVnd,
    heldVnd: decision === 'unknown' ? 0 : -amountVnd, withdrawnVnd: decision === 'paid' ? amountVnd : 0,
    availableVnd: decision === 'failed' ? amountVnd : 0 }, admin, reason);
  Object.assign(payout, { status: decision, updatedAt: entry.at });
  return { payout: payoutView(payout) };
}
