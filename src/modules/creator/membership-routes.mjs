import { localizedError, sendJson } from '../../shared/http.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { fields } from '../designs/errors.mjs';
import { approveSeller, seller, settleSubscription, subscribe } from './subscription.mjs';
import { ownedWork, workSummary } from './works.mjs';

// No external payment adapter. QA must opt in with an isolated data root and an explicit loopback origin.
export function simulationFlags(env) {
  const coherent = ['IDENTITY_STORAGE', 'GIFTS_STORAGE', 'SUPPORT_STORAGE'].every(key =>
    (env[key] || 'json') === (env.DESIGNS_STORAGE || 'json'));
  const simulation = coherent && env.NODE_ENV === 'test' && env.CREATOR_SIMULATION === 'true' &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(env.PUBLIC_BASE_URL) && Boolean(env.MOMEVIA_DATA_DIR?.trim()) &&
    (!env.HOST || env.HOST === '127.0.0.1') && env.PAYMENT_ENABLED !== 'true' && env.PAYMENT_LIVE_ENABLED !== 'true' &&
    !env.RAILWAY_ENVIRONMENT && (env.DESIGNS_STORAGE !== 'mysql' ||
      (env.MYSQL_HOST === '127.0.0.1' && /^momevia_creator_qa_[a-z0-9_]+$/.test(env.MYSQL_DATABASE)));
  const fee = Number(env.CREATOR_QA_ANNUAL_VND);
  return { simulation, subscription: simulation && env.CREATOR_PROFILES === 'true' && env.CREATOR_SUBSCRIPTION === 'true' &&
    Number.isSafeInteger(fee) && fee > 0 && fee <= 999999999 };
}

export function registerMembership(router, { post, store, flags, activeSender, principal, env }) {
  const fee = flags.subscription ? Number(env.CREATOR_QA_ANNUAL_VND) : null;
  router.on('GET', '/creator/membership', async ({ req, res }) => {
    const actor = await principal(req);
    if (actor.role !== 'sender') throw localizedError(403, 'errors.forbidden');
    const status = await store.read(state => seller(state, actor.sub));
    sendJson(res, 200, { ...status, viewerId: actor.sub, annualFeeVnd: fee });
  });
  router.on('GET', '/admin/community/membership', async ({ req, res }) => {
    const actor = requireAdminPermission(await principal(req), 'finance');
    sendJson(res, 200, await store.read(state => ({
      viewerId: actor.sub,
      profiles: state.profiles.filter(row => row.status === 'active').map(({ userId, handle }) => ({
        userId, handle, eligible: state.versions.some(v => v.ownerId === userId && v.status === 'approved'),
        approved: seller(state, userId).approved, revision: state.approvals.find(a => a.userId === userId)?.revision ?? 0,
      })),
      orders: state.subscriptions.map(({ id, userId, status, expiresAt, amountVnd, reference }) => ({
        id, status: status === 'pending' && Date.parse(expiresAt) <= Date.now() ? 'expired' : status, amountVnd, reference, handle: state.profiles.find(p => p.userId === userId)?.handle,
      })),
    })));
  });
  post('/admin/community/annual-event', async (state, actor, input, { tx }) => {
    const order = state.subscriptions.find(row => row.id === input.orderId);
    if (order && !(await activeSender(order.userId, tx))) throw localizedError(403, 'errors.forbidden');
    if (state.orders.some(row => row.reference === input.reference || row.evidence?.eventId === input.eventId))
      throw localizedError(409, 'errors.validation');
    return settleSubscription(state, actor, input);
  }, 'finance');
  if (!flags.profiles) return;
  post('/admin/community/seller', async (state, actor, input, { tx }) => {
    if (typeof input.userId !== 'string' || (input.decision === 'approve' && !(await activeSender(input.userId, tx)))) throw localizedError(403, 'errors.forbidden');
    return approveSeller(state, actor, input);
  }, 'finance');
  if (flags.subscription) post('/creator/subscribe', (state, actor, input) => subscribe(state, actor, input, fee));
  if (flags.assets) post('/creator/works/:id/price', (state, actor, input, { params }) => {
    fields(input, ['expectedRevision', 'priceVnd']);
    const work = ownedWork(state, actor, params.id, input.expectedRevision);
    const { priceVnd } = input;
    if (!Number.isSafeInteger(priceVnd) || priceVnd < 0 || priceVnd > 999999999) throw localizedError(422, 'errors.validation');
    if (priceVnd && !seller(state, actor.sub).canSell) throw localizedError(403, 'errors.forbidden');
    const revision = work.revision + 1;
    state.audit.push({ type: 'price', actorId: actor.sub, workId: work.id, before: work.priceVnd,
      after: priceVnd, at: new Date().toISOString(), revision });
    Object.assign(work, { priceVnd, revision, status: 'draft', reason: '', versionId: null });
    return { work: workSummary(work) };
  });
}
