import { registerCreatorRoutes } from '../modules/creator/routes.mjs';
import { createOperationsAlerts } from '../shared/operations-alerts.mjs';
import { JourneyRepository } from '../modules/analytics/repository.mjs';
import { JourneyService } from '../modules/analytics/service.mjs';
import { recordDraft, recordGiftResponse } from '../modules/analytics/hooks.mjs';
import { registerJourneyRoutes } from '../modules/analytics/routes.mjs';
import { requireLocalVideo } from '../modules/designs/local-video.service.mjs';
import { createPerformanceMonitor, performanceInterval } from '../shared/runtime/performance-monitor.mjs';
import { MySqlClient } from '../infrastructure/mysql/client.mjs';
import { receiptFor } from '../modules/gifts/recipients.mjs';
import http from 'node:http';
import https from 'node:https';
import { loadTlsOptions } from '../shared/runtime/tls.mjs';
import { environment } from '../shared/runtime/config.mjs';
import { HttpError, sendError, sendJson, serverTimeouts, localizedError } from '../shared/http.mjs';
import { attestStagingDatabase } from './staging-check.mjs';
import { acceptRelayIp, isInternalRoute } from '../shared/access/proxy.mjs';
import { requireRequestOrigin } from '../shared/access/request-origin.mjs';
import { sessionToken, parseCookies } from '../shared/security.mjs';
import { privatePath, privateDocument } from '../shared/access/private-document.mjs';
import { staticFile } from '../gateway/static.mjs';
import { createApp as identityApp } from '../modules/identity/app.mjs';
import { PAYOS_WEBHOOK_PREFIX, createPayOsWebhookApp } from '../modules/payments/payos-webhook.mjs';
import { createApp as giftsApp } from '../modules/gifts/app.mjs';
import { createApp as supportApp } from '../modules/support/app.mjs';
import { createApp as designsApp } from '../modules/designs/app.mjs';
import { registerPublicationRoutes, streamAsset } from '../modules/designs/routes.mjs';
import { canvasError } from '../modules/designs/errors.mjs';
import { requireGiftPermission } from '../modules/gifts/access.mjs';
import { readGiftGrant, requireGiftGrant } from '../modules/gifts/password.mjs';
import { createStudioRouter } from '../modules/studio/routes.mjs';
import { createAdminAudit, registerAdminAuditRoutes, requireAdminPermission } from '../modules/admin-audit/index.mjs';
import { createStudioCatalog, registerStudioCatalogRoutes } from '../modules/studio-catalog/index.mjs';
import { createStudioFeatured, registerStudioFeaturedRoutes } from '../modules/studio-featured/index.mjs';
import { registerStudioResourceRoutes } from '../modules/studio-resources/index.mjs';
import { isActiveAdmin } from '../modules/identity/sessions/account-policy.mjs';
import { createCardPlanModule, registerCardPlanRoutes } from '../modules/card-plans/index.mjs';
import { createOpsReportModule, registerOpsReportRoutes } from '../modules/ops-reports/index.mjs';

const prefixes = [
  ['/api/auth', 'identity'],
  [PAYOS_WEBHOOK_PREFIX, 'payments'],
  ['/api/gifts', 'gifts'],
  ['/api/support', 'support'],
  ['/api/designs', 'designs'],
  ['/api/studio', 'studio'],
];

export async function createHttpApp(config = environment(), options = {}) {
  // Composition Root sở hữu một client lazy cho toàn bộ module trong tiến trình.
  const sandbox = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);
  const notify = createOperationsAlerts(sandbox ? { ...process.env, MOMEVIA_ALERT_WEBHOOK: '' } : process.env);
  let lastPerformance;
  const monitor = createPerformanceMonitor({
    intervalMs: performanceInterval(),
    emit(sample) {
      lastPerformance = { observedAt: new Date().toISOString(), sample };
      console.log(JSON.stringify(sample));
      void notify(sample);
    },
  });
  const mysqlClient = (options.createMysqlClient ?? (() => new MySqlClient({ monitor })))();
  const modules = {};
  let closing;
  const close = () =>
    (closing ??= (async () => {
      monitor?.stop();
      const results = await Promise.allSettled(Object.values(modules).map(async (module) => module.close?.()));
      results.push(...(await Promise.allSettled([mysqlClient.close()])));
      const errors = results.filter((result) => result.status === 'rejected').map((result) => result.reason);
      if (errors.length) throw new AggregateError(errors, 'Không đóng được toàn bộ tài nguyên Backend.');
    })());
  try {
    const app = await assembleHttpApp(config, options, mysqlClient, modules, close, monitor, () => lastPerformance);
    monitor?.start(() => mysqlClient.active?.size ?? 0);
    return app;
  } catch (error) {
    // Startup lỗi vẫn đóng module đã khởi tạo và pool; giữ lỗi gốc.
    try {
      await close();
    } catch {
      /* Giữ lỗi startup. */
    }
    throw error;
  }
}

