import { prepareEffect } from './effects.mjs';
import { artworkCover, artworkView, artworkBytes, prepareArtwork, submitArtwork, reviewArtwork } from './artwork.mjs';
import { localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { prepareAsset, saveAsset, listAssets, readAsset, archiveAsset, downloadAsset, updateAssetMetadata,
  downloadDesignAsset, mediaExtensions } from './assets.mjs';
import { prepareAvatar, readAvatar, saveCreatorProfile } from './avatars.mjs';
import { originalDraft, requireCreator, saveWork, workSummary } from './works.mjs';
import { registerCommerce } from './commerce-routes.mjs';
import { registerMembership, simulationFlags } from './membership-routes.mjs';
import { seller } from './subscription.mjs';
import { registerCommunity, reviewItems } from './public-routes.mjs';
import { creatorStore } from './store.mjs';
import { me, requirePersonalAssets, reviewProfile } from './profiles.mjs';

function sendDownload(res, { bytes, name, mime, playback }) {
  const ext = mediaExtensions[mime];
  const stem = name.toWellFormed().replace(/[^\p{L}\p{M}\p{N} _-]/gu, '_').trim() || 'Momevia';
  const filename = encodeURIComponent(stem + '.' + ext);
  res.writeHead(200, { 'content-type': mime, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
    'content-disposition': 'attachment; filename="momevia.' + ext + '"; filename*=UTF-8\'\'' + filename,
    ...(playback ? { 'x-momevia-effect-timing': JSON.stringify(playback) } : {}) });
  res.end(bytes);
}

export function registerCreatorRoutes(router, { resolveUser, currentAccount, activeSender, designs, supported, mode, mysqlClient, env = process.env }) {
  const flags = { profiles: supported && env.CREATOR_PROFILES === 'true', assets: supported && env.CREATOR_ASSETS === 'true', publish: false };
  flags.publish = flags.profiles && env.COMMUNITY_PUBLISH === 'true';
  Object.assign(flags, supported ? simulationFlags(env) : { simulation: false, subscription: false });
  const feeBps = Number(env.CREATOR_QA_FEE_BPS);
  flags.sales = flags.simulation && flags.publish && env.COMMUNITY_SALES === 'true' && !!env.CREATOR_QA_FEE_BPS &&
    Number.isInteger(feeBps) && feeBps >= 0 && feeBps <= 500;
  flags.payouts = flags.simulation && env.CREATOR_PAYOUTS === 'true';
  if (flags.sales) flags.feeBps = feeBps;
  router.on('GET', '/creator/features', ({ res }) => sendJson(res, 200, flags));
  if (!flags.profiles && !flags.assets && !flags.simulation) return;
  const store = creatorStore({ mode, mysqlClient, flags });
  const limit = new RateLimiter({ limit: 60, windowMs: 60_000 });
  const principal = req => resolveUser(req);
  const post = (path, handler, permission, prepare, maxBytes = 16384) => router.on('POST', path, async context => {
    const { req, res } = context;
    const actor = await principal(req);
    if (permission) requireAdminPermission(actor, permission);
    if (!limit.consume(actor.sub)) throw localizedError(429, 'errors.rateLimit');
    const { expectedOwnerId, ...input } = await parseJson(req, maxBytes);
    if (expectedOwnerId !== actor.sub) throw localizedError(403, 'errors.forbidden');
    // Prepare media and read the source revision before locking the manifest (one SQL connection is sufficient).
    const prepared = prepare ? await prepare(actor, input, context) : null;
    const result = await store.update(async (state, tx) => {
      const user = await currentAccount(req, tx);
      if (!user || user.id !== actor.sub) throw localizedError(401, 'errors.unauthorized');
      const current = { sub: user.id, role: user.role };
      if (permission) requireAdminPermission(current, permission);
      return handler(state, current, input, { ...context, user, prepared, tx });
    });
    sendJson(res, 200, result);
  });
  if (flags.simulation) {
    registerMembership(router, { post, store, flags, activeSender, principal, env });
    registerCommerce(router, { post, store, flags, activeSender, principal, designs, limit, currentAccount });
  }
  if (!flags.profiles && !flags.assets) return { close: () => limit.close() };
  const get = (path, handler) => router.on('GET', path, async context => {
    const actor = await principal(context.req);
    const result = await handler(actor, context);
    sendJson(context.res, 200, { ...result, viewerId: actor.sub });
  });
  get('/creator/me', actor => store.read(state => ({
    ...me(state, actor), ...(flags.profiles && flags.simulation ? seller(state, actor.sub) : {}), flags,
  })));
  if (flags.assets) {
    const dir = dataPath('designs', 'creator-assets');
    const recheckOwner = async (req, actor) => {
      const current = await principal(req);
      requirePersonalAssets(current, flags);
      if (current.sub !== actor.sub) throw localizedError(403, 'errors.forbidden');
    };
    router.on('POST', '/creator/effects/prepare', async ({ req, res }) => {
      const actor = await principal(req);
      requirePersonalAssets(actor, flags);
      if (!limit.consume(actor.sub)) throw localizedError(429, 'errors.rateLimit');
      const { expectedOwnerId, animation } = await parseJson(req, 2_800_000);
      if (expectedOwnerId !== actor.sub) throw localizedError(403, 'errors.forbidden');
      const result = await prepareEffect(animation);
      await recheckOwner(req, actor);
      res.setHeader('cache-control', 'private, no-store');
      sendJson(res, 200, result);
    });
    get('/creator/assets', actor => store.read(state => {
      const { assets } = listAssets(state, actor);
      const { canPublish } = me(state, actor);
      return { assets: assets.map(asset => {
        const entry = flags.profiles ? state.stickers.find(row => row.assetId === asset.id && row.ownerId === actor.sub) : null;
        return { ...asset, share: canPublish, submission: entry && { id: entry.id, status: entry.status, revision: entry.revision,
          name: entry.name, collection: entry.collection, reason: entry.reason,
          published: entry.status === 'approved' && entry.distributedAt !== null } };
      }) };
    }));
    router.on('GET', '/creator/assets/:id', async ({ req, res, params }) => {
      const actor = await principal(req);
      const bytes = await store.read(state => readAsset(state, actor, params.id, dir));
      await recheckOwner(req, actor);
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, no-store' });
      res.end(bytes);
    });
    router.on('GET', '/creator/assets/:id/download', async ({ req, res, params }) => {
      const actor = await principal(req);
      const file = await store.read(state => downloadAsset(state, actor, params.id, dir));
      await recheckOwner(req, actor);
      sendDownload(res, file);
    });
    router.on('GET', '/creator/designs/:designId/assets/:id/download', async ({ req, res, params, url }) => {
      const actor = await principal(req);
      if (!limit.consume(actor.sub)) throw localizedError(429, 'errors.rateLimit');
      const expectedRevision = Number(url.searchParams.get('revision'));
      const file = await downloadDesignAsset({ designs, store, flags, actor, req, designId: params.designId, id: params.id, expectedRevision });
      await recheckOwner(req, actor);
      sendDownload(res, file);
    });
    post('/creator/assets', (state, actor, input, { prepared }) => saveAsset(state, actor, prepared, dir),
      null, (actor, input) => { requirePersonalAssets(actor, flags); return prepareAsset(input); }, 2800000);
    post('/creator/assets/:id/metadata', (state, actor, input, { params }) => updateAssetMetadata(state, actor, params.id, input));
    post('/creator/assets/:id/archive', (state, actor, input, { params }) => {
      if (Object.keys(input).some(key => key !== 'expectedRevision') ||
          (input.expectedRevision !== undefined && !Number.isSafeInteger(input.expectedRevision)))
        throw localizedError(422, 'errors.validation');
      const referenced = state.bundles?.some(bundle => bundle.ownerId === actor.sub &&
        state.bundleVersions?.some(version => version.workId === bundle.id &&
          (version.id === bundle.publishedVersionId || (version.status === 'pending' && version.id === bundle.versionId)) &&
          version.items.some(item => item.kind === 'sticker' && item.id === params.id)));
      if (state.stickers.some(s => s.ownerId === actor.sub && s.assetId === params.id && ['approved', 'pending'].includes(s.status)))
        throw localizedError(409, 'errors.validation');
      if (referenced) throw localizedError(409, 'errors.validation');
      return archiveAsset(state, actor, params.id, input.expectedRevision);
    });
  }
  if (!flags.profiles) return { close: () => limit.close() };
  post('/creator/profile', (state, actor, input, context) =>
    ({ ...saveCreatorProfile(state, actor, input, context), flags }), null, prepareAvatar, 2_800_000);
  router.on('GET', '/creator/avatars/:id', async ({ req, res, params }) => {
    const actor = await resolveUser(req, undefined, false);
    const bytes = await store.read((state, tx) => readAvatar(state, actor, params.id, id => activeSender(id, tx)));
    res.writeHead(200, { 'content-type': 'image/webp', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' });
    res.end(bytes);
  });
  if (flags.assets) {
    const creator = actor => store.read(state => requireCreator(state, actor));
    if (flags.publish) {
      const draft = async (actor, id) => {
        await creator(actor);
        const design = await designs.get(actor, id);
        if (!originalDraft(design)) throw localizedError(403, 'errors.forbidden');
        return design;
      };
      get('/creator/drafts/:designId/artwork', async (actor, { params }) => {
        const design = await draft(actor, params.designId);
        return store.read(state => artworkView(state, actor, design));
      });
      post('/creator/drafts/:designId/artwork', (state, actor, input, { prepared }) => submitArtwork(state, actor, prepared),
        null, async (actor, input, { params }) => prepareArtwork(designs, actor, await draft(actor, params.designId), input));
      router.on('GET', '/creator/artwork/:id', async ({ req, res, params }) => {
        const actor = await principal(req);
        if (actor.role === 'admin') requireAdminPermission(actor, 'moderation');
        const bytes = await store.read(state => artworkBytes(state, actor, params.id));
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
        res.end(bytes);
      });
      post('/admin/community/artwork/:id', (state, actor, input, { params }) =>
        reviewArtwork(state, actor, params.id, input), 'moderation');
    }
    get('/creator/drafts', async (actor, { url }) => {
      await creator(actor);
      const offset = Number(url.searchParams.get('offset') || 0);
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) throw localizedError(422, 'errors.validation');
      const rows = mode === 'mysql'
        ? (await mysqlClient.execute(`SELECT id,title,revision,JSON_UNQUOTE(JSON_EXTRACT(document,'$.cardStudio.templateId')) AS template,
          JSON_CONTAINS_PATH(provenance,'one','$.publishedEdit','$.selectedCardTemplate','$.communityVersion','$.regift','$.derived') AS derived
          FROM designs WHERE owner_id=? AND archived_at IS NULL AND source_kind='blank'
          AND JSON_CONTAINS_PATH(document,'one','$.cardStudio') ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?`, [actor.sub, 100, offset]))[0]
        : await designs.repository.list(actor.sub, { offset, limit: 100 });
      const eligible = mode === 'mysql' ? row => !row.derived && (!row.template || row.template === 'null') : originalDraft;
      return { designs: rows.filter(eligible).map(({ id, title, revision }) => ({ id, title, revision })), nextOffset: rows.length === 100 ? offset + 100 : null };
    });
    router.on('GET', '/creator/works/:id/cover', async ({ req, res, params }) => {
      const actor = await principal(req);
      const snapshot = await store.read(state => {
        requireCreator(state, actor);
        return state.works.find(w => w.ownerId === actor.sub && w.id === params.id);
      });
      if (!snapshot) throw localizedError(404, 'errors.notFound');
      const bytes = await artworkCover(snapshot);
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, no-store' });
      res.end(bytes);
    });
    get('/creator/works', actor => store.read(state => {
      requireCreator(state, actor);
      return { works: state.works.filter(w => w.ownerId === actor.sub).map(w => ({
        ...workSummary(w), uses: state.usage.filter(row => row.workId === w.id).length,
        saves: state.saves.filter(row => row.workId === w.id).length,
      })), flags };
    }));
    post('/creator/works', (state, actor, input, { prepared }) => saveWork(state, actor, input, prepared),
      null, async (actor, input) => { await creator(actor); return designs.get(actor, input.designId); });
  }
  registerCommunity(router, { store, flags, post, designs, resolveUser, limit, activeSender, currentAccount });
  router.on('GET', '/admin/community/reviews', async ({ req, res }) => {
    const actor = requireAdminPermission(await principal(req), 'moderation');
    sendJson(res, 200, await store.read(state => ({ viewerId: actor.sub, profiles: state.profiles, ...reviewItems(state, flags) })));
  });
  post('/admin/community/profile', reviewProfile, 'moderation');
  return { close: () => limit.close() };
}
