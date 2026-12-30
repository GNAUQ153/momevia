import { artworkCover, attachToDesign, effectPreview } from './media/artwork.mjs';
import { localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { requireAdminPermission } from '../admin-audit/index.mjs';
import { fields, uuid } from '../designs/errors.mjs';
import { hash } from '../designs/document-hash.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { decideSticker, hideSticker, isPublicSticker, publicStickers, publishSticker, stickerBytes, submitSticker } from './media/stickers.mjs';
import { browse, decide, hide, interact, live, publish, resolveReport, submit } from './community.mjs';
import { bundleItemPreview, bundleLibrary, bundleView, candidatePreview, checkBundleMedia, liveBundle, saveBundle } from './bundles.mjs';

const missing = () => localizedError(404, 'errors.notFound');
const forbidden = () => localizedError(403, 'errors.forbidden');

function auditPreview(state, flags, entry) {
  if (entry.type === 'report' || entry.type === 'version') {
    const versionId = entry.type === 'report'
      ? state.reports.find(row => row.id === entry.targetId)?.versionId : entry.targetId;
    const version = state.versions.find(row => row.id === versionId) ?? state.bundleVersions?.find(row => row.id === versionId);
    if (version) return { kind: 'cover', id: version.id, title: version.title };
  }
  if (entry.type === 'sticker' && flags.publish) {
    const sticker = state.stickers.find(row => row.id === entry.targetId);
    if (isPublicSticker(state, sticker))
      return { kind: 'sticker', id: sticker.id, title: sticker.name };
  }
  if (entry.type === 'artwork' && flags.publish) {
    const row = state.artworks.find(row => row.id === entry.targetId);
    if (row) return { kind: 'artwork', id: entry.targetId, effect: row.effect };
  }
  return undefined;
}

export function reviewItems(state, flags) {
  const versions = flags.publish ? state.versions.filter(v => v.status === 'pending').map(v => ({
    id: v.id, title: v.title, priceVnd: v.priceVnd, mode: v.mode, topic: v.topic, style: v.style, collection: v.collection, revision: v.revision, fields: v.fields,
    effect: effectPreview(v.document), artworkIds: (v.artwork ?? []).map(link => link.id), digest: v.digest, handle: state.profiles.find(p => p.userId === v.ownerId)?.handle,
  })) : [];
  const stickers = flags.publish ? state.stickers.filter(row => ['pending','approved'].includes(row.status)).map(row => ({
    id: row.id, title: row.name, collection: row.collection, status: row.status, revision: row.revision,
    handle: state.profiles.find(p => p.userId === row.ownerId)?.handle,
  })) : [];
  const artwork = flags.publish ? state.artworks.filter(row => row.status === 'pending').map(row => ({
    id: row.id, status: row.status, revision: row.revision, effect: row.effect,
    handle: state.profiles.find(p => p.userId === row.ownerId)?.handle,
  })) : [];
  // Moderation history must not expose payment evidence, private bank details or finance notes.
  const audit = state.audit.slice(-100).map(entry => {
    const { type, decision, at } = entry;
    if (['cost', 'ledger', 'purchase', 'subscription', 'reconciliation', 'payout', 'refund'].includes(type))
      return { type, decision, at };
    return { ...entry, preview: auditPreview(state, flags, entry) };
  });
  const bundles = flags.publish ? (state.bundleVersions ?? []).filter(row => ['pending', 'approved'].includes(row.status))
    .map(row => ({ ...bundleView(row), handle: state.profiles.find(p => p.userId === row.ownerId)?.handle })) : [];
  return { versions, stickers, artwork, bundles, reports: state.reports.filter(r => r.status === 'pending'), audit };
}

export async function checkResources(designs, document, tx) {
  const catalog = designs.studioCatalog;
  await catalog.requireSelectableStickers(null, document.cardStudio, tx);
  await catalog.requireSelectableResources(null, document.cardStudio, tx);
}

async function cover(res, snapshot) {
  if (!snapshot) throw missing();
  sendImage(res, await artworkCover(snapshot));
}

function sendImage(res, bytes) {
  res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
  res.end(bytes);
}

function registerBundles(router, { store, post, intakePost, designs, resolveUser, activeSender }) {
  const check = (state, version, tx) => checkBundleMedia(state, version, document => checkResources(designs, document, tx));
  router.on('GET', '/creator/bundles', async ({ req, res }) => {
    const actor = await resolveUser(req);
    sendJson(res, 200, { ...await store.read(state => bundleLibrary(state, actor)), viewerId: actor.sub });
  });
  router.on('GET', '/creator/bundle-items/:kind/:id', async ({ req, res, params }) => {
    const actor = await resolveUser(req);
    sendImage(res, await store.read(state => candidatePreview(state, actor, params)));
  });
  router.on('GET', '/admin/community/bundles/:id/items/:itemId', async ({ req, res, params }) => {
    requireAdminPermission(await resolveUser(req), 'moderation');
    sendImage(res, await store.read(state => {
      const version = state.bundleVersions?.find(row => row.id === params.id);
      return bundleItemPreview(state, version?.items.find(item => item.id === params.itemId));
    }));
  });
  post('/creator/bundles/:id/hide', (state, actor, input, { params }) => hide(state, actor, params.id, input, true));
  post('/admin/community/bundles/:id/decision', async (state, actor, input, { params, tx }) => {
    const result = decide(state, actor, params.id, input, true);
    if (result.status === 'approved') {
      const version = state.bundleVersions.find(row => row.id === params.id);
      if (!await activeSender(version.ownerId, tx)) throw forbidden();
      await check(state, version, tx);
    }
    return result;
  }, 'moderation', null, 262144);
  intakePost('/creator/bundles', saveBundle, null, null, 262144);
  intakePost('/creator/bundles/:id/submit', async (state, actor, input, { params, tx }) => {
    const result = submit(state, actor, params.id, input, true);
    await check(state, state.bundleVersions.find(row => row.id === result.versionId), tx);
    return result;
  });
  intakePost('/creator/bundles/:id/publish', async (state, actor, input, { params, tx }) => {
    const result = publish(state, actor, params.id, input, true);
    await check(state, liveBundle(state, params.id), tx);
    return result;
  });
}

export function registerCommunity(router, { publicationRouter, store, post, publicationPost,
  publicationIntake, assetPublicationIntake, designs, resolveUser, limit, activeSender, currentAccount }) {
  registerBundles(router, { store, post, intakePost: assetPublicationIntake, designs, resolveUser, activeSender });
  post('/admin/community/reports/:id', (state, actor, input, { params }) =>
    resolveReport(state, actor, params.id, input), 'moderation');
  post('/creator/works/:id/hide', (state, actor, input, { params }) => hide(state, actor, params.id, input));
  post('/creator/stickers/:id/hide', (state, actor, input, { params }) => hideSticker(state, actor, params.id, input));
  router.on('GET', '/admin/community/reviews/:id/cover', async ({ req, res, params }) => {
    requireAdminPermission(await resolveUser(req), 'moderation');
    const snapshot = await store.read(state => state.versions.find(v => v.id === params.id));
    if (snapshot) return cover(res, snapshot);
    sendImage(res, await store.read(state => bundleItemPreview(state,
      state.bundleVersions?.find(v => v.id === params.id)?.items[0], true)));
  });
  const dir = dataPath('designs', 'creator-assets');
  assetPublicationIntake('/creator/assets/:id/submit', (state, actor, input, { params }) => submitSticker(state, actor, params.id, input));
  assetPublicationIntake('/creator/stickers/:id/publish', async (state, actor, input, { params }) => {
    const result = publishSticker(state, actor, params.id, input);
    await stickerBytes(state, params.id, dir);
    return result;
  });
  publicationPost('/admin/community/stickers/:id', async (state, actor, input, { params }) => {
    if (input.decision === 'approve') await stickerBytes(state, params.id, dir, actor);
    return decideSticker(state, actor, params.id, input);
  }, 'moderation');
  publicationRouter.on('GET', '/community/stickers', async ({ res }) => sendJson(res, 200, await store.read(publicStickers)));
  for (const admin of [true, false]) {
    publicationRouter.on('GET', (admin ? '/admin' : '') + '/community/stickers/:id', async ({ req, res, params }) => {
      const actor = admin ? requireAdminPermission(await resolveUser(req), 'moderation') : null;
      const bytes = await store.read(state => stickerBytes(state, params.id, dir, actor));
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, no-store' });
      res.end(bytes);
    });
  }

  publicationIntake('/creator/works/:id/submit', async (state, actor, input, { params, tx }) => {
    const result = submit(state, actor, params.id, input);
    await checkResources(designs, state.versions.find(v => v.id === result.versionId).document, tx);
    return result;
  });
  publicationIntake('/creator/works/:id/publish', async (state, actor, input, { params, tx }) => {
    const result = publish(state, actor, params.id, input);
    await checkResources(designs, live(state, params.id).document, tx);
    return result;
  });
  publicationPost('/admin/community/reviews/:id/decision', (state, actor, input, { params }) =>
    decide(state, actor, params.id, input), 'moderation');

  publicationRouter.on('GET', '/community/works', async ({ req, res, url }) => {
    const actor = await resolveUser(req, undefined, false);
    const query = Object.fromEntries(url.searchParams);
    sendJson(res, 200, await store.read(async (state, tx) => {
      const inactive = new Set();
      if (state.flags.sales) {
        const paid = new Set(state.versions.filter(row => row.priceVnd > 0).map(row => row.id));
        const owners = new Set(state.works.filter(row => paid.has(row.publishedVersionId)).map(row => row.ownerId));
        for (const bundle of state.bundles ?? []) if (bundle.publishedVersionId) owners.add(bundle.ownerId);
        for (const id of owners) if (!await activeSender(id, tx)) inactive.add(id);
      }
      return { ...browse(state, actor, query, inactive), viewerId: actor?.sub ?? null };
    }));
  });
  publicationRouter.on('GET', '/community/works/:id/cover', async ({ res, url, params }) => {
    const versionId = url.searchParams.get('versionId');
    const result = await store.read(async (state, tx) => {
      if (!state.bundles?.some(row => row.id === params.id)) {
        const version = live(state, params.id);
        if (version.priceVnd && !await activeSender(version.ownerId, tx)) throw missing();
        return version;
      }
      const bundle = liveBundle(state, params.id);
      if (bundle.id !== versionId || !await activeSender(bundle.ownerId, tx)) throw missing();
      return bundleItemPreview(state, bundle.items[0], true);
    });
    if (Buffer.isBuffer(result)) return sendImage(res, result);
    if (result.id !== versionId) throw missing();
    return cover(res, result);
  });
  for (const kind of ['follows', 'saves', 'reports']) {
    publicationPost('/community/' + kind, (state, actor, input) => interact(state, actor, kind, input));
  }

  publicationRouter.on('POST', '/community/works/:id/use', async ({ req, res, params }) => {
    const input = await parseJson(req, 4096);
    fields(input, ['expectedOwnerId', 'versionId', 'mutationId']);
    const actor = await resolveUser(req);
    if (actor.role !== 'sender' || actor.sub !== input.expectedOwnerId) throw forbidden();
    if (!limit.consume(actor.sub)) throw localizedError(429, 'errors.rateLimit');
    const mutationId = uuid(input.mutationId);
    const version = await store.read(async (state, tx) => {
      const account = await currentAccount(req, tx);
      if (account?.id !== actor.sub || account.role !== 'sender') throw forbidden();
      const version = live(state, params.id);
      if (!await activeSender(version.ownerId, tx)) throw missing();
      return version;
    });
    if (version.id !== input.versionId) throw localizedError(409, 'errors.validation');
    if (version.priceVnd !== 0) throw forbidden();
    await checkResources(designs, version.document);
    const account = await currentAccount(req);
    if (account?.id !== actor.sub || account.role !== 'sender') throw forbidden();
    // The catalog lock must be released before entering the Designs repository.
    // Replaying the same mutation recovers a draft even if usage recording was interrupted.
    const source = { kind: 'blank' };
    const { design } = await designs.create(actor, { mutationId, source, title: version.title }, {
      copyAssets: attachToDesign(version),
      requestHash: hash({ mutationId, workId: params.id, versionId: version.id }),
      sourceFor: () => ({ source, provenance: { adapter: 'blank', communityVersion: version.id },
        document: structuredClone(version.document) }),
    });
    if (actor.sub !== version.ownerId) await store.update(state => {
      if (!state.usage.some(row => row.designId === design.id)) {
        state.usage.push({ designId: design.id, userId: actor.sub, workId: params.id, versionId: version.id });
      }
    });
    sendJson(res, 200, { designId: design.id });
  });
}
