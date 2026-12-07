import { localizedError } from '../../shared/http.mjs';
import { mysqlDate } from '../../infrastructure/mysql/datetime.mjs';

const invalid = () => localizedError(422, 'errors.validation');
const conflict = () => localizedError(409, 'cardPlan.error.orderState');
function note(value) {
  if (typeof value !== 'string' || value.trim().length < 5 || value.length > 500) throw invalid();
  return value.trim();
}

// Financial cases apply to merchant orders. A capacity exception can have
// verified funds (reference) without having credited any seats.
export async function refundCase(client, orderId, actor, input, now, decide = false) {
  return client.withTransaction(async tx => {
    const [[scope]] = await tx.execute('SELECT plan_id FROM card_plan_orders WHERE id=?', [orderId]);
    if (!scope) throw localizedError(404, 'errors.payment.notFound');
    const [[plan]] = await tx.execute('SELECT * FROM card_plans WHERE id=? FOR UPDATE', [scope.plan_id]);
    const [[order]] = await tx.execute('SELECT * FROM card_plan_orders WHERE id=? FOR UPDATE', [orderId]);
    if (!decide && order.owner_id !== actor.sub) throw localizedError(404, 'errors.payment.notFound');
    if (order.provider !== 'payos' || order.is_test || !order.provider_reference ||
      !['paid', 'review'].includes(order.status)) throw conflict();
    const [[prior]] = await tx.execute('SELECT * FROM card_plan_refund_cases WHERE order_id=? FOR UPDATE', [orderId]);
    if (!decide) {
      const reason = note(input?.reason);
      if (prior && prior.reason !== reason) throw conflict();
      if (!prior) await tx.execute('INSERT INTO card_plan_refund_cases(order_id,reason,requested_at) VALUES (?,?,?)',
        [orderId, reason, mysqlDate(now)]);
      return { decision: prior?.decision ?? 'requested' };
    }
    if (!prior) throw conflict();
    const decision = input?.decision, decisionNote = note(input?.note);
    if (!['declined', 'refunded'].includes(decision)) throw invalid();
    const amount = input.amountVnd, seats = input.revokeSeats, reference = input.reference || null;
    if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(seats) || seats < 0 ||
      seats > order.recipients_added || (decision === 'declined' && (amount !== 0 || seats !== 0 || reference)) ||
      (decision === 'refunded' && (amount < 1 || amount > order.amount_vnd || typeof reference !== 'string' ||
        !/^[A-Za-z0-9:._-]{1,100}$/.test(reference)))) throw invalid();
    if (prior.decision !== 'requested') {
      if (prior.decision !== decision || prior.refund_reference !== reference || prior.refund_vnd !== amount ||
        prior.revoked_seats !== seats || prior.decision_note !== decisionNote) throw conflict();
      return { decision };
    }
    if (seats > plan.recipient_capacity - plan.recipients_used || (order.status !== 'paid' && seats)) throw conflict();
    if (seats) await tx.execute('UPDATE card_plans SET recipient_capacity=recipient_capacity-?,updated_at=? WHERE id=?',
      [seats, mysqlDate(now), plan.id]);
    try {
      await tx.execute(`UPDATE card_plan_refund_cases SET decision=?,decision_note=?,actor_id=?,decided_at=?,
        refund_vnd=?,revoked_seats=?,refund_reference=? WHERE order_id=?`,
      [decision, decisionNote, actor.sub, mysqlDate(now), amount, seats, reference, orderId]);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') throw localizedError(409, 'cardPlan.error.refundReferenceUsed');
      throw error;
    }
    return { decision };
  });
}
