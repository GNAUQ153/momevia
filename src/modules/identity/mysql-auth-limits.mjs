import { createHmac } from 'node:crypto';

/** @typedef {{name:string, key:string, limit:number, windowMs:number}} Check */
/** @typedef {{execute:(sql:string, args?:unknown[])=>Promise<[any, ...unknown[]]>}} Connection */
/** @typedef {Connection & {withTransaction:<T>(work:(tx:Connection)=>Promise<T>)=>Promise<T>}} Client */

/**
 * Chỉ ghi các lượt đã tiêu thụ. Khi bị chặn vẫn đọc các hạn mức còn lại
 * để trả Retry-After dài nhất, kể cả khi tài khoản bị chặn lâu hơn IP.
 * @param {Check[]} checks
 * @param {number[][]} histories
 * @param {number} now
 */
export function decideQuota(checks, histories, now) {
  let wait = 0;
  const updates = [];
  for (const [i, { limit, windowMs }] of checks.entries()) {
    const recent = histories[i].filter((time) => time > now - windowMs);
    if (recent.length >= limit) {
      wait = Math.max(wait, Math.ceil((recent[recent.length - limit] + windowMs - now) / 1000));
    } else if (!wait) {
      updates.push({ index: i, attempts: [...recent, now], expires: now + windowMs });
    }
  }
  return { updates, wait };
}

export class MySqlAuthLimits {
  /** @param {Client} client @param {string} secret */
  constructor(client, secret) {
    if (!secret) throw new Error('Thiếu khóa dùng chung cho hạn mức xác thực.');
    this.client = client;
    this.secret = secret;
  }

  async ready() {
    const [rows] = await this.client.execute("SELECT attempts, expires_ms FROM auth_rate_limits WHERE bucket='global'");
    if (!rows.length) throw new Error('Cần migration 050_auth_rate_limits.');
  }

  /** @param {Check[]} checks */
  async consume(checks) {
    const keys = checks.map(({ name, key }) =>
      name === 'global'
        ? 'global'
        : createHmac('sha256', this.secret)
            .update('auth-limit:v1:' + name + ':' + key)
            .digest('hex'),
    );
    // Mọi giao dịch đều khóa cùng một hàng trước khi đọc. Lấy giờ DB sau khi chờ khóa.
    return this.client.withTransaction(async (tx) => {
      const [lock] = await tx.execute("SELECT bucket FROM auth_rate_limits WHERE bucket='global' FOR UPDATE");
      if (!lock.length) throw new Error('Thiếu hạn mức xác thực toàn hệ thống.');
      const [rows] = await tx.execute(
        'SELECT bucket, attempts, UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000 AS now_ms FROM auth_rate_limits WHERE bucket IN (' +
          keys.map(() => '?').join(',') +
          ')',
        keys,
      );
      const histories = new Map();
      for (const row of rows) {
        const values = typeof row.attempts === 'string' ? JSON.parse(row.attempts) : row.attempts;
        if (!Array.isArray(values) || !values.every(Number.isSafeInteger))
          throw new Error('Dữ liệu hạn mức không hợp lệ.');
        histories.set(row.bucket, values);
      }
      const now = Number(rows[0].now_ms);
      if (!Number.isSafeInteger(now)) throw new Error('Thời gian MySQL không hợp lệ.');
      const { updates, wait } = decideQuota(
        checks,
        keys.map((key) => histories.get(key) ?? []),
        now,
      );
      if (updates.length) {
        await tx.execute(
          'INSERT INTO auth_rate_limits(bucket,attempts,expires_ms) VALUES ' +
            updates.map(() => '(?,?,?)').join(',') +
            ' AS incoming ON DUPLICATE KEY UPDATE attempts=incoming.attempts, expires_ms=incoming.expires_ms',
          updates.flatMap(({ index, attempts, expires }) => [keys[index], JSON.stringify(attempts), expires]),
        );
      }
      return wait;
    });
  }

  async prune() {
    // Không xóa hàng khóa. Tối đa 600 khóa mới/phút theo hạn mức toàn cục.
    await this.client.withTransaction(async (tx) => {
      await tx.execute("SELECT bucket FROM auth_rate_limits WHERE bucket='global' FOR UPDATE");
      await tx.execute(
        "DELETE FROM auth_rate_limits WHERE bucket <> 'global' AND expires_ms <= UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000 ORDER BY expires_ms LIMIT 1000",
      );
    });
  }
}
