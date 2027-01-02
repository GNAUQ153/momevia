import { streamPrivateAsset } from '../../shared/asset-response.mjs';
import { parseJson, sendJson, localizedError } from '../../shared/http.mjs';
import { currentUser } from '../../shared/security.mjs';
import { clientIp } from '../../shared/access/proxy.mjs';
import { giftOwnerView, giftShareUrl } from './links.mjs';
import { giftSessionCookie, readGiftGrant } from './password.mjs';
import { authorMetadata, readRequestIds, replyView } from './responses/replies.mjs';
import { recipientWorkbook } from './responses/recipient-workbook.mjs';
import { sendGiftSharePreview } from './share-preview.mjs';

export function registerRoutes(router, { config, globalReplies, unlockLimit, service, resolveUser = currentUser,
  recordDraft, recordGiftResponse }) {
  const withShareUrl = gift => ({ ...gift, url: giftShareUrl(config.baseUrl, gift.slug) });
  const readerView = async (req, slug, url) => withShareUrl(await service.publicGift(
    slug, url.searchParams.get('invite'), url.searchParams.get('r'), readGiftGrant(req)));
  const ownerShare = gift => giftOwnerView(config.baseUrl, gift);
  // Admin mở thiệp để kiểm tra: không gửi hay sửa lời hồi đáp, phản hồi tham dự thay người nhận.
  // Không đọc được phiên (dịch vụ đăng nhập lỗi) thì coi như khách, để người nhận vẫn gửi được.
  async function rejectAdminResponse(req) {
    let viewer = null;
    try { viewer = await resolveUser(req, config.jwtSecret, false); } catch { /* Coi như khách. */ }
    if (viewer?.role === 'admin') throw localizedError(403, 'errors.gift.adminResponse');
  }
  router.on('GET', '/health', ({res}) => sendJson(res, 200, {name:'gifts', ok:true}));
  router.on('GET', '/gifts/mine', async ({req,res}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { gifts: (await service.mine(user)).map(ownerShare) });
  });
  router.on('GET', '/gifts/mine/:slug', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { gift: ownerShare(await service.ownedGiftView(user, params.slug)) });
  });
  router.on('GET', '/gifts/mine/:slug/recipients', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.recipientResults(user, params.slug));
  });
  router.on('GET', '/gifts/mine/:slug/event', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { gift: ownerShare(await service.eventEditor(user, params.slug)) });
  });
  router.on('POST', '/gifts/mine/:slug/event', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.correctInvitation(user, params.slug, await parseJson(req, 65536)));
  });
  router.on('POST', '/gifts/mine/:slug/content-edit', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { design: await service.editPublished(user, params.slug, await parseJson(req, 4096)) });
  });
  router.on('POST', '/gifts/mine/:slug/content-edit/apply', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.editPublished(user, params.slug, await parseJson(req, 4096), true));
  });
  router.on('GET', '/gifts/mine/:slug/cover', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { cover: await service.cover(user, params.slug) });
  });
  router.on('GET', '/gifts/mine/:slug/cover/status', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.coverStatus(user, params.slug));
  });
  router.on('GET', '/gifts/mine/:slug/cover/photo', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    streamPrivateAsset(res, await service.coverPhoto(user, params.slug));
  });
  router.on('GET', '/gifts/mine/:slug/cover/assets/:assetId', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    streamPrivateAsset(res, await service.coverAsset(user, params.slug, params.assetId));
  });
  router.on('GET', '/gifts/mine/:slug/recipients.csv', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    const csv = await service.recipientExport(user, params.slug);
    res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename=recipients.csv', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
    res.end(csv);
  });
  router.on('GET', '/gifts/mine/:slug/recipients.xlsx', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    const workbook = recipientWorkbook(await service.recipientRows(user, params.slug));
    res.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': 'attachment; filename=recipients.xlsx', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
    res.end(workbook);
  });
  router.on('POST', '/gifts/:slug/recipient', async ({req,res,params,url}) => {
    if (!globalReplies.consume('all')) throw localizedError(429, 'errors.gift.replyBusy');
    sendJson(res, 200, { recipient: await service.confirmName(params.slug, url.searchParams.get('invite'), await parseJson(req, 2048), readGiftGrant(req)) });
  });
  router.on('GET', '/gifts/mine/:slug/replies', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    const replies = await service.giftReplies(await service.ownGift(user, params.slug));
    sendJson(res, 200, { replies: replies.map(reply => replyView(reply, true)) });
  });
  router.on('POST', '/gifts/mine/:slug/replies/read', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    const gift = await service.ownGift(user, params.slug);
    const ids = readRequestIds(await parseJson(req, 8192));
    sendJson(res, 200, { unreadCount: await service.markRepliesRead(gift, ids) });
  });
  router.on('POST', '/gifts/mine/:slug/revoke', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { gift: ownerShare(await service.revoke(user, params.slug)) });
  });
  router.on('POST', '/gifts/mine/:slug/archive', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.archive(user, params.slug, await parseJson(req, 1024)));
  });
  router.on('POST', '/gifts/mine/:slug/renew', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.renew(user, params.slug, await parseJson(req, 1024)));
  });
  router.on('POST', '/gifts/mine/:slug/regift', async ({req,res,params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    const result = await service.regift(user, params.slug, await parseJson(req, 4096));
    recordDraft?.(service, req, result);
    sendJson(res, result.replayed ? 200 : 201, result);
  });
  // Tạo quà trực tiếp từ mẫu đã gỡ; quà mới đi qua Card Studio (/gifts/from-design).
  router.on('POST', '/gifts/:slug/unlock', async ({req,res,params,url}) => {
    const { password } = await parseJson(req, 1024);
    const key = `${params.slug}:${clientIp(req)}`;
    if (!unlockLimit.hasCapacity(key)) throw localizedError(429, 'gift.password.tooMany');
    let grant;
    try {
      grant = await service.unlock(params.slug, url.searchParams.get('invite'), url.searchParams.get('r'), password);
    } catch (error) {
      // Guests can share the same Wi-Fi. Only incorrect passwords use its failure budget.
      if (error.messageKey === 'gift.password.wrong') unlockLimit.consume(key);
      throw error;
    }
    sendJson(res, 200, { unlocked: true }, { 'set-cookie': giftSessionCookie(params.slug, req, config.baseUrl, grant) });
  });
  router.on('POST', '/gifts/:slug/roster/open', async ({req,res,params,url}) => {
    if (!globalReplies.consume('all')) throw localizedError(429, 'errors.gift.replyBusy');
    const body = await parseJson(req, 2048);
    const key = `${params.slug}:${clientIp(req)}`;
    if (!unlockLimit.hasCapacity(key)) throw localizedError(429, 'gift.password.tooMany');
    try {
      const token = await service.openRoster(params.slug, url.searchParams.get('invite'), body);
      sendJson(res, 200, { token }, { 'cache-control': 'private, no-store' });
    } catch (error) {
      if (error.messageKey === 'delivery.wrongCredentials') unlockLimit.consume(key);
      throw error;
    }
  });
  router.on('GET', '/gifts/:slug', async ({req,res,params,url}) => {
    sendJson(res, 200, { gift: await readerView(req, params.slug, url) });
  });
  async function sharePreview({ req, res, params }) {
    const gift = await service.sharePreview(params.slug);
    return sendGiftSharePreview(req, res, gift, ref => service.previewSticker(gift, ref));
  }
  router.on('GET', '/gifts/:slug/share-preview.jpg', sharePreview);
  router.on('HEAD', '/gifts/:slug/share-preview.jpg', sharePreview);
  router.on('GET', '/gifts/:slug/status', async ({req,res,params,url}) => {
    if (url.searchParams.get('view') === 'reader-v1') {
      const { gift, etag } = await service.revalidateReader(params.slug, url.searchParams.get('invite'),
        url.searchParams.get('r'), readGiftGrant(req), req.headers['if-none-match'], req.headers['x-momevia-locale']);
      if (!etag) return sendJson(res, 200, { gift: withShareUrl(gift) });
      const headers = { etag, vary: 'Cookie, X-Momevia-Locale', 'cache-control': 'private, no-cache, must-revalidate' };
      if (!gift) {
        res.writeHead(304, headers);
        return res.end();
      }
      return sendJson(res, 200, { gift: withShareUrl(gift) }, headers);
    }
    sendJson(res, 200, await service.publicStatus(params.slug, url.searchParams.get('invite'), url.searchParams.get('r'), readGiftGrant(req)));
  });
  router.on('GET', '/gifts/:slug/photo', async ({req,res,params,url}) => {
    const { filePath, contentType } = await service.photo(params.slug, url.searchParams.get('invite'), url.searchParams.get('r'), readGiftGrant(req));
    streamPrivateAsset(res, { filePath, contentType });
  });
  router.on('GET', '/gifts/:slug/replies', async ({req,res,params,url}) => {
    sendJson(res, 200, { replies: await service.replies(params.slug, url.searchParams.get('invite'), url.searchParams.get('r'), readGiftGrant(req)) });
  });
  router.on('POST', '/gifts/:slug/rsvp', async ({req,res,params,url}) => {
    await rejectAdminResponse(req);
    if (!globalReplies.consume('all')) throw localizedError(429, 'errors.gift.replyBusy');
    const body = await parseJson(req, 1024);
    const rsvp = await service.respondRsvp(params.slug, url.searchParams.get('invite'), url.searchParams.get('r'), body, readGiftGrant(req));
    recordGiftResponse?.(service, req, params.slug, 'rsvp_sent', { token: url.searchParams.get('r') || body?.token, at: rsvp.updatedAt });
    sendJson(res, 200, { rsvp });
  });
  router.on('POST', '/gifts/:slug/replies', async ({req,res,params,url}) => {
    await rejectAdminResponse(req);
    if (!globalReplies.consume('all')) throw localizedError(429, 'errors.gift.replyBusy');
    const body = await parseJson(req, 8192);
    const reply = await service.reply(params.slug, body, clientIp(req), url.searchParams.get('invite'), url.searchParams.get('r'), readGiftGrant(req));
    recordGiftResponse?.(service, req, params.slug, 'reply_sent', { id: reply.id, at: reply.createdAt });
    sendJson(res, 201, { reply: replyView(reply), ...(reply.editKeyHash ? { author: authorMetadata(reply, true) } : {}) });
  });
  const authored = editing => async ({ req, res, params, url }) => {
    if (editing) await rejectAdminResponse(req);
    if (!globalReplies.consume('all')) throw localizedError(429, 'errors.gift.replyBusy');
    const body = await parseJson(req, 8192);
    const result = await service.authorReply(params.slug, editing ? params.id : null, body, url.searchParams.get('invite'), url.searchParams.get('r'), readGiftGrant(req));
    sendJson(res, 200, result);
  };
  router.on('POST', '/gifts/:slug/replies/author', authored(false));
  router.on('POST', '/gifts/:slug/replies/:id/edit', authored(true));
}
