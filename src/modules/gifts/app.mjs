import { environment } from '../../shared/config.mjs';
import { Router } from '../../shared/http.mjs';
import { createRepositories } from './repositories.mjs';
import { registerRoutes } from './routes.mjs';
import { GiftService } from './gifts.service.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { retiredCatalog } from '../../shared/retired-catalog.mjs';
import { createGiftEditSettings } from './edit-settings.mjs';
import { createCardInbox, registerInboxRoutes } from './card-inbox.mjs';
import { currentUser } from '../../shared/security.mjs';

export async function createApp(config = environment(), { catalog = retiredCatalog, resolveUser, canvas, mysqlClient } = {}) {
  const { gifts: giftsRepo, replies: repliesRepo, media, client, mode } = createRepositories(mysqlClient);
  if (mode === 'mysql') await giftsRepo.allForUser('00000000-0000-0000-0000-000000000000');
  const repliesLimit = new RateLimiter({ limit: 3, windowMs: 60_000 });
  const globalReplies = new RateLimiter({ limit: 300, windowMs: 60_000, maxKeys: 1 });
  const creationLimit = new RateLimiter({ limit: 10, windowMs: 600_000 });
  const unlockLimit = new RateLimiter({ limit: 10, windowMs: 60_000 });
  const service = new GiftService({ giftsRepo, repliesRepo, media, config, repliesLimit,
    catalog, canvas, editSettings: canvas ? createGiftEditSettings(client) : null });
  const router = new Router();
  registerRoutes(router, { config, creationLimit, globalReplies, unlockLimit, service, resolveUser });
  const inbox = createCardInbox({ gifts: service, config, mode, client });
  registerInboxRoutes(router, { inbox, resolveUser: resolveUser ?? currentUser, config });
  return { router, service, inbox, close: async () => {
    [repliesLimit, globalReplies, creationLimit, unlockLimit].forEach(limiter => limiter.close());
    inbox.close();
    if (!mysqlClient) await client?.close();
  } };
}
