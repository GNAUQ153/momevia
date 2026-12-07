import { environment } from '../../shared/config.mjs';
import { Router } from '../../shared/http.mjs';
import { createRepositories } from './repositories.mjs';
import { registerRoutes } from './routes.mjs';
import { GiftService } from './gifts.service.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { retiredCatalog } from '../../shared/retired-catalog.mjs';
import { createCheckoutClient } from '../checkout/client.mjs';
import { requireCreditSchema } from '../checkout/publication-credit.mjs';
import { createGiftEditSettings } from './edit-settings.mjs';

export async function createApp(config = environment(), { catalog = retiredCatalog, checkout = createCheckoutClient(config.internalKey), resolveUser, canvas, mysqlClient } = {}) {
  const { gifts: giftsRepo, replies: repliesRepo, media, client, mode } = createRepositories(mysqlClient);
  if (mode === 'mysql') await giftsRepo.allForUser('00000000-0000-0000-0000-000000000000');
  if (giftsRepo.quotaEnabled) await requireCreditSchema(client);
  const repliesLimit = new RateLimiter({ limit: 3, windowMs: 60_000 });
  const globalReplies = new RateLimiter({ limit: 300, windowMs: 60_000, maxKeys: 1 });
  const creationLimit = new RateLimiter({ limit: 10, windowMs: 600_000 });
  const unlockLimit = new RateLimiter({ limit: 10, windowMs: 60_000 });
  const service = new GiftService({ giftsRepo, repliesRepo, media, config, repliesLimit,
    catalog, checkout, canvas, editSettings: canvas ? createGiftEditSettings(client) : null });
  const router = new Router();
  registerRoutes(router, { config, creationLimit, globalReplies, unlockLimit, service, resolveUser });
  return { router, service, close: async () => {
    [repliesLimit, globalReplies, creationLimit, unlockLimit].forEach(limiter => limiter.close());
    if (!mysqlClient) await client?.close();
  } };
}
