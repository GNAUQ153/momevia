import { parseJson, sendJson } from '../../shared/http.mjs';
import { sendBuiltinThumbnail } from '../../shared/asset-response.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { streamPrivateAsset } from '../../shared/asset-response.mjs';
import { requestLocale } from '../../shared/locale.mjs';
import { imageBody } from '../designs/assets.service.mjs';
import { audioBody } from '../designs/audio.service.mjs';
import { musicBody } from '../designs/music.service.mjs';
import { catalogError } from './validation.mjs';

export { createStudioCatalog } from './service.mjs';
export { requireCatalogIds } from './validation.mjs';

export function registerStudioCatalogRoutes(router, { catalog, resolveUser, designs }) {
  const prefix = '/admin/studio-catalog';
  router.on('GET', '/studio-catalog', async ({ res, url }) =>
    sendJson(res, 200, await catalog.publicList({ kind: url.searchParams.get('kind') })));
  router.on('GET', prefix, async ({ req, res, url }) =>
    sendJson(res, 200, await catalog.adminList(await resolveUser(req), { ...Object.fromEntries(url.searchParams), locale: requestLocale(req) })));
  router.on('GET', prefix + '/:kind/:id', async ({ req, res, params }) =>
    sendJson(res, 200, await catalog.detail(await resolveUser(req), params.kind, params.id)));
  router.on('GET', prefix + '/:kind/:id/history', async ({ req, res, params, url }) =>
    sendJson(res, 200, await catalog.history(await resolveUser(req), params.kind, params.id, Object.fromEntries(url.searchParams))));
  // Thao tác hàng loạt (xuất bản, ẩn, hiện lại); đăng ký trước các route /:kind/:id để "bulk" không bị hiểu là một loại.
  router.on('POST', prefix + '/bulk/:kind/:action', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'publish');
    sendJson(res, 200, await catalog.bulkCommand(actor, params.kind, params.action, await parseJson(req, 16_000)));
  });
  // Nhập mẫu thiệp từ file JSON (cùng giới hạn kích thước với lần lưu thiết kế trong Studio).
  router.on('POST', prefix + '/import-set', async ({ req, res }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    sendJson(res, 201, await catalog.importSetFile(actor, await parseJson(req, 600000), requestLocale(req)));
  });
  router.on('POST', prefix + '/:kind/:id', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    const input = await parseJson(req, 32_000);
    sendJson(res, 200, { item: await catalog.save(actor, params.kind, params.id, input) });
  });
  router.on('POST', prefix + '/set/:id/import', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    const input = await parseJson(req, 4_000);
    const source = await designs.get(actor, input.draftId);
    sendJson(res, 200, { item: await catalog.importSet(actor, params.id, input.expectedRevision, source.document) });
  });
  const editor = prefix + '/set/:id/editor';
  router.on('GET', editor, async ({ req, res, params, url }) =>
    sendJson(res, 200, await catalog.openSetEditor(await resolveUser(req), params.id, requestLocale(req), url.searchParams.get('new') === '1',
      url.searchParams.get('type') ?? undefined, url.searchParams.get('from'))));
  router.on('POST', editor + '/save', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    sendJson(res, 200, await catalog.saveSetDesign(actor, params.id, await parseJson(req, 600000), requestLocale(req)));
  });
  for (const [endpoint, kind, body] of [['assets', 'image', imageBody], ['audio', 'audio', audioBody], ['music', 'music', musicBody]]) {
    router.on('POST', editor + '/' + endpoint, async ({ req, res, params }) => {
      const { storage } = await catalog.detail(await resolveUser(req), 'set', params.id);
      if (!storage.available) throw catalogError(503, 'STUDIO_CATALOG_MIGRATION_REQUIRED');
      if (kind !== 'image') designs.requireSoundCreate();
      sendJson(res, 201, { asset: await catalog.setAssets.upload(kind, await body(req)) });
    });
  }
  router.on('GET', editor + '/assets/:assetId', async ({ req, res, params }) => {
    // Mẫu mới dựng từ bộ có sẵn cần ảnh của bộ đó trước khi được lưu lần đầu.
    requireAdminPermission(await resolveUser(req), 'content');
    streamPrivateAsset(res, { ...await catalog.setAssets.read(params.assetId), range: req.headers.range });
  });
  router.on('GET', '/studio-catalog/set-assets/:id/:revision/:assetId', async ({ req, res, params }) => {
    const version = await catalog.getPublishedVersion('set', params.id, Number(params.revision));
    if (!version?.definition?.assets?.some(ref => ref.assetId === params.assetId))
      throw catalogError(404, 'STUDIO_CATALOG_MEDIA_NOT_FOUND');
    streamPrivateAsset(res, { ...await catalog.setAssets.read(params.assetId), range: req.headers.range });
  });
  router.on('POST', prefix + '/set/:id/duplicate', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    sendJson(res, 200, { item: await catalog.duplicateSet(actor, params.id, await parseJson(req, 4_000)) });
  });
  for (const [kind, endpoint, published] of [['set', 'cover', 'set-covers'], ['resource', 'preview', 'resource-previews']]) {
    const imagePath = prefix + '/' + kind + '/:id/' + endpoint;
    router.on('POST', imagePath, async ({ req, res, params }) => {
      const actor = requireAdminPermission(await resolveUser(req), 'content');
      sendJson(res, 200, { item: await catalog.uploadSetCover(actor, params.id, await parseJson(req, 2_800_000), kind) });
    });
    router.on('GET', imagePath, async ({ req, res, params, url }) => {
      const actor = requireAdminPermission(await resolveUser(req), 'content');
      const bytes = await catalog.setCover(actor, params.id, Number(url.searchParams.get('revision')), kind);
      res.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
      res.end(bytes);
    });
    router.on('GET', '/studio-catalog/' + published + '/:id/:revision', async ({ req, res, params }) =>
      sendBuiltinThumbnail(req, res, await catalog.publicSetCover(params.id, Number(params.revision), kind)));
  }
  router.on('POST', prefix + '/sticker/:id/media', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    sendJson(res, 200, { item: await catalog.uploadSticker(actor, params.id, await parseJson(req, 2_800_000)) });
  });
  router.on('POST', prefix + '/resource/:id/audio', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    sendJson(res, 200, { item: await catalog.uploadResourceAudio(actor, params.id, await parseJson(req, 1_204_096)) });
  });
  router.on('GET', prefix + '/resource/:id/audio', async ({ req, res, params, url }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    const audio = await catalog.resourceAudio(actor, params.id, Number(url.searchParams.get('revision')));
    res.writeHead(200, { 'content-type': 'audio/wav', 'cache-control': 'private, no-store', 'content-length': audio.length });
    res.end(audio);
  });
  router.on('GET', '/studio-catalog/resource-audio/:id/:revision', async ({ res, params }) => {
    const audio = await catalog.publicResourceAudio(params.id, Number(params.revision));
    res.writeHead(200, { 'content-type': 'audio/wav', 'cache-control': 'public, max-age=31536000, immutable', 'content-length': audio.length });
    res.end(audio);
  });
  router.on('GET', prefix + '/sticker/:id/media', async ({ req, res, params, url }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'content');
    const bytes = await catalog.stickerMedia(actor, params.id, Number(url.searchParams.get('revision')));
    res.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
    res.end(bytes);
  });
  router.on('GET', '/studio-catalog/sticker-media/:id/:revision', async ({ req, res, params }) =>
    sendBuiltinThumbnail(req, res, await catalog.publicStickerMedia(params.id, Number(params.revision))));
  router.on('POST', prefix + '/:kind/:id/:action', async ({ req, res, params }) => {
    const actor = requireAdminPermission(await resolveUser(req), 'publish');
    const input = await parseJson(req, 4_000);
    sendJson(res, 200, { item: await catalog.command(actor, params.kind, params.id, params.action, input) });
  });
}
