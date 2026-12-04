import { environment } from '../../shared/config.mjs';
import { Router } from '../../shared/http.mjs';
import { createRepositories } from './repositories.mjs';
import { registerRoutes } from './routes.mjs';
import { SupportService } from './support.service.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { createModerationService } from './moderation.mjs';

export function createApp(config = environment(), {
  resolveUser, resolveReport, mysqlClient, adminAudit, listAssignees, validateAssignee, lookupModerationGift,
} = {}) {
  const { requests: repo } = createRepositories(mysqlClient);
  const attempts = new RateLimiter({ limit: 5, windowMs: 600_000 });
  const globalAttempts = new RateLimiter({ limit: 60, windowMs: 60_000, maxKeys: 1 });
  const service = new SupportService({ repository: repo, attempts, resolveReport, adminAudit, listAssignees, validateAssignee });
  const moderation = createModerationService({ supportRepository: repo, adminAudit, lookupModerationGift,
    mysqlClient, mode: process.env.GIFTS_STORAGE || 'json' });
  const router = new Router();
  registerRoutes(router, { config, globalAttempts, service, moderation, resolveUser });
  return { router, service, moderation, close: async () => {
    [attempts, globalAttempts].forEach(limiter => limiter.close());
    await moderation.close();
    if (!mysqlClient) await repo.close?.();
  } };
}
