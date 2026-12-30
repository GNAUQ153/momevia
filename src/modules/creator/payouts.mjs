import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { fields, uuid } from '../designs/errors.mjs';
import { paymentReference } from '../payments/settlement-evidence.mjs';
import { decidePayout, requestPayout } from './ledger.mjs';

const invalid = () => { throw localizedError(422, 'errors.validation'); };
const conflict = () => { throw localizedError(409, 'errors.validation'); };
const unavailable = () => { throw localizedError(503, 'errors.payment.payOsConfig'); };
const accountKey = id => 'creator-beneficiary:' + id;
const result = row => ({ payout: { id: row.id, status: row.status, amountVnd: row.amountVnd } });

async function payoutClient(credentials) {
  const { PayOS } = await import('@payos/node');
  return new PayOS({ ...credentials, timeout: 8000, maxRetries: 0, fetchOptions: { redirect: 'error' } }).payouts;
}

function destination(data) {
  fields(data, ['bankBin', 'accountNumber', 'accountName']);
  const { bankBin, accountNumber, accountName } = data;
  if (typeof bankBin !== 'string' || !/^\d{6}$/.test(bankBin) ||
    typeof accountNumber !== 'string' || !/^\d{4,30}$/.test(accountNumber) ||
    typeof accountName !== 'string' || !/^[\p{L}\p{M} .'-]{2,100}$/u.test(accountName) || !accountName.trim()) invalid();
  return { bankBin, accountNumber, accountName: accountName.trim() };
}

async function inquiry(client, transfer) {
  if (transfer.id) return client.get(transfer.id);
  // Timeout before we received the payout ID. Look up the original reference without resubmitting.
  const page = await client.list({ referenceId: transfer.referenceId, limit: 2 });
  if (page.data?.length !== 1 || page.pagination?.hasMore) return null;
  const id = page.data[0]?.id;
  if (!paymentReference(id)) return null;
  const current = await client.get(id);
  return current?.id === id ? current : null;
}

function evidence(response, row, bank) {
  if (!paymentReference(response?.id) || response.referenceId !== row.transfer.referenceId ||
      (row.transfer.id && row.transfer.id !== response.id) || response.transactions?.length !== 1) return null;
  const tx = response.transactions[0];
  if (!paymentReference(tx?.id) || tx.referenceId !== row.transfer.referenceId || tx.amount !== row.amountVnd ||
      tx.toBin !== bank.bankBin || tx.toAccountNumber !== bank.accountNumber ||
      (row.transfer.transactionId && row.transfer.transactionId !== tx.id)) return null;
  let status = 'unknown';
  if (tx.state === 'SUCCEEDED' && response.approvalState === 'COMPLETED') status = 'paid';
  if (['FAILED', 'CANCELLED', 'REVERSED'].includes(tx.state) &&
      ['FAILED', 'REJECTED', 'CANCELLED', 'COMPLETED'].includes(response.approvalState)) status = 'failed';
  return { id: response.id, transactionId: tx.id, status, state: tx.state,
    reference: paymentReference(tx.reference) ? tx.reference : null };
}

export function creatorPayouts({ config, store, activeSender, payoutFactory = payoutClient }) {
  function adminView(row) {
    const { id, ownerId, amountVnd, status, createdAt, updatedAt } = row;
    const view = { id, ownerId, amountVnd, status, createdAt, updatedAt, providerId: row.transfer?.id ?? null };
    if (row.beneficiary && ['held', 'unknown'].includes(status)) {
      try { view.destination = config.open(accountKey(id), row.beneficiary); }
      catch { view.destination = null; }
    }
    return view;
  }

  function request(state, actor, input) {
    const { destination: data, ...payload } = input;
    const bank = destination(data);
    if (!state.flags.payoutReady) unavailable();
    const receipt = requestPayout(state, actor, payload);
    const row = state.payouts.find(item => item.id === receipt.payout.id);
    if (row.beneficiary) {
      const prior = config.open(accountKey(row.id), row.beneficiary);
      if (Object.keys(bank).some(k => prior[k] !== bank[k])) conflict();
    } else row.beneficiary = config.seal(accountKey(row.id), bank);
    return receipt;
  }

  async function decide(state, actor, input, { tx }) {
    fields(input, ['id', 'decision', 'eventId', 'reason']);
    const { id, decision, eventId } = input;
    uuid(id, 'id');
    uuid(eventId, 'eventId');
    if (!['approve', 'failed', 'check'].includes(decision)) invalid();
    const row = state.payouts.find(item => item.id === id);
    if (!row) throw localizedError(404, 'errors.notFound');
    if (row.ownerId === actor.sub) throw localizedError(403, 'errors.forbidden');
    if (decision === 'failed') {
      if (row.transfer) conflict();
      return decidePayout(state, actor, input);
    }
    const sending = decision === 'approve';
    if (sending && row.transfer?.approvalId === eventId) return result(row);
    if (sending ? row.status !== 'held' || row.transfer : row.status !== 'unknown' || !row.transfer) conflict();
    const channel = config.channel(state.creatorSettings, 'payout', row.transfer?.merchant);
    const bank = destination(config.open(accountKey(id), row.beneficiary));
    if (sending) {
      if (!state.flags.payouts || !state.flags.accepting || !(await activeSender(row.ownerId, tx)))
        throw localizedError(403, 'errors.forbidden');
      decidePayout(state, actor, { ...input, decision: 'unknown' });
      row.transfer = { approvalId: eventId, merchant: channel.merchant, referenceId: id.replaceAll('-', '') };
    }
    // Build the SDK before commit so local initialization errors roll back the hold transition.
    let client;
    try { client = await payoutFactory(channel.credentials); } catch { unavailable(); }
    if (!client || typeof client.create !== 'function' || typeof client.get !== 'function') unavailable();
    // The controller invokes this callback only after the hold and approval have committed.
    return async () => {
      let verified;
      try {
        const response = sending
          ? await client.create({ referenceId: row.transfer.referenceId, amount: row.amountVnd,
            description: 'Momevia ' + row.transfer.referenceId.slice(-8), toBin: bank.bankBin, toAccountNumber: bank.accountNumber }, id)
          : await inquiry(client, row.transfer);
        verified = evidence(response, row, bank);
      } catch {
        // Transport and SDK verification failures never release funds or trigger a second transfer.
        return result(row);
      }
      if (!verified) return result(row);
      return store.update(current => {
        const saved = current.payouts.find(item => item.id === id);
        if (!saved || saved.transfer?.referenceId !== row.transfer.referenceId || saved.transfer.merchant !== channel.merchant) conflict();
        if (saved.status !== 'unknown') return result(saved);
        if ((saved.transfer.id && saved.transfer.id !== verified.id) ||
            (saved.transfer.transactionId && saved.transfer.transactionId !== verified.transactionId) ||
            current.payouts.some(other => other.id !== id && (other.transfer?.id === verified.id ||
              other.transfer?.transactionId === verified.transactionId))) conflict();
        Object.assign(saved.transfer, verified, { checkedAt: new Date().toISOString() });
        if (verified.status === 'unknown') return result(saved);
        return decidePayout(current, actor, { id, decision: verified.status, eventId: randomUUID(), reason: 'payOS ' + verified.state });
      });
    };
  }
  return { request, decide, adminView };
}
