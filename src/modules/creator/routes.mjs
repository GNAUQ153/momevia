import { prepareEffect } from './media/effects.mjs';
import { artworkCover, artworkView, artworkBytes, draftArtworkIds, prepareArtwork, submitArtwork, reviewArtwork } from './media/artwork.mjs';
import { localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { prepareAsset, saveAsset, listAssets, readAsset, archiveAsset, downloadAsset, updateAssetMetadata,
  downloadDesignAsset, mediaExtensions } from './media/assets.mjs';
import { prepareAvatar, readAvatar, saveCreatorProfile } from './media/avatars.mjs';
import { canPublishTemplateSource } from '../designs/design-views.mjs';
import { requireCreator, saveWork, workSummary } from './works.mjs';
import { registerCommerce } from './commerce-routes.mjs';
import { registerMembership, simulationFlags } from './membership-routes.mjs';
import { seller } from './subscription.mjs';
import { registerCommunity, reviewItems } from './public-routes.mjs';
import { creatorStore } from './store.mjs';
import { me, requirePersonalAssets, reviewProfile } from './profiles.mjs';
import { creatorFeatures, creatorSettings, updateCreatorSettings } from './settings.mjs';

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
  const flags = { profiles: supported && env.CREATOR_PROFILES === 'true', assets: supported && env.CREATOR_ASSETS === 'true',
    publish: supported && env.COMMUNITY_PUBLISH === 'true' };
  Object.assign(flags, supported ? simulationFlags(env) : { simulation: false, subscription: false });
  const feeBps = Number(env.CREATOR_QA_FEE_BPS);
  flags.sales = flags.simulation && flags.profiles && flags.publish && env.COMMUNITY_SALES === 'true' && !!env.CREATOR_QA_FEE_BPS &&
    Number.isInteger(feeBps) && feeBps >= 0 && feeBps <= 500;
  flags.payouts = flags.simulation && env.CREATOR_PAYOUTS === 'true';
  if (flags.sales) flags.feeBps = feeBps;
  if (!supported) {
    router.on('GET', '/creator/features', ({ res }) => sendJson(res, 200, flags));
    return;
  }
  const store = creatorStore({ mode, mysqlClient, flags: state => creatorFeatures(state, flags) });
  const featureFlags = async () => creatorFeatures({ creatorSettings: await store.readSettings() }, flags);
  router.on('GET', '/creator/features', async ({ res }) => {
    res.setHeader('cache-control', 'no-store');
    sendJson(res, 200, await featureFlags());
  });
  const limit = new RateLimiter({ limit: 60, windowMs: 60_000 });
  const principal = req => resolveUser(req);
  const requireFeature = (current, feature, intake) => {
    const names = [feature].flat().filter(Boolean);
    if (names.some(name => !current[name])) throw localizedError(404, 'errors.notFound');
    if (intake && (!current.accepting || (names.includes('profiles') && !current.profileIntake) ||
        (names.includes('publish') && !current.publicationIntake)))
      throw localizedError(403, 'creator.settings.pausedError');
  };
  const scopedRouter = feature => ({ on(method, path, handler) {
    router.on(method, path, async context => {
      requireFeature(await featureFlags(), feature);
      return handler(context);
    });
  } });
  const registerPost = (feature, intake) => (path, handler, permission, prepare, maxBytes = 16384) => router.on('POST', path, async context => {
    const { req, res } = context;
    const currentFlags = feature || intake ? await featureFlags() : null;
    if (feature) requireFeature(currentFlags, feature);
    const actor = await principal(req);
    if (permission) requireAdminPermission(actor, permission);
    if (intake) requireFeature(currentFlags, feature, true);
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
      requireFeature(state.flags, feature, intake);
      return handler(state, current, input, { ...context, user, prepared, tx });
    });
    sendJson(res, 200, result);
  });
  const post = registerPost(null, false);
  const workIntake = registerPost(['profiles', 'assets'], true);
  router.on('GET', '/admin/community/settings', async ({ req, res }) => {
    const actor = requireAdminPermission(await principal(req), 'operations');
    const state = { creatorSettings: await store.readSettings() };
    res.setHeader('cache-control', 'private, no-store');
    sendJson(res, 200, { viewerId: actor.sub, settings: creatorSettings(state, flags), flags: creatorFeatures(state, flags) });
  });
  post('/admin/community/settings', (state, actor, input) => ({
    viewerId: actor.sub, ...updateCreatorSettings(state, actor, input, flags),
  }), 'operations');
  if (flags.simulation) {
    registerMembership(router, { post, workIntake, store, flags, activeSender, principal, env });
    registerCommerce(router, { post, store, flags, activeSender, principal, designs, limit, currentAccount });
  }
  const profileRouter = scopedRouter('profiles');
  const publicationRouter = scopedRouter('publish');
  const assetRouter = scopedRouter('assets');
  const workRouter = scopedRouter(['profiles', 'assets']);
  const assetPublicationRouter = scopedRouter(['publish', 'assets']);
  const assetPost = registerPost('assets', false);
  const profilePost = registerPost('profiles', false);
  const profileIntake = registerPost('profiles', true);
  const publicationPost = registerPost('publish', false);
  const publicationIntake = registerPost('publish', true);
  const assetPublicationIntake = registerPost(['publish', 'assets'], true);
  const registerGet = target => (path, handler) => target.on('GET', path, async context => {
    const actor = await principal(context.req);
    const result = await handler(actor, context);
    sendJson(context.res, 200, { ...result, viewerId: actor.sub });
  });
  const identityRouter = { on(method, path, handler) {
    router.on(method, path, async context => {
      const current = await featureFlags();
      if (!current.assets && !current.profiles) throw localizedError(404, 'errors.notFound');
      return handler(context);
    });
  } };
  registerGet(identityRouter)('/creator/me', actor => store.read(state => ({
    ...me(state, actor), ...(state.flags.profiles && flags.simulation ? seller(state, actor.sub) : {}), flags: state.flags,
  })));
  {
    const dir = dataPath('designs', 'creator-assets');
    const recheckOwner = async (req, actor) => {
      const current = await principal(req);
      requirePersonalAssets(current, await featureFlags());
      if (current.sub !== actor.sub) throw localizedError(403, 'errors.forbidden');
    };
    assetRouter.on('POST', '/creator/effects/prepare', async ({ req, res }) => {
      const actor = await principal(req);
      requirePersonalAssets(actor);
      if (!limit.consume(actor.sub)) throw localizedError(429, 'errors.rateLimit');
      const { expectedOwnerId, animation } = await parseJson(req, 2_800_000);
      if (expectedOwnerId !== actor.sub) throw localizedError(403, 'errors.forbidden');
      const result = await prepareEffect(animation);
      await recheckOwner(req, actor);
      res.setHeader('cache-control', 'private, no-store');
      sendJson(res, 200, result);
    });
    registerGet(assetRouter)('/creator/assets', actor => store.read(state => {
      const { assets } = listAssets(state, actor);
      const { canPublish } = me(state, actor);
      return { assets: assets.map(asset => {
        const entry = state.flags.profiles ? state.stickers.find(row => row.assetId === asset.id && row.ownerId === actor.sub) : null;
        return { ...asset, share: canPublish, submission: entry && { id: entry.id, status: entry.status, revision: entry.revision,
          name: entry.name, collection: entry.collection, reason: entry.reason,
          published: entry.status === 'approved' && entry.distributedAt !== null } };
      }) };
    }));
    assetRouter.on('GET', '/creator/assets/:id', async ({ req, res, params }) => {
      const actor = await principal(req);
      const bytes = await store.read(state => readAsset(state, actor, params.id, dir));
      await recheckOwner(req, actor);
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, no-store' });
      res.end(bytes);
    });
    assetRouter.on('GET', '/creator/assets/:id/download', async ({ req, res, params }) => {
      const actor = await principal(req);
      const file = await store.read(state => downloadAsset(state, actor, params.id, dir));
      await recheckOwner(req, actor);
      sendDownload(res, file);
    });
    assetRouter.on('GET', '/creator/designs/:designId/assets/:id/download', async ({ req, res, params, url }) => {
      const actor = await principal(req);
      if (!limit.consume(actor.sub)) throw localizedError(429, 'errors.rateLimit');
      const expectedRevision = Number(url.searchParams.get('revision'));
      const file = await downloadDesignAsset({ designs, store, flags: await featureFlags(), actor, req, designId: params.designId, id: params.id, expectedRevision });
      await recheckOwner(req, actor);
      sendDownload(res, file);
    });
    assetPost('/creator/assets', (state, actor, input, { prepared }) => saveAsset(state, actor, prepared, dir),
      null, (actor, input) => { requirePersonalAssets(actor); return prepareAsset(input); }, 2800000);
    assetPost('/creator/assets/:id/metadata', (state, actor, input, { params }) => updateAssetMetadata(state, actor, params.id, input));
    assetPost('/creator/assets/:id/archive', (state, actor, input, { params }) => {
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
  profileIntake('/creator/profile', (state, actor, input, context) =>
    ({ ...saveCreatorProfile(state, actor, input, context), flags: state.flags }), null, prepareAvatar, 2_800_000);
  profileRouter.on('GET', '/creator/avatars/:id', async ({ req, res, params }) => {
    const actor = await resolveUser(req, undefined, false);
    const bytes = await store.read((state, tx) => readAvatar(state, actor, params.id, id => activeSender(id, tx)));
    res.writeHead(200, { 'content-type': 'image/webp', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' });
    res.end(bytes);
  });
  {
    const creator = actor => store.read(state => requireCreator(state, actor));
    {
      const draft = async (actor, id) => {
        await creator(actor);
        const design = await designs.get(actor, id);
        if (!canPublishTemplateSource(design)) throw localizedError(403, 'errors.forbidden');
        return design;
      };
      registerGet(assetPublicationRouter)('/creator/drafts/:designId/artwork', async (actor, { params }) => {
        const design = await draft(actor, params.designId);
        const ids = await draftArtworkIds(designs, actor, design);
        return store.read(state => artworkView(state, actor, design, ids));
      });
      assetPublicationIntake('/creator/drafts/:designId/artwork', (state, actor, input, { prepared }) => submitArtwork(state, actor, prepared),
        null, async (actor, input, { params }) => prepareArtwork(designs, actor, await draft(actor, params.designId), input));
      publicationRouter.on('GET', '/creator/artwork/:id', async ({ req, res, params }) => {
        const actor = await principal(req);
        if (actor.role === 'admin') requireAdminPermission(actor, 'moderation');
        const bytes = await store.read(state => artworkBytes(state, actor, params.id));
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
        res.end(bytes);
      });
      publicationPost('/admin/community/artwork/:id', (state, actor, input, { params }) =>
        reviewArtwork(state, actor, params.id, input), 'moderation');
    }
    registerGet(workRouter)('/creator/drafts', async (actor, { url }) => {
      await creator(actor);
      const offset = Number(url.searchParams.get('offset') || 0);
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) throw localizedError(422, 'errors.validation');
      const rows = mode === 'mysql'
        ? (await mysqlClient.execute(`SELECT id,title,revision,
          JSON_CONTAINS_PATH(provenance,'one','$.publishedEdit','$.communityVersion','$.paidCommunity','$.regift','$.derived') AS derived
          FROM designs WHERE owner_id=? AND archived_at IS NULL AND source_kind='blank'
          AND JSON_CONTAINS_PATH(document,'one','$.cardStudio') ORDER BY updated_at DESC,id DESC LIMIT ? OFFSET ?`, [actor.sub, 100, offset]))[0]
        : await designs.repository.list(actor.sub, { offset, limit: 100 });
      const eligible = mode === 'mysql' ? row => row.derived === 0 : canPublishTemplateSource;
      return { designs: rows.filter(eligible).map(({ id, title, revision }) => ({ id, title, revision })), nextOffset: rows.length === 100 ? offset + 100 : null };
    });
    workRouter.on('GET', '/creator/works/:id/cover', async ({ req, res, params }) => {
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
    registerGet(workRouter)('/creator/works', actor => store.read(state => {
      requireCreator(state, actor);
      return { works: state.works.filter(w => w.ownerId === actor.sub).map(w => ({
        ...workSummary(w), uses: state.usage.filter(row => row.workId === w.id).length,
        saves: state.saves.filter(row => row.workId === w.id).length,
      })), flags: state.flags };
    }));
    workIntake('/creator/works', (state, actor, input, { prepared }) => saveWork(state, actor, input, prepared),
      null, async (actor, input) => { await creator(actor); return designs.get(actor, input.designId); });
  }
  registerCommunity(profileRouter, { publicationRouter, store, flags, post: profilePost, publicationPost,
    publicationIntake, assetPublicationIntake, designs, resolveUser, limit, activeSender, currentAccount });
  profileRouter.on('GET', '/admin/community/reviews', async ({ req, res }) => {
    const actor = requireAdminPermission(await principal(req), 'moderation');
    sendJson(res, 200, await store.read(state => ({ viewerId: actor.sub, profiles: state.profiles, ...reviewItems(state, state.flags) })));
  });
  profilePost('/admin/community/profile', reviewProfile, 'moderation');
  return { close: () => limit.close() };
}
