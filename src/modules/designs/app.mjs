import { Router } from '../../shared/http.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { MySqlClient } from '../../infrastructure/mysql/client.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { JsonDesignRepository } from './json.repository.mjs';
import { MySqlDesignsRepository } from './mysql.repository.mjs';
import { MySqlPublicationUnitOfWork } from './mysql-publication.mjs';
import { DesignsService } from './designs.service.mjs';
import { AssetsService } from './assets.service.mjs';
import { registerDesignRoutes } from './routes.mjs';
import { MusicLibraryService } from './music-library.service.mjs';
import { quotaQaEnabled } from '../../shared/feature-config.mjs';
import { requireCreditSchema } from '../checkout/publication-credit.mjs';
import { JsonStudioActivity, MySqlStudioActivity } from './studio-activity.mjs';
import { JsonRepository } from '../../shared/storage.mjs';

export function canvasProfile(env = process.env) {
  const mode = env.DESIGNS_STORAGE || 'json';
  if (!['json', 'mysql'].includes(mode)) throw new Error('DESIGNS_STORAGE phải là json hoặc mysql.');
  const coherent = ['IDENTITY_STORAGE', 'GIFTS_STORAGE'].every(key => (env[key] || 'json') === mode);
  return { mode, checkoutMode: env.CHECKOUT_STORAGE || 'json', supported: coherent, processScope: mode === 'json' ? 'single-process' : 'mysql-transaction' };
}
export async function createApp(config, dependencies) {
  const { mysqlClient, ...serviceDependencies } = dependencies;
  const quotaEnabled = quotaQaEnabled();
  const profile = canvasProfile(); const flags = { read: process.env.CANVAS_READ_ENABLED !== 'false', edit: process.env.CANVAS_EDIT_ENABLED !== 'false', publish: process.env.CANVAS_PUBLISH_ENABLED !== 'false', sfxCreate:process.env.SFX_CREATE_ENABLED!=='false' };
  const client = profile.mode === 'mysql' ? (mysqlClient ?? new MySqlClient()) : null;
  const repository = client ? new MySqlDesignsRepository(client) : new JsonDesignRepository(dataPath('designs', 'canvas.json'));
  if (client) await repository.ready();
  if (quotaEnabled) await requireCreditSchema(client);
  const publication = client ? new MySqlPublicationUnitOfWork(client, { quotaEnabled }) : repository;
  const service = new DesignsService({ repository, publication, config, flags, mediaRoot: dataPath('designs', 'assets'), profile, ...serviceDependencies });
  service.musicLibrary = new MusicLibraryService(client);
  await service.musicLibrary.ready();
  const assets = new AssetsService(service); const router = new Router(); const writeLimit = new RateLimiter({ limit: 240, windowMs: 60_000 });
  // Người làm thiệp mỗi ngày (trang Tổng quan của Admin); dọn bản ghi quá 90 ngày mỗi giờ.
  const activity = client ? new MySqlStudioActivity(client) : new JsonStudioActivity(new JsonRepository(dataPath('designs', 'studio-days.json')));
  const prune = () => activity.prune().catch(() => console.error('Designs studio activity cleanup failed.'));
  const cleanup = setInterval(prune, 60 * 60_000);
  cleanup.unref();
  void prune();
  registerDesignRoutes(router, { service, assets, config, resolveUser: dependencies.resolveUser, writeLimit, activity });
  return { router, service, assets, repository, publication, profile, flags, writeLimit, activity, close: async () => {
    clearInterval(cleanup);
    writeLimit.close();
    if (!mysqlClient) await client?.close();
  } };
}
