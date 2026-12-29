// Module Gói thiệp: dựng kho theo chế độ lưu trữ của Designs và đăng ký API người gửi + quản trị.
import { parseJson, sendJson } from '../../shared/http.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { JsonCardPlanStore, MySqlCardPlanStore } from './store.mjs';
import { CardPlanService } from './service.mjs';
import { createCardPlanAdmin } from './admin-data.mjs';

export { CardPlanService, cardPlanPaymentMethod } from './service.mjs';
export { createCardPlanAdmin } from './admin-data.mjs';
export { JsonCardPlanStore, MySqlCardPlanStore } from './store.mjs';

export function createCardPlans({ mode, mysqlClient, env = process.env, providers, adminAudit, designs, findDesign,
  filepath = dataPath('designs', 'card-plans.json'), now }) {
  const store = mode === 'mysql' ? new MySqlCardPlanStore(mysqlClient) : new JsonCardPlanStore(filepath);
  return new CardPlanService({ store, env, providers, adminAudit, designs, findDesign, now });
}

export function registerCardPlanRoutes(router, { service, admin, resolveUser }) {
  // Người gửi: cấu hình công khai, trạng thái gói của bản nháp, tạo đơn và theo dõi đơn.
  router.on('GET', '/card-plan/config', async ({ res }) => sendJson(res, 200, await service.publicConfig(), { 'cache-control': 'no-store' }));
  router.on('GET', '/designs/:id/card-plan', async ({ req, res, params }) =>
    sendJson(res, 200, await service.planState(await resolveUser(req), params.id)));
  router.on('POST', '/designs/:id/card-plan/voucher', async ({ req, res, params }) => {
    const user = await resolveUser(req);
    sendJson(res, 200, await service.previewVoucher(user, params.id, await parseJson(req, 512)), { 'cache-control': 'private, no-store' });
  });
  router.on('POST', '/designs/:id/card-plan/orders', async ({ req, res, params }) => {
    const user = await resolveUser(req);
    sendJson(res, 201, { order: await service.createOrder(user, params.id, await parseJson(req, 1024)) });
  });
  router.on('GET', '/card-plan/orders/:id', async ({ req, res, params }) =>
    sendJson(res, 200, await service.orderStatus(await resolveUser(req), params.id)));

  router.on('POST', '/card-plan/orders/:id/refund-case', async ({ req, res, params }) => {
    const user = await resolveUser(req);
    sendJson(res, 200, await service.refundCase(user, params.id, await parseJson(req, 4096)));
  });
  router.on('POST', '/admin/card-plan/orders/:id/refund-decision', async ({ req, res, params }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, await service.refundCase(actor, params.id, await parseJson(req, 4096), true));
  });

  // Quản trị: cấu hình khóa/giá, đơn gói, cấp gói thủ công, bảng điều khiển và thiệp đã gửi.
  router.on('GET', '/admin/card-plan/settings', async ({ req, res }) =>
    sendJson(res, 200, await service.adminSettings(await resolveUser(req))));
  router.on('POST', '/admin/card-plan/purchases', async ({ req, res }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, await service.changePurchases(actor, await parseJson(req, 1024)));
  });
  router.on('POST', '/admin/card-plan/settings', async ({ req, res }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, await service.saveSettings(actor, await parseJson(req, 64_000)));
  });
  router.on('GET', '/admin/card-plan/sales', async ({ req, res }) =>
    sendJson(res, 200, await service.adminSales(await resolveUser(req)), { 'cache-control': 'private, no-store' }));
  router.on('POST', '/admin/card-plan/sales', async ({ req, res }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, await service.changeSale(actor, await parseJson(req, 4096)));
  });
  router.on('GET', '/admin/card-plan/vouchers', async ({ req, res }) =>
    sendJson(res, 200, await service.vouchers.adminList(await resolveUser(req)), { 'cache-control': 'private, no-store' }));
  router.on('POST', '/admin/card-plan/vouchers', async ({ req, res }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, await service.vouchers.change(actor, await parseJson(req, 2048)));
  });
  router.on('GET', '/admin/card-plan/orders', async ({ req, res, url }) =>
    sendJson(res, 200, await service.adminOrders(await resolveUser(req), url.searchParams)));
  router.on('GET', '/admin/card-plan/orders/:id/inquiries', async ({ req, res, params }) =>
    sendJson(res, 200, await service.inquiryHistory(await resolveUser(req), params.id), { 'cache-control': 'private, no-store' }));
  router.on('POST', '/admin/card-plan/orders/:id/reconcile', async ({ req, res, params }) =>
    sendJson(res, 200, await service.adminReconcile(await resolveUser(req), params.id)));
  router.on('POST', '/admin/card-plan/grants', async ({ req, res }) => {
    const actor = await resolveUser(req);
    sendJson(res, 201, await service.grant(actor, await parseJson(req, 2048)));
  });
  router.on('GET', '/admin/dashboard', async ({ req, res, url }) =>
    sendJson(res, 200, await admin.dashboard(await resolveUser(req), url.searchParams)));
  router.on('GET', '/admin/dashboard/catalog-usage', async ({ req, res }) =>
    sendJson(res, 200, await admin.catalogUsage(await resolveUser(req)), { 'cache-control': 'private, no-store' }));
  router.on('GET', '/admin/gifts', async ({ req, res, url }) =>
    sendJson(res, 200, await admin.gifts(await resolveUser(req), url.searchParams)));
  router.on('POST', '/admin/gifts/content-edit-settings', async ({ req, res }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, { editSettings: await admin.saveContentEditSettings(actor, await parseJson(req, 1024)) });
  });
  router.on('POST', '/admin/gifts/:id/moderation', async ({ req, res, params }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, { moderation: await admin.moderateGift(actor, params.id, await parseJson(req, 2048)) });
  });
  router.on('POST', '/admin/gifts/:id/content-edit-limit', async ({ req, res, params }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, { contentEdit: await admin.changeContentEditLimit(actor, params.id, await parseJson(req, 1024)) });
  });
}

export function createCardPlanModule(options) {
  const service = createCardPlans(options);
  const admin = createCardPlanAdmin({ ...options, service, store: service.store });
  return { service, admin };
}
