import { JourneyRepository } from '../modules/analytics/repository.mjs';
import { JourneyService } from '../modules/analytics/service.mjs';
import { registerJourneyRoutes } from '../modules/analytics/routes.mjs';
import {requireLocalVideo} from '../modules/designs/local-video.service.mjs';
import { createPerformanceMonitor, performanceInterval } from '../shared/performance-monitor.mjs';
import { MySqlClient } from '../infrastructure/mysql/client.mjs';
import { receiptFor } from '../modules/gifts/recipients.mjs';
import http from 'node:http';
import https from 'node:https';
import { loadTlsOptions } from '../shared/tls.mjs';
import { environment } from '../shared/config.mjs';
import { HttpError, sendError, serverTimeouts, localizedError } from '../shared/http.mjs';
import { isInternalRoute } from '../shared/proxy.mjs';
import { requireRequestOrigin } from '../shared/request-origin.mjs';
import { sessionToken } from '../shared/security.mjs';
import { staticFile } from '../gateway/static.mjs';
import { createApp as identityApp } from '../modules/identity/app.mjs';
import { createApp as checkoutApp } from '../modules/checkout/app.mjs';
import { createApp as giftsApp } from '../modules/gifts/app.mjs';
import { createApp as supportApp } from '../modules/support/app.mjs';
import { createApp as designsApp } from '../modules/designs/app.mjs';
import { registerPublicationRoutes, streamAsset } from '../modules/designs/routes.mjs';
import { retiredCatalog } from '../shared/retired-catalog.mjs';
import { canvasError } from '../modules/designs/errors.mjs';
import { requireGiftPermission } from '../modules/gifts/access.mjs';
import { readGiftGrant, requireGiftGrant } from '../modules/gifts/password.mjs';
import { createStudioRouter } from '../modules/studio/routes.mjs';

const prefixes = [
  ['/api/auth', 'identity'],
  ['/api/checkout', 'checkout'],
  ['/api/gifts', 'gifts'],
  ['/api/support', 'support'],
  ['/api/designs', 'designs'],
  ['/api/studio', 'studio'],
];

export async function createHttpApp(config = environment(), options = {}) {
  // Composition Root sở hữu một client lazy cho toàn bộ module trong tiến trình.
  const monitor = createPerformanceMonitor({ intervalMs: performanceInterval() });
  const mysqlClient = (options.createMysqlClient ?? (() => new MySqlClient({ monitor })))();
  const modules = {};
  let closing;
  const close = () => closing ??= (async () => {
    monitor?.stop();
    const results = await Promise.allSettled(Object.values(modules).map(async module => module.close?.()));
    results.push(...await Promise.allSettled([mysqlClient.close()]));
    const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
    if (errors.length) throw new AggregateError(errors, 'Không đóng được toàn bộ tài nguyên Backend.');
  })();
  try {
    const app = await assembleHttpApp(config, options, mysqlClient, modules, close, monitor);
    monitor?.start(() => mysqlClient.active?.size ?? 0);
    return app;
  } catch (error) {
    // Startup lỗi vẫn đóng module đã khởi tạo và pool; giữ lỗi gốc.
    try { await close(); } catch { /* Giữ lỗi startup. */ }
    throw error;
  }
}

