import { RateLimiter } from '../../shared/rate-limit.mjs';
import { clientIp } from '../../shared/access/proxy.mjs';
import { localizedError } from '../../shared/http.mjs';
import { MySqlAuthLimits } from './mysql-auth-limits.mjs';

const rules = {
  login: { limit: 20, windowMs: 900_000 },
  account: { limit: 10, windowMs: 900_000 },
  register: { limit: 10, windowMs: 600_000 },
  password: { limit: 10, windowMs: 900_000 },
  session: { limit: 10, windowMs: 600_000 },
  renew: { limit: 60, windowMs: 60_000 },
  recovery: { limit: 20, windowMs: 900_000 },
  admin: { limit: 3, windowMs: 900_000 },
  demo: { limit: 20, windowMs: 600_000 },
  global: { limit: 300, windowMs: 60_000, maxKeys: 1 },
};

function enforce(res, wait) {
  if (!wait) return;
  res.setHeader('retry-after', String(wait));
  throw localizedError(429, 'errors.auth.attempts');
}

export async function createAuthLimits(client, secret, env = process.env) {
  const mode = env.AUTH_RATE_LIMIT_STORE || 'memory';
  if (mode === 'memory') return new AuthLimits();
  if (mode !== 'mysql' || !client)
    throw new Error('AUTH_RATE_LIMIT_STORE phải là memory hoặc mysql với IDENTITY_STORAGE=mysql.');
  const store = new MySqlAuthLimits(client, secret);
  await store.ready();
  return new AuthLimits(store);
}

export class AuthLimits {
  constructor(store = null) {
    this.store = store;
    if (store) {
      this.cleanup = setInterval(() => {
        void store.prune().catch(() => console.error('Auth quota cleanup failed.'));
      }, 60_000);
      this.cleanup.unref();
    } else {
      this.limits = Object.fromEntries(Object.entries(rules).map(([name, rule]) => [name, new RateLimiter(rule)]));
    }
  }

  consume(kind, req, res, email) {
    const checks = [
      ['global', 'all'],
      [kind, clientIp(req)],
    ];
    if (typeof email === 'string') checks.push(['account', email.trim().toLowerCase()]);
    if (this.store) {
      return this.store
        .consume(checks.map(([name, key]) => ({ name, key, ...rules[name] })))
        .then((wait) => enforce(res, wait));
    }
    if (!checks.every(([name, key]) => this.limits[name].consume(key))) {
      enforce(res, Math.max(...checks.map(([name, key]) => this.limits[name].retryAfterSeconds(key))));
    }
  }

  close() {
    clearInterval(this.cleanup);
    for (const limit of Object.values(this.limits ?? {})) limit.close();
  }
}
