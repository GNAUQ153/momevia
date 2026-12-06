import { Router, sendJson } from '../../shared/http.mjs';
import { studioQuery } from '../../shared/studio-page.mjs';
import { giftOwnerView } from '../gifts/links.mjs';

// Đọc config.baseUrl khi xử lý request như các route gifts, không chụp giá trị lúc khởi tạo.
export function createStudioRouter({ designs, gifts, checkout, cardPlans, resolveUser, config }) {
  const router = new Router();
  const pageRoute = load => async ({ req, res, url }) => {
    const user = await resolveUser(req);
    const result = await load(user, studioQuery(url));
    sendJson(res, 200, result, { 'cache-control': 'private, no-store' });
  };
  router.on('GET', '/drafts', pageRoute((user, query) => designs.studioPage(user, query)));
  router.on('GET', '/trash', pageRoute((user, query) => designs.studioTrash(user, query)));
  router.on('GET', '/gifts', pageRoute(async (user, query) => {
    const result = await gifts.studioPage(user, query);
    return { ...result, items: result.items.map(gift => giftOwnerView(config.baseUrl, gift)) };
  }));
  router.on('GET', '/card-plan-orders', pageRoute((user, query) => cardPlans.ownerHistory(user, query)));
  router.on('GET', '/receipts', pageRoute((user, query) => checkout.studioReceipts(user, query)));
  return router;
}