async function assembleHttpApp(config, { paymentProviders, paymentEnv, sendRecoveryMail, recoveryNow, fetchPasswordRange, staticOptions }, mysqlClient, modules, close, monitor) {
  const tlsOptions = loadTlsOptions(config);
  const identity = modules.identity = await identityApp(config, { sendRecoveryMail, recoveryNow, fetchPasswordRange, mysqlClient });
  // Phiên và role được xác nhận từ Identity module tại mỗi request, kể cả sau khi logout.
  const resolveUser = async (req, _secret, required = true) => {
    const user = await identity.sessions.find(sessionToken(req));
    if (!user && required) throw localizedError(401, 'errors.unauthorized');
    return user;
  };
  // Kho mẫu, Creator và thư viện mẫu đã gỡ: luồng cũ còn tra mẫu nhận lỗi 410.
  const checkout = modules.checkout = await checkoutApp(config, {
    resolveUser, mysqlClient,
    paymentProviders, paymentEnv,
    catalog: retiredCatalog,
  });
  const designs = modules.designs = await designsApp(config, { resolveUser, mysqlClient });
  const gifts = modules.gifts = await giftsApp(config, {
    resolveUser, mysqlClient,
    canvas: designs,
    catalog: retiredCatalog,
    checkout: { hasLicense: async (userId, templateId) => checkout.service.hasLicense(userId, templateId) },
  });
  modules.support = supportApp(config, { resolveUser, mysqlClient, async resolveReport(kind, id, invite) {
    if (kind === 'template') return retiredCatalog.getTemplate(id);
    const gift = await gifts.service.validateSlug(id);
    requireGiftPermission(gift, invite);
    return gift.id;
  } });
  const journey = process.env.MVP_JOURNEY_STORAGE === 'mysql'
    ? new JourneyService({ repository: new JourneyRepository(mysqlClient), secret: config.jwtSecret,
      enabled: process.env.MVP_JOURNEY_ENABLED === 'true' && designs.profile.supported && designs.profile.mode === 'mysql' }) : null;
  designs.service.analytics = gifts.service.analytics = checkout.paymentService.repository.analytics = journey;
  const journeyRoutes = registerJourneyRoutes({ analytics: journey, designs, gifts, resolveUser });
  modules.journey = { close: async () => { journeyRoutes.close(); await journey?.close(); } };
  journey?.start();
  modules.studio = { router: createStudioRouter({
    designs: designs.service, gifts: gifts.service, checkout: checkout.service, resolveUser, config,
  }) };
  registerPublicationRoutes(gifts.router, { service: designs.service, resolveUser, config, writeLimit: designs.writeLimit });
  gifts.router.on('GET', '/gifts/:slug/assets/:assetId', async ({ req, res, params, url }) => {
    const gift = await gifts.service.validateSlug(params.slug);
    requireGiftPermission(gift, url.searchParams.get('invite'));
    receiptFor(gift, url.searchParams.get('r'));
    requireGiftGrant(gift, readGiftGrant(req), config.jwtSecret);
    if (!designs.flags.read || !gift.documentSnapshot || !gift.assetIds?.includes(params.assetId)) throw canvasError(404, 'ASSET_NOT_FOUND', 'Không tìm thấy ảnh.');
    const asset = designs.profile.mode === 'mysql' ? await designs.publication.pinnedAsset(params.slug, params.assetId) : await designs.repository.getAsset(gift.userId, params.assetId);
    if (!asset || asset.status !== 'ready' || !designs.service.assetExists(asset)) throw canvasError(404, 'ASSET_NOT_FOUND', 'Không tìm thấy ảnh.');
    if(asset.mediaKind==='video')requireLocalVideo(req);
    streamAsset(res, { filePath: designs.service.assetPath(asset), contentType: asset.mime,range:req.headers.range });
  });

  const server = (tlsOptions ? https : http).createServer({ ...serverTimeouts, ...tlsOptions }, async (req, res) => {
    const classify = monitor?.observeResponse(res);
    try {
      res.setHeader('x-content-type-options', 'nosniff');
      res.setHeader('referrer-policy', 'no-referrer');
      res.setHeader('x-frame-options', 'DENY');
      const url = new URL(req.url, config.baseUrl);
      try { decodeURIComponent(url.pathname); }
      catch { throw new HttpError(400, 'Đường dẫn không hợp lệ.'); }
      const matching = prefixes.find(([prefix]) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`));
      if (matching) {
        const [prefix, name] = matching;
        classify?.(name);
        const pathname = url.pathname.slice(prefix.length) || '/';
        // Từ chối public API nội bộ, kể cả khi người gọi biết khóa service cũ.
        if (isInternalRoute(pathname)) {
          res.writeHead(403, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          return res.end(JSON.stringify({ error: 'Không có quyền truy cập nội bộ qua API.' }));
        }
        if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
          res.writeHead(405); return res.end();
        }
        if (req.method === 'POST') requireRequestOrigin(req, config);
        // Không tin header do trình duyệt/client tự khai khi server nhận trực tiếp.
        for (const name of ['x-forwarded-for', 'x-real-ip', 'forwarded', 'x-service-key']) {
          delete req.headers[name];
        }
        return modules[name].router.handle(req, res, { pathname, url });
      }
      // API không có module nhận (gồm các route đã gỡ như kho mẫu) trả 404 JSON, không rơi xuống trang tĩnh.
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) throw localizedError(404, 'errors.notFound');
      classify?.('static');
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405); return res.end();
      }
      staticFile(req, res, url, staticOptions);
    } catch (error) {
      sendError(res, error);
    }
  });
  return {
    server,
    modules,
    listen(port = 4100, host = '127.0.0.1') {
      server.listen(port, host, () => console.log(`[Momevia] ${tlsOptions ? 'https' : 'http'}://${host}:${port} — một backend process`));
      return server;
    },
    close,
  };
}
