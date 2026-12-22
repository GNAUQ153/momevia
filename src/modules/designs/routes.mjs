import { recordDraft } from '../analytics/hooks.mjs';
import {LocalVideoAssetsService,localVideoAvailable,localVideoBody,requireLocalVideo} from './local-video.service.mjs';
import { streamPrivateAsset } from '../../shared/asset-response.mjs';
import { localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { canvasError, uuid } from './errors.mjs';
import { designView, giftSummary } from './design-views.mjs';
import { imageBody } from './assets.service.mjs';
import { giftOwnerLinks } from '../gifts/links.mjs';
import { requestLocale } from '../../shared/locale.mjs';
import { AudioAssetsService, audioBody, sfxCatalog, librarySound } from './audio.service.mjs';
import { MusicAssetsService, musicBody } from './music.service.mjs';
import { registerLiveChanges } from './editor/live-changes.mjs';

export function streamAsset(res, file) {
  return streamPrivateAsset(res, file);
}

function requireWriteCapacity(writeLimit, key, res) {
  if (writeLimit.consume(key)) return;
  res.setHeader('retry-after', String(writeLimit.retryAfterSeconds(key)));
  throw canvasError(429, 'CANVAS_RATE_LIMIT', 'Bạn thao tác quá nhanh. Thử lại sau.');
}

// Tài khoản trong cookie có thể đổi từ tab khác khi người dùng đang soạn.
// Chỉ so khớp, không dùng ID phía trình duyệt để cấp quyền hoặc tính hash của thao tác.
function checkDraftOwner(input, actor) {
  if (!input || !Object.hasOwn(input, 'expectedOwnerId')) return;
  if (input.expectedOwnerId !== actor.sub) throw localizedError(409, 'trial.otherPending');
  delete input.expectedOwnerId;
}

// Trình Canvas cũ, kho mẫu và thư viện mẫu/nhạc của Admin đã gỡ; Card Studio chỉ cần bản nháp, ảnh, kiểm tra và xuất bản.
export function registerDesignRoutes(router, { service, assets, resolveUser, config, writeLimit, activity = null }) {
  const audio=new AudioAssetsService(service),video=new LocalVideoAssetsService(service),music=new MusicAssetsService(service);
  const user = req => resolveUser(req, config.jwtSecret);
  const announce = registerLiveChanges(router, service, user);
  const writeUser = async (req, res) => {
    const actor = await user(req);
    requireWriteCapacity(writeLimit, actor.sub, res);
    return actor;
  };
  router.on('GET', '/health', ({ res }) => sendJson(res, 200, { name: 'designs', ok: true, profile: service.profile, capabilities: service.flags }));
  router.on('GET', '/sfx', async ({res})=>{
    const curated=new Map((await service.musicLibrary.list()).items.map(row=>[row.key,row]));
    const catalog=sfxCatalog();
    sendJson(res,200,{...catalog,assets:catalog.assets.filter(a=>curated.get(`sfx:${a.version}:${a.id}`)?.status!=='disabled').map(a=>{
      const row=curated.get(`sfx:${a.version}:${a.id}`),group=row?.theme??a.group;
      return {...a,name:row?.title??a.name,keywords:row?.keywords??a.keywords,group,groupName:catalog.assets.find(item=>item.group===group)?.groupName??a.groupName};
    }),createEnabled:service.flags.sfxCreate!==false});
  });
  router.on('GET', '/sfx/:version/:id', async ({res,params})=>streamAsset(res,librarySound(params.version,params.id)));
  router.on('POST','/designs/:id/video',async({req,res,params})=>{requireLocalVideo(req);const actor=await writeUser(req, res);await service.get(actor,params.id);sendJson(res,201,{asset:await video.upload(actor,params.id,req.headers['x-mutation-id'],await localVideoBody(req))});});
  router.on('POST','/designs/:id/audio',async ({req,res,params})=>{
    const actor=await writeUser(req, res);await service.get(actor,params.id);
    sendJson(res,201,{asset:await audio.upload(actor,params.id,req.headers['x-mutation-id'],await audioBody(req))});
  });
  // Nhạc nền Card Studio: tệp mp3/m4a/wav nguyên bản người gửi chọn từ máy.
  router.on('POST','/designs/:id/music',async ({req,res,params})=>{
    const actor=await writeUser(req, res);await service.get(actor,params.id);
    sendJson(res,201,{asset:await music.upload(actor,params.id,req.headers['x-mutation-id'],await musicBody(req))});
  });
  router.on('GET', '/designs', async ({ req, res, url }) => {
    const numberParam = (key, fallback, max) => { const raw = url.searchParams.get(key); if (raw === null) return fallback; const value = Number(raw); return Number.isSafeInteger(value) && value >= 0 ? Math.min(max, value) : fallback; };
    const limit = Math.max(1, numberParam('limit', 50, 100)); const offset = numberParam('offset', 0, 1000000);
    const designs = await service.list(await user(req), offset, limit);
    sendJson(res, 200, { designs, nextOffset: designs.length === limit ? offset + limit : null });
  });
  // Tạo, nhân bản hoặc lưu thiệp: ghi tài khoản là người làm thiệp hôm nay (không chờ, không chặn khi lỗi).
  const working = actor => void activity?.record(actor);
  const created = (req, res, result, input, actor) => {
    recordDraft(service, req, result, input);
    working(actor);
    sendJson(res, 201, { ...result, localVideoAvailable: localVideoAvailable(req) });
  };
  router.on('POST', '/designs', async ({ req, res }) => {
    const actor = await writeUser(req, res);
    const input = await parseJson(req, 16384);
    if (input?.editor === 'card') checkDraftOwner(input, actor);
    // Kho mẫu, Creator và Envelope Studio cũ đã gỡ: API chỉ tạo bản nháp trống hoặc Card Studio.
    // Tầng service vẫn đọc được bản nháp và quà cũ để giữ dữ liệu và chứng từ.
    if (input?.source?.kind === 'template') throw canvasError(410, 'TEMPLATE_SOURCE_RETIRED', 'Kho mẫu đã ngừng. Hãy tạo thiết kế mới bằng Card Studio.');
    if (input?.purpose !== undefined) throw canvasError(410, 'CREATOR_RETIRED', 'Creator đã ngừng hoạt động.');
    if (input?.editor !== undefined && input.editor !== 'card') throw canvasError(422, 'INVALID_EDITOR', 'Chỉ còn trình thiết kế Card Studio.');
    created(req, res, await service.create(actor, input, { locale: requestLocale(req) }), input, actor);
  });
  router.on('GET', '/designs/:id', async ({ req, res, params }) => sendJson(res, 200, { design: designView(await service.get(await user(req), params.id)), localVideoAvailable: localVideoAvailable(req) }));
  router.on('POST', '/designs/:id/save', async ({ req, res, params }) => {
    const actor = await writeUser(req, res);
    const input = await parseJson(req, 600000);
    checkDraftOwner(input, actor);
    const result = await service.save(actor, params.id, input, announce);
    working(actor);
    sendJson(res, 200, result);
  });
  router.on('POST', '/designs/:id/duplicate', async ({ req, res, params }) => {
    const actor = await writeUser(req, res);
    created(req, res, await service.duplicate(actor, params.id, await parseJson(req, 4096)), undefined, actor);
  });
  router.on('POST', '/designs/:id/archive', async ({ req, res, params }) => {
    service.requireEdit(); const actor = await writeUser(req, res); await service.get(actor, params.id);
    await service.repository.archive(actor.sub, params.id); sendJson(res, 200, { archived: true });
  });
  for (const action of ['restore', 'purge']) {
    router.on('POST', '/designs/:id/' + action, async ({ req, res, params }) => {
      const actor = await writeUser(req, res);
      service.requireEdit();
      await service.repository[action](actor.sub, uuid(params.id, 'designId'));
      sendJson(res, 200, { ok: true });
    });
  }
  router.on('POST', '/designs/:id/preflight', async ({ req, res, params }) => sendJson(res, 200, await service.preflight(await user(req), params.id, await parseJson(req, 4096))));
  router.on('POST', '/designs/:id/assets', async ({ req, res, params }) => {
    const actor = await writeUser(req, res); await service.get(actor, params.id);
    const image = await imageBody(req);
    sendJson(res, 201, { asset: await assets.upload(actor, params.id, req.headers['x-mutation-id'], image, { prizePhoto: req.headers['x-prize-photo'] === '1' }) });
  });
  router.on('GET', '/designs/:id/assets/:assetId', async ({ req, res, params }) => {const file=await assets.owner(await user(req),params.id,params.assetId);if(file.contentType==='video/webm')requireLocalVideo(req);return streamAsset(res,{...file,range:req.headers.range});});
}
export function registerPublicationRoutes(router, { service, resolveUser, config, writeLimit }) {
  router.on('POST', '/gifts/from-design', async ({ req, res }) => {
    const user = await resolveUser(req, config.jwtSecret);
    requireWriteCapacity(writeLimit, user.sub, res);
    const input = await parseJson(req, 1024 * 1024);
    const result = await service.publish(user, input, { locale: requestLocale(req) });
    service.analytics?.published(input.designId, result.gift);
    sendJson(res, result.replayed ? 200 : 201, { ...result, gift: { ...giftSummary(result.gift), ...giftOwnerLinks(config.baseUrl, result.gift) } });
  });
}