async function assembleHttpApp(
  config,
  {
    paymentProviders,
    paymentEnv,
    sendRecoveryMail,
    sendSupportMail,
    recoveryNow,
    fetchPasswordRange,
    staticOptions,
    privateGate,
  },
  mysqlClient,
  modules,
  close,
  monitor,
  latestPerformance,
) {
  const tlsOptions = loadTlsOptions(config);
  const auditMysql = ['IDENTITY_STORAGE', 'SUPPORT_STORAGE', 'DESIGNS_STORAGE', 'GIFTS_STORAGE'].some(
    (key) => process.env[key] === 'mysql',
  );
  const adminAudit = createAdminAudit({ mode: auditMysql ? 'mysql' : 'json', mysqlClient });
  const identity = (modules.identity = await identityApp(config, {
    sendRecoveryMail,
    recoveryNow,
    fetchPasswordRange,
    mysqlClient,
    adminAudit,
  }));
  if (process.env.IDENTITY_STORAGE !== 'mysql') adminAudit.addSource(identity.accountAuditEvents);
  // Phiên và role được xác nhận từ Identity module tại mỗi request, kể cả sau khi logout.
  const resolveUser = async (req, _secret, required = true) => {
    const user = await identity.sessions.find(sessionToken(req));
    if (!user && required) throw localizedError(401, 'errors.unauthorized');
    return user;
  };
  registerAdminAuditRoutes(identity.router, { audit: adminAudit, resolveUser });
  const designs = (modules.designs = await designsApp(config, { resolveUser, mysqlClient }));
  modules.creator =
    registerCreatorRoutes(designs.router, {
      resolveUser,
      designs: designs.service,
      mode: designs.profile.mode,
      supported: designs.profile.supported,
      mysqlClient,
      async activeSender(id, tx) {
        if (tx) {
          const [rows] = await tx.execute(
            "SELECT id FROM users WHERE id=? AND role='sender' AND admin_account_status='active' FOR SHARE",
            [id],
          );
          return rows.length === 1;
        }
        const user = identity.service.users.get(id);
        return user?.role === 'sender' && !user.accountLockedAt;
      },
      async currentAccount(req, tx) {
        if (tx) return identity.sessions.accountInTransaction(sessionToken(req), tx);
        return identity.service.users.get((await resolveUser(req)).sub);
      },
    }) ?? {};
  const studioCatalog = createStudioCatalog({
    mode: designs.profile.mode, mysqlClient, adminAudit,
    // Lịch sử Danh mục hiện tên admin (không email) thay cho mã tài khoản.
    actorNames: async ids => new Map(await Promise.all(ids.map(async id => [id, (await identity.service.users.get(id))?.name ?? null]))),
  });
  if ((await studioCatalog.ready()).available) await studioCatalog.seed();
  designs.service.studioCatalog = studioCatalog;
  registerStudioCatalogRoutes(designs.router, { catalog: studioCatalog, designs: designs.service, resolveUser });
  registerStudioResourceRoutes(designs.router, { catalog: studioCatalog, resolveUser, designs, mysqlClient });
  const featured = createStudioFeatured({
    catalog: studioCatalog,
    mode: designs.profile.mode,
    mysqlClient,
    adminAudit,
  });
  registerStudioFeaturedRoutes(designs.router, { featured, catalog: studioCatalog, resolveUser });
  const gifts = (modules.gifts = await giftsApp(config, {
    resolveUser,
    mysqlClient,
    canvas: designs,
    recordDraft,
    recordGiftResponse,
  }));
  const findActiveAdmin = (id, connection) => {
    if (process.env.IDENTITY_STORAGE !== 'mysql') return isActiveAdmin(identity.service.users.get(id));
    if (!connection) return identity.service.users.get(id).then(isActiveAdmin);
    return connection
      .execute("SELECT id FROM users WHERE id=? AND role='admin' AND admin_account_status='active' FOR SHARE", [id])
      .then(([rows]) => rows.length === 1);
  };
  const listAssignees = async () =>
    (await identity.service.users.all()).filter(isActiveAdmin).map(({ id, name }) => ({ id, name }));
  modules.support = supportApp(config, {
    resolveUser,
    mysqlClient,
    adminAudit,
    listAssignees,
    validateAssignee: findActiveAdmin,
    sendSupportMail,
    getAccount: (id) => identity.service.users.get(id),
    lookupModerationGift: (id) => gifts.service.moderationTarget(id),
    async resolveReport(kind, id, invite) {
      const gift = await gifts.service.validateSlug(id);
      requireGiftPermission(gift, invite);
      return gift.id;
    },
  });
  if (process.env.SUPPORT_STORAGE !== 'mysql') adminAudit.addSource(() => modules.support.service.auditEvents());
  gifts.service.moderationBlocked = (id) => modules.support.moderation.blocked(id);
  if (process.env.GIFTS_STORAGE !== 'mysql') adminAudit.addSource(() => modules.support.moderation.auditEvents());
  // Gói thiệp: cùng chế độ lưu trữ với Designs; xuất bản, xác nhận tên và webhook payOS đều kiểm qua đây.
  const findDesign = async (id) => {
    if (designs.profile.mode !== 'mysql') return designs.repository.read().designs[id] ?? null;
    const [[row]] = await mysqlClient.execute('SELECT owner_id FROM designs WHERE id=?', [id]);
    return row ? { ownerId: row.owner_id } : null;
  };
  const cardPlans = (modules.cardPlans = createCardPlanModule({
    mode: designs.profile.mode,
    mysqlClient,
    env: paymentEnv ?? process.env,
    providers: paymentProviders,
    adminAudit,
    designs: designs.service,
    findDesign,
    users: identity.service.users,
    logins: identity.logins,
    studioDays: designs.activity,
    giftService: gifts.service,
    designsRepository: designs.profile.mode === 'mysql' ? null : designs.repository,
    moderation: modules.support.moderation,
    catalog: studioCatalog,
  }));
  modules.cardPlans.close = () => cardPlans.service.close();
  // Đơn payOS quá hạn thanh toán (10 phút) được đối soát và đóng tự động mỗi phút.
  if (cardPlans.service.paymentMethod() === 'payos') cardPlans.service.startExpirySweep();
  designs.service.cardPlans = gifts.service.cardPlans = cardPlans.service;
  // payOS chỉ còn phục vụ Gói thiệp: webhook đã ký được giao thẳng cho dịch vụ gói.
  modules.payments = createPayOsWebhookApp({
    settle: (event) => cardPlans.service.settleWebhook(event),
    env: paymentEnv ?? process.env,
    provider: paymentProviders?.payos,
  });
  registerCardPlanRoutes(designs.router, { ...cardPlans, resolveUser });
  identity.router.on('GET', '/admin/overview', async ({ req, res }) => {
    const actor = await resolveUser(req);
    requireAdminPermission(actor, 'operations');
    const count = async (mode, repository, mysqlQuery) => {
      if (mode !== 'mysql') return (await repository.all()).length;
      const [[row]] = await mysqlClient.execute(mysqlQuery);
      return Number(row.total);
    };
    const [accounts, support, catalog] = await Promise.allSettled([
      count(process.env.IDENTITY_STORAGE, identity.service.users, 'SELECT COUNT(*) AS total FROM users'),
      modules.support.service.repo.overview(),
      studioCatalog.overview(actor),
    ]);
    sendJson(res, 200, {
      accounts: accounts.value ?? null,
      support: support.value?.total ?? null,
      queues: support.value?.queues ?? null,
      catalog: catalog.value ?? null,
    });
  });
  const journey =
    process.env.MVP_JOURNEY_STORAGE === 'mysql'
      ? new JourneyService({
          repository: new JourneyRepository(mysqlClient),
          secret: config.jwtSecret,
          enabled:
            process.env.MVP_JOURNEY_ENABLED === 'true' && designs.profile.supported && designs.profile.mode === 'mysql',
        })
      : null;
  designs.service.analytics = gifts.service.analytics = cardPlans.service.analytics = journey;
  const journeyRoutes = registerJourneyRoutes({ analytics: journey, designs, gifts, resolveUser });
  identity.router.on('GET', '/admin/operations', async ({ req, res }) => {
    requireAdminPermission(await resolveUser(req), 'operations');
    const storage = Object.fromEntries(
      ['identity', 'support', 'designs', 'gifts'].map((name) => [
        name,
        process.env[`${name.toUpperCase()}_STORAGE`] === 'mysql' ? 'mysql' : 'json',
      ]),
    );
    const configured = Object.values(storage).includes('mysql') || process.env.MVP_JOURNEY_STORAGE === 'mysql';
    const mysql = configured
      ? await mysqlClient.execute('SELECT 1').then(
          () => 'ready',
          () => 'error',
        )
      : 'unconfigured';
    const report = latestPerformance();
    sendJson(res, 200, {
      backend: { status: 'ready', uptimeSeconds: Math.floor(process.uptime()) },
      storage,
      mysql: { status: mysql },
      monitor: {
        status: report ? 'ready' : monitor ? 'warming' : 'disabled',
        observedAt: report?.observedAt ?? null,
        sample: report?.sample ?? null,
      },
      journey: { storageConfigured: Boolean(journey), collectionEnabled: Boolean(journey?.enabled) },
    });
  });
  modules.journey = {
    close: async () => {
      journeyRoutes.close();
      await journey?.close();
    },
  };
  journey?.start();
  // Báo cáo định kỳ vào nhóm Telegram: dùng đúng số liệu của trang Tổng quan và thống kê truy cập.
  const opsReports = createOpsReportModule({
    mode: designs.profile.mode,
    mysqlClient,
    periodSeries: cardPlans.admin.periodSeries,
    traffic: journey ? (from, to) => journey.traffic(from, to) : null,
  });
  modules.opsReports = { close: () => opsReports.close() };
  registerOpsReportRoutes(identity.router, { reports: opsReports, resolveUser });
  opsReports.start();
  modules.studio = {
    router: createStudioRouter({
      designs: designs.service,
      gifts: gifts.service,
      cardPlans: cardPlans.service,
      resolveUser,
      config,
    }),
  };
  registerPublicationRoutes(gifts.router, {
    service: designs.service,
    resolveUser,
    config,
    writeLimit: designs.writeLimit,
  });
  gifts.router.on('GET', '/gifts/:slug/assets/:assetId', async ({ req, res, params, url }) => {
    const gift = await gifts.service.validatePublicSlug(params.slug, url.searchParams.get('invite'));
    requireGiftPermission(gift, url.searchParams.get('invite'));
    receiptFor(gift, url.searchParams.get('r'));
    requireGiftGrant(gift, readGiftGrant(req), config.jwtSecret);
    if (!designs.flags.read || !gift.documentSnapshot || !gift.assetIds?.includes(params.assetId))
      throw canvasError(404, 'ASSET_NOT_FOUND', 'Không tìm thấy ảnh.');
    const asset =
      designs.profile.mode === 'mysql'
        ? await designs.publication.pinnedAsset(params.slug, params.assetId)
        : await designs.repository.getAsset(gift.userId, params.assetId);
    if (!asset || asset.status !== 'ready' || !designs.service.assetExists(asset))
      throw canvasError(404, 'ASSET_NOT_FOUND', 'Không tìm thấy ảnh.');
    if (asset.mediaKind === 'video') requireLocalVideo(req);
    streamAsset(res, { filePath: designs.service.assetPath(asset), contentType: asset.mime, range: req.headers.range });
  });

  const server = (tlsOptions ? https : http).createServer({ ...serverTimeouts, ...tlsOptions }, async (req, res) => {
    const classify = monitor?.observeResponse(res);
    try {
      res.setHeader('x-content-type-options', 'nosniff');
      res.setHeader('referrer-policy', 'no-referrer');
      res.setHeader('x-frame-options', 'DENY');
      const url = new URL(req.url, config.baseUrl);
      try {
        decodeURIComponent(url.pathname);
      } catch {
        throw new HttpError(400, 'Đường dẫn không hợp lệ.');
      }
      if (privatePath(url))
        return privateDocument(req, res, config, privateGate, identity, isActiveAdmin, parseCookies);
      const matching = prefixes.find(([prefix]) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`));
      if (matching) {
        const [prefix, name] = matching;
        classify?.(name);
        if (url.pathname === '/api/designs/health' && req.headers['x-momevia-staging-check']) {
          await attestStagingDatabase(req, res, mysqlClient);
        }
        const pathname = url.pathname.slice(prefix.length) || '/';
        // Từ chối public API nội bộ, kể cả khi người gọi biết khóa service cũ.
        if (isInternalRoute(pathname)) {
          res.writeHead(403, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          return res.end(JSON.stringify({ error: 'Không có quyền truy cập nội bộ qua API.' }));
        }
        if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
          res.writeHead(405);
          return res.end();
        }
        if (req.method === 'POST') requireRequestOrigin(req, config);
        // Không tin header do trình duyệt/client tự khai khi server nhận trực tiếp.
        acceptRelayIp(req);
        for (const name of ['x-forwarded-for', 'x-real-ip', 'forwarded', 'x-service-key']) {
          delete req.headers[name];
        }
        return modules[name].router.handle(req, res, { pathname, url });
      }
      // API không có module nhận (gồm các route đã gỡ như kho mẫu) trả 404 JSON, không rơi xuống trang tĩnh.
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) throw localizedError(404, 'errors.notFound');
      classify?.('static');
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405);
        return res.end();
      }
      staticFile(req, res, url, { ...staticOptions, baseUrl: config.baseUrl });
    } catch (error) {
      sendError(res, error);
    }
  });
  return {
    server,
    modules,
    listen(port = 4100, host = '127.0.0.1') {
      server.listen(port, host, () =>
        console.log(`[Momevia] ${tlsOptions ? 'https' : 'http'}://${host}:${port} - một backend process`),
      );
      return server;
    },
    close,
  };
}
