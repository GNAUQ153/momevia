import { parseJson, sendJson } from '../../shared/http.mjs';
import { sendBuiltinThumbnail } from '../../shared/asset-response.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';

export { createStudioCatalog } from './service.mjs';

export function registerStudioCatalogRoutes(router, { catalog, resolveUser, designs }) {
  const prefix = '/admin/studio-catalog';
  router.on('GET', '/studio-catalog', async ({ res, url }) =>
    sendJson(res, 200, await catalog.publicList({ kind: url.searchParams.get('kind') })));
  router.on('GET', prefix, async ({ req, res, url }) =>
    sendJson(res, 200, await catalog.adminList(await resolveUser(req), Object.fromEntries(url.searchParams))));
  router.on('GET', prefix + '/:kind/:id', async ({ req, res, params }) =>
    sendJson(res, 200, await catalog.detail(await resolveUser(req), params.kind, params.id)));
  router.on('GET', prefix + '/:kind/:id/history', async ({ req, res, params, url }) =>
    sendJson(res, 200, await catalog.history(await resolveUser(req), params.kind, params.id, Object.fromEntries(url.searchParams))));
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
