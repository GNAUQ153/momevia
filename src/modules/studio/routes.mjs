import { Router, sendJson } from '../../shared/http.mjs';
import { studioQuery } from '../../shared/studio-page.mjs';
import { giftOwnerView } from '../gifts/links.mjs';

export function createStudioRouter({ designs, gifts, checkout, resolveUser, baseUrl }) {
  const router = new Router();
  const pageRoute = load => async ({ req, res, url }) => {
    const user = await resolveUser(req);
    const result = await load(user, studioQuery(url));
    sendJson(res, 200, result, { 'cache-control': 'private, no-store' });
  };
  router.on('GET', '/drafts', pageRoute((user, query) => designs.studioPage(user, query)));
  router.on('GET', '/gifts', pageRoute(async (user, query) => {
    const result = await gifts.studioPage(user, query);
    return { ...result, items: result.items.map(gift => giftOwnerView(baseUrl, gift)) };
  }));
  router.on('GET', '/receipts', pageRoute((user, query) => checkout.studioReceipts(user, query)));
  return router;
}
