import { localizedError, sendJson } from '../../shared/http.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { fields } from '../designs/errors.mjs';
import { approveSeller, seller, subscribe } from './subscription.mjs';
import { ownedWork, workSummary } from './works.mjs';

export function registerMembership(router, { post, workIntake, store, payments, activeSender, principal }) {
  router.on('GET', '/creator/membership', async ({ req, res }) => {
    const actor = await principal(req);
    if (actor.role !== 'sender') throw localizedError(403, 'errors.forbidden');
    const status = await store.read(state => {
      const { profiles, subscription, profileIntake, accepting, sales, annualFeeVnd, feeBps, paymentReady } = state.flags;
      return { ...seller(state, actor.sub), annualFeeVnd, paymentReady,
        subscriptionEnabled: subscription && profiles && profileIntake && accepting && paymentReady && annualFeeVnd !== null,
        salesEnabled: sales && state.flags.publicationIntake && accepting && feeBps !== null && paymentReady };
    });
    sendJson(res, 200, { ...status, viewerId: actor.sub });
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
  post('/admin/community/seller', async (state, actor, input, { tx }) => {
    if (typeof input.userId !== 'string' || (input.decision === 'approve' && !(await activeSender(input.userId, tx)))) throw localizedError(403, 'errors.forbidden');
    return approveSeller(state, actor, input);
  }, 'finance');
  post('/creator/subscribe', (state, actor, input) =>
    payments.start(state, subscribe(state, actor, input, state.flags.annualFeeVnd)));
  workIntake('/creator/works/:id/price', (state, actor, input, { params }) => {
    fields(input, ['expectedRevision', 'priceVnd']);
    const work = ownedWork(state, actor, params.id, input.expectedRevision);
    const { priceVnd } = input;
    if (!Number.isSafeInteger(priceVnd) || priceVnd < 0 || priceVnd > 999999999) throw localizedError(422, 'errors.validation');
    if (priceVnd && (!state.flags.sales || !state.flags.publicationIntake || !state.flags.paymentReady ||
        state.flags.feeBps === null || !seller(state, actor.sub).canSell)) throw localizedError(403, 'errors.forbidden');
    const revision = work.revision + 1;
    state.audit.push({ type: 'price', actorId: actor.sub, workId: work.id, before: work.priceVnd,
      after: priceVnd, at: new Date().toISOString(), revision });
    Object.assign(work, { priceVnd, revision, status: 'draft', reason: '', versionId: null });
    return { work: workSummary(work) };
  });
}
