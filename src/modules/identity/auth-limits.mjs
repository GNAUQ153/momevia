import { RateLimiter } from '../../shared/rate-limit.mjs';
import { clientIp } from '../../shared/proxy.mjs';
import { localizedError } from '../../shared/http.mjs';

// Đếm mọi lần thử, kể cả thành công. Không đưa email thô vào bucket lưu trữ.
export class AuthLimits {
  constructor() {
    this.limits = {
      login: new RateLimiter({ limit: 20, windowMs: 900_000 }),
      account: new RateLimiter({ limit: 10, windowMs: 900_000 }),
      register: new RateLimiter({ limit: 10, windowMs: 600_000 }),
      password: new RateLimiter({ limit: 10, windowMs: 900_000 }),
      session: new RateLimiter({ limit: 10, windowMs: 600_000 }),
      renew: new RateLimiter({ limit: 60, windowMs: 60_000 }),
      recovery: new RateLimiter({ limit: 20, windowMs: 900_000 }),
      admin: new RateLimiter({ limit: 3, windowMs: 900_000 }),
      demo: new RateLimiter({ limit: 20, windowMs: 600_000 }),
      global: new RateLimiter({ limit: 300, windowMs: 60_000, maxKeys: 1 }),
    };
  }
  consume(kind, req, res, email) {
    const checks = [[this.limits.global, 'all'], [this.limits[kind], clientIp(req)]];
    if (typeof email === 'string') checks.push([this.limits.account, email.trim().toLowerCase()]);
    // Dừng trừ lượt ngay khi bị chặn. Lần thử sau cần chờ tất cả hạn mức mở lại.
    if (!checks.every(([limit, key]) => limit.consume(key))) {
      const wait = Math.max(...checks.map(([limit, key]) => limit.retryAfterSeconds(key)));
      res.setHeader('retry-after', String(wait));
      throw localizedError(429, 'errors.auth.attempts');
    }
  }
  close() { Object.values(this.limits).forEach(limiter => limiter.close()); }
}
