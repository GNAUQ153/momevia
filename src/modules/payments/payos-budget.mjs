import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { localizedError } from '../../shared/http.mjs';

const dbClock = 'CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000 AS UNSIGNED)';
const maxWaitMs = 4800;

export function payOsRetryDelay(error) {
  if (error?.status !== 429) return 0;
  const value = error.headers?.get?.('retry-after')?.trim();
  let ms = 0;
  if (value) ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return ms > 0 && Number.isSafeInteger(ms + Date.now()) ? ms : 10000;
}

function busy(blocked) {
  return Object.assign(localizedError(429, 'errors.payment.merchantBusy'), { merchantDeferred: true, merchantBlocked: blocked });
}

export class PayOsBudget {
  constructor(client, env) {
    this.client = client;
    this.merchant = createHash('sha256').update(env.PAYOS_CLIENT_ID || '').digest('hex');
    this.limit = Number(env.PAYOS_MERCHANT_REQUESTS_PER_SECOND ?? 32);
  }

  async reserve(id) {
    return this.client.withTransaction(async tx => {
      await tx.execute('INSERT INTO payos_merchant_budget(merchant, slots) VALUES (?,JSON_OBJECT()) ON DUPLICATE KEY UPDATE merchant=merchant', [this.merchant]);
      const [[row]] = await tx.execute(`SELECT slots,blocked_until_ms,${dbClock} AS time_ms FROM payos_merchant_budget WHERE merchant=? FOR UPDATE`, [this.merchant]);
      const now = Number(row.time_ms);
      if (row.blocked_until_ms > now) return { blocked: true };
      const slots = typeof row.slots === 'string' ? JSON.parse(row.slots) : row.slots;
      for (const [key, until] of Object.entries(slots)) if (until <= now) delete slots[key];
      const busy = Object.values(slots);
      if (busy.length >= this.limit) return { wait: Math.min(...busy) - now };
      // Keep crashed workers' reservations finite. All SDK calls use a shorter timeout.
      slots[id] = now + 30000;
      await tx.execute('UPDATE payos_merchant_budget SET slots=? WHERE merchant=?', [JSON.stringify(slots), this.merchant]);
      return { reserved: true };
    });
  }

  // Card creation can wait on order locks after reserving. Revalidate in the order
  // transaction before the first INSERT, and keep the reservation through COMMIT.
  async confirmOrderSlot(tx, id) {
    const path = '$."' + id + '"';
    const [[row]] = await tx.execute(`SELECT blocked_until_ms > ${dbClock} AS blocked,
      CAST(JSON_UNQUOTE(JSON_EXTRACT(slots, ?)) AS UNSIGNED) > ${dbClock} AS valid
      FROM payos_merchant_budget WHERE merchant=? FOR UPDATE`, [path, this.merchant]);
    if (!row?.valid || row.blocked) throw busy(Boolean(row?.blocked));
    await tx.execute(`UPDATE payos_merchant_budget SET slots=JSON_REPLACE(slots,?,${dbClock}+30000) WHERE merchant=?`,
      [path, this.merchant]);
  }

  async checkResume(tx) {
    const [[row]] = await tx.execute(`SELECT blocked_until_ms > ${dbClock} AS blocked
      FROM payos_merchant_budget WHERE merchant=? FOR UPDATE`, [this.merchant]);
    if (row?.blocked) throw busy(true);
  }

  async backoff(error) {
    if (error.merchantDeferred) return;
    const ms = error.payOsRetryMs ?? payOsRetryDelay(error);
    if (ms > 0 && this.client) await this.client.execute(`UPDATE payos_merchant_budget
      SET blocked_until_ms=GREATEST(blocked_until_ms, ${dbClock}+?) WHERE merchant=?`, [ms, this.merchant]);
  }

  async run(work) {
    if (!this.client) throw localizedError(503, 'errors.payment.storage');
    if (!Number.isSafeInteger(this.limit) || this.limit < 1 || this.limit > 100) throw localizedError(503, 'errors.payment.payOsConfig');
    const id = randomUUID(), deadline = performance.now() + maxWaitMs;
    while (true) {
      let slot;
      try { slot = await this.reserve(id); }
      catch (cause) { throw Object.assign(localizedError(503, 'errors.payment.storage'), { cause }); }
      if (slot.reserved) break;
      const remaining = deadline - performance.now();
      if (slot.blocked || remaining <= 0) throw busy(Boolean(slot.blocked));
      await delay(Math.min(remaining, Math.min(slot.wait, 300) + Math.random() * 80));
    }
    try {
      return await work(tx => this.confirmOrderSlot(tx, id));
    } catch (error) {
      await this.backoff(error);
      throw error;
    } finally {
      // Hold the slot for a full second after I/O, including across rolling-window boundaries.
      // A lost cleanup acknowledgement leaves the conservative lease in force.
      const path = '$."' + id + '"';
      await this.client.execute(`UPDATE payos_merchant_budget SET slots=JSON_REPLACE(slots,?,${dbClock}+1001) WHERE merchant=?`,
        [path, this.merchant]).catch(() => console.warn('payOS reservation cleanup failed; lease will expire'));
    }
  }
}
