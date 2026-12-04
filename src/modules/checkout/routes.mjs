import { sendJson, requireInternal } from '../../shared/http.mjs';
import { currentUser } from '../../shared/security.mjs';

// Mua mẫu theo thiệp đã gỡ: Card Studio gửi miễn phí. Giữ lịch sử đơn cũ và tổng hợp cho Admin.
export function registerRoutes(router, { config, service, resolveUser = currentUser }) {
  router.on('GET', '/health', ({res}) => sendJson(res, 200, {name:'checkout', ok:true}));
  router.on('GET', '/orders', async ({req,res}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { orders: await service.orders(user) });
  });
  router.on('GET', '/admin/entitlements/summary', async ({req,res}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.adminEntitlementSummary(user));
  });
  router.on('GET', '/admin/orders', async ({ req, res, url }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.adminOrderHistory(user, url));
  });
  router.on('GET', '/internal/license/:userId/:templateId', async ({req,res,params}) => {
    requireInternal(req, config.internalKey);
    sendJson(res, 200, { licensed: await service.hasLicense(params.userId, params.templateId) });
  });
}
