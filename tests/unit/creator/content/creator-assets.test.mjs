import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import sharp from 'sharp';
import { archiveAsset, downloadAsset, listAssets, prepareAsset, readAsset, saveAsset, updateAssetMetadata } from '../../../../src/modules/creator/media/assets.mjs';
import { me } from '../../../../src/modules/creator/profiles.mjs';
import { registerCreatorRoutes } from '../../../../src/modules/creator/routes.mjs';
import { artworkStorageKey } from '../../../../src/modules/designs/assets.service.mjs';
import { DesignsService } from '../../../../src/modules/designs/designs.service.mjs';
import { localizedError, Router } from '../../../../src/shared/http.mjs';
import { createCardDesign } from '../../../../web/js/shared/card-studio/index.js';
import { createDocument } from '../../../../web/js/shared/canvas/index.js';
import { encodeWav } from '../../../../web/js/shared/canvas/resources/audio-pcm.js';

const owner = { sub: 'qa-owner', role: 'sender' };
const other = { sub: 'qa-other', role: 'sender' };
const initialDataRoot = process.env.MOMEVIA_DATA_DIR;
const missing = { status: 404, code: 'CREATOR_ASSET_NOT_FOUND' };
const invalid = { status: 422, code: 'CREATOR_ASSET_INVALID' };
const tooLarge = { status: 413, code: 'CREATOR_ASSET_TOO_LARGE' };
const unavailable = { status: 503, code: 'CREATOR_ASSET_UNAVAILABLE' };
const shape = (width = 24, height = 12) => sharp({ create: { width, height, channels: 4, background: '#3399ff' } });
const input = (bytes, format = 'png') => ({ name: ' Mây ', collection: ' Thiệp ', source: 'upload',
  image: 'data:image/' + format + ';base64,' + bytes.toString('base64') });

async function fixture(t) {
  const root = path.resolve(tmpdir());
  const dir = await fs.mkdtemp(path.join(root, 'momevia-creator-assets-'));
  t.after(async () => {
    assert.equal(path.dirname(dir), root);
    assert.match(path.basename(dir), /^momevia-creator-assets-[a-zA-Z0-9]+$/);
    await fs.rm(dir, { recursive: true, force: true });
  });
  const profiles = [owner, other].map(actor => ({ userId: actor.sub, status: 'pending' }));
  const prepared = await prepareAsset(input(await shape().png().toBuffer()));
  return { state: { profiles, assets: [], flags: { profiles: true, assets: true, publish: true } }, dir, prepared };
}

// Exercise the real router and JSON store without a network listener or a shared data path.
function routes(t, dir, env, designs) {
  process.env.MOMEVIA_DATA_DIR = dir;
  const router = new Router();
  t.after(() => {
    if (initialDataRoot === undefined) delete process.env.MOMEVIA_DATA_DIR;
    else process.env.MOMEVIA_DATA_DIR = initialDataRoot;
  });
  const module = registerCreatorRoutes(router, {
    env, designs, supported: true, mode: 'json',
    resolveUser(req, _secret, required = true) {
      const user = req.actor;
      req.actor = req.current;
      if (!user && required) throw localizedError(401, 'errors.unauthorized');
      return user;
    },
    currentAccount: req => ({ id: req.current.sub, role: req.current.role }),
  });
  t.after(() => module?.close());
  return async (actor, url, body, current = actor) => {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify({ expectedOwnerId: actor?.sub, ...body }))] : []);
    Object.assign(req, { actor, current, url, method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' } });
    const headers = {};
    const result = { headers };
    await router.handle(req, {
      setHeader(name, value) { headers[name] = value; },
      writeHead(status, values) { result.status = status; Object.assign(headers, values); },
      end(data) { result.body = Buffer.isBuffer(data) ? data : JSON.parse(data); },
    });
    return result;
  };
}

test('Admin feature switches persist independently and reopen the same private library', async t => {
  const { dir, prepared } = await fixture(t);
  const admin = { sub: 'qa-admin', role: 'admin' };
  const request = routes(t, dir, {});
  const endpoint = '/admin/community/settings';
  const set = (feature, enabled, expectedRevision, actor = admin, current = actor) =>
    request(actor, endpoint, { feature, enabled, expectedRevision }, current);
  assert.equal((await request(owner, '/creator/assets')).status, 404);
  assert.equal((await set('assets', true, 0, owner)).status, 403);
  assert.equal((await set('assets', true, 0, admin, owner)).status, 401);
  assert.equal((await set('simulation', true, 0)).status, 422);
  assert.equal((await set('assets', true, 0)).status, 200);
  const { body: { asset } } = await request(owner, '/creator/assets', input(prepared.bytes));
  assert.equal((await set('profiles', true, 0)).status, 409);
  assert.equal((await set('profiles', true, 1)).status, 200);
  assert.equal((await request(owner, '/creator/profile', { handle: 'my-studio', name: 'My Studio', bio: '',
    avatar: 'cat', accepted: true, expectedRevision: 0 })).status, 200);
  assert.equal((await request(null, '/community/works')).status, 404);
  assert.equal((await set('publish', true, 2)).status, 200);
  assert.equal((await request(null, '/community/works')).status, 200);
  assert.equal((await set('publish', false, 3)).status, 200);
  assert.equal((await request(null, '/community/works')).status, 200);
  assert.equal((await request(owner, '/creator/works/test/submit', {})).status, 403);
  assert.equal((await set('assets', false, 4)).status, 200);
  assert.equal((await request(owner, '/creator/assets', input(prepared.bytes))).status, 404);
  const restarted = routes(t, dir, {});
  assert.deepEqual((await restarted(admin, endpoint)).body.settings.features, { profiles: true, assets: false, publish: false });
  assert.equal((await restarted(owner, '/creator/assets')).status, 404);
  assert.equal((await restarted(admin, endpoint, { feature: 'assets', enabled: true, expectedRevision: 5 })).status, 200);
  const { body: { assets } } = await restarted(owner, '/creator/assets');
  assert.equal(assets[0].id, asset.id);
});

test('Assets can be enabled alone without exposing profiles, review, distribution or commercial actions', async t => {
  const { dir, prepared } = await fixture(t);
  const request = routes(t, dir, { CREATOR_ASSETS: 'true', COMMUNITY_PUBLISH: 'true' });
  const { body: { settings, flags } } = await request({ sub: 'qa-admin', role: 'admin' }, '/admin/community/settings');
  assert.deepEqual(settings.features, { profiles: false, assets: true, publish: true });
  assert.equal(flags.publish, false);
  const base = '/creator/assets';
  const { body: identity } = await request(owner, '/creator/me');
  assert.equal(identity.viewerId, owner.sub);
  assert.equal(identity.canUsePersonalAssets, true);
  assert.equal(identity.profile, null);
  for (const key of ['canCreate', 'canPublish', 'canSell']) assert.equal(identity[key], false);
  assert.equal((await request(null, base)).status, 401);
  assert.equal((await request({ ...owner, role: 'admin' }, base)).status, 403);
  const draft = input(prepared.bytes);
  assert.equal((await request(owner, base, draft, other)).status, 401);
  assert.equal((await request(other, base, { ...draft, expectedOwnerId: owner.sub })).status, 403);
  assert.deepEqual((await request(owner, base)).body.assets, []);
  const { body: { asset } } = await request(owner, base, draft);
  const item = base + '/' + asset.id;
  for (const url of ['/creator/works', '/creator/drafts', '/admin/community/reviews', '/community/works', '/creator/membership'])
    assert.equal((await request(owner, url)).status, 404);
  for (const url of ['/creator/profile', '/creator/works', item + '/submit', '/admin/community/profile', '/creator/subscribe'])
    assert.equal((await request(owner, url, {})).status, 404);
  assert.equal((await request(owner, base)).body.assets[0].share, false);
  for (const url of [item, item + '/download']) {
    assert.equal((await request(null, url)).status, 401);
    assert.equal((await request(other, url)).status, 404);
  }
  const file = await request(owner, item + '/download');
  assert.equal(file.status, 200);
  assert.equal(file.headers['content-type'], 'image/png');
  assert.equal(file.headers['cache-control'], 'private, no-store');
  assert.match(file.headers['content-disposition'], /^attachment;.*filename\*=UTF-8''M%C3%A2y\.png$/);
  assert.deepEqual(file.body, prepared.bytes);
  assert.equal((await request(owner, item + '/download', undefined, other)).status, 403);
  assert.deepEqual((await request(owner, item)).body, file.body);
  const patch = { expectedRevision: 1, name: 'Én', collection: 'Xuân' };
  assert.equal((await request(other, item + '/metadata', patch)).status, 404);
  assert.equal((await request(owner, item + '/metadata', patch)).body.asset.revision, 2);
  assert.equal((await request(owner, item + '/metadata', patch)).status, 409);
  assert.equal((await request(owner, item + '/archive', {})).status, 200);
  assert.equal((await request(owner, item + '/download')).status, 404);
  const effect = '/creator/effects/prepare';
  const frames = Buffer.concat([Buffer.alloc(16, 255), Buffer.alloc(16)]);
  const animation = (await sharp(frames, { raw: { channels: 4, width: 2, height: 4, pageHeight: 2 } })
    .gif({ delay: [100, 120] }).toBuffer()).toString('base64');
  assert.equal((await request(other, effect, { expectedOwnerId: owner.sub, animation })).status, 403);
  assert.deepEqual((await request(owner, effect, { animation })).body.frameDelays, [100, 120]);
  const extra = { name: 'Animation', collection: '', source: 'upload', animation };
  const saved = await request(owner, '/creator/assets', extra);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.asset.kind, 'effect');
  assert.deepEqual(saved.body.asset.frameDelays, [100, 120]);
  const animatedFile = '/creator/assets/' + saved.body.asset.id + '/download';
  assert.equal((await request(other, animatedFile)).status, 404);
  const download = await request(owner, animatedFile);
  assert.equal(download.headers['content-type'], 'image/webp');
  const webp = await sharp(download.body, { animated: true }).metadata();
  assert.deepEqual(webp.delay, [100, 120]);
  const fast = (await sharp(frames, { raw: { channels: 4, width: 2, height: 4, pageHeight: 2 } })
    .webp({ lossless: true, delay: [15, 100] }).toBuffer()).toString('base64');
  const playback = { frameDelays: [30, 200], frameSpeed: 2 };
  const fastSaved = await request(owner, '/creator/assets', { ...extra, animation: fast, playback });
  assert.equal(fastSaved.status, 200);
  assert.deepEqual(fastSaved.body.asset.frameDelays, [30, 200]);
  assert.equal(fastSaved.body.asset.frameSpeed, 2);
  const fastDownload = await request(owner, '/creator/assets/' + fastSaved.body.asset.id + '/download');
  assert.deepEqual((await sharp(fastDownload.body, { animated: true }).metadata()).delay, [15, 100]);
  assert.equal((await request(owner, '/creator/assets', { ...extra, animation: fast, playback: { ...playback, frameSpeed: 1 } })).status, 422);
});

async function savedElement(t, bytes, kind = 'image', mime = 'image/png', ext = 'png') {
  const { dir } = await fixture(t);
  const id = randomUUID();
  const designId = randomUUID();
  const cardStudio = createCardDesign({ mode: 'invitation' });
  if (kind === 'image') cardStudio.card.assetId = id;
  if (kind === 'music') cardStudio.music = { assetId: id };
  if (kind === 'audio') cardStudio.items.record = { kind: 'record', assetId: id };
  if (kind === 'video') cardStudio.items.video = { kind: 'video', assetId: id };
  const design = { id: designId, ownerId: owner.sub, revision: 3, createdAt: '2026-01-01T12:00:00.000Z',
    document: { cardStudio, assets: [{ assetId: id, kind }] }, provenance: { adapter: 'blank' } };
  const asset = { id, designId, ownerId: owner.sub, status: 'ready', mediaKind: kind, mime, bytes: bytes.length,
    contentHash: 'sha256:' + createHash('sha256').update(bytes).digest('hex'),
    storageKey: id + '.' + ext, createdAt: '2026-01-01T12:00:01.000Z' };
  const repository = { get: (user, key) => user === owner.sub && key === designId ? design : null,
    getAsset: (user, key) => user === owner.sub && key === id ? asset : null };
  const designs = new DesignsService({ repository, mediaRoot: dir });
  await fs.writeFile(designs.assetPath(asset), bytes);
  const request = routes(t, dir, { CREATOR_ASSETS: 'true' }, designs);
  const url = '/creator/designs/' + designId + '/assets/' + id + '/download?revision=3';
  return { design, asset, repository, cardStudio, dir, request, url };
}

test('Element exports require the current, selected owner media and reject template copies, stale revisions and changed sessions', async t => {
  const bytes = await shape().withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const { design, asset, repository, cardStudio, request, url } = await savedElement(t, bytes, 'image', 'image/jpeg', 'jpg');
  const result = await request(owner, url);
  assert.equal(result.status, 200);
  const image = await sharp(result.body).metadata();
  assert.deepEqual([image.width, image.height, image.format, image.exif], [12, 24, 'png', undefined]);
  assert.match(result.headers['content-disposition'], /^attachment;.*\.png$/);
  assert.equal((await request(null, url)).status, 401);
  assert.equal((await request(other, url)).status, 404);
  assert.equal((await request(owner, url, undefined, other)).status, 403);
  assert.equal((await request(owner, url.replace('revision=3', 'revision=2'))).status, 409);
  assert.equal((await request(owner, url.split('?')[0])).status, 422);
  delete cardStudio.card.assetId;
  assert.equal((await request(owner, url)).status, 404);
  cardStudio.envelope.assetId = asset.id;
  const storageKey = asset.storageKey;
  asset.storageKey = artworkStorageKey(owner.sub, asset.id);
  assert.equal((await request(owner, url)).status, 403);
  asset.storageKey = storageKey;
  const createdAt = asset.createdAt;
  asset.createdAt = design.createdAt;
  assert.equal((await request(owner, url)).status, 403);
  asset.createdAt = createdAt;
  asset.designId = randomUUID();
  assert.equal((await request(owner, url)).status, 403);
  const original = { ...design, id: asset.designId };
  repository.get = (user, key) => key === asset.designId ? original : design;
  assert.equal((await request(owner, url)).status, 200);
  original.provenance.artworkIds = [asset.id];
  assert.equal((await request(owner, url)).status, 403);
  delete original.provenance.artworkIds;
  asset.contentHash = 'sha256:' + 'a'.repeat(64);
  assert.equal((await request(owner, url)).status, 503);
});

test('Exported effects are playable WebP animations with transparent pixels, ordered frames and saved playback speed', async t => {
  const raw = { width: 96, height: 288, channels: 4 };
  const data = Buffer.alloc(raw.width * raw.height * 4);
  for (let i = 0; i < 3; i++) {
    const offset = ((96 * i + 48) * 96 + 48) * 4;
    data[offset + i] = 255;
    data[offset + 3] = 255;
  }
  const bytes = await sharp(data, { raw }).png().toBuffer();
  const { cardStudio, asset, request, url } = await savedElement(t, bytes);
  delete cardStudio.card.assetId;
  cardStudio.backgroundEffect = { assetId: asset.id, frameDelays: [150, 210, 240], frameSpeed: 1.5 };
  const result = await request(owner, url);
  assert.equal(result.status, 200);
  assert.equal(result.headers['content-type'], 'image/webp');
  assert.match(result.headers['content-disposition'], /^attachment;.*\.webp$/);
  const animation = sharp(result.body, { animated: true });
  const meta = await animation.metadata();
  assert.deepEqual([meta.format, meta.width, meta.pageHeight, meta.pages, meta.delay], ['webp', 96, 96, 3, [100, 140, 160]]);
  assert.deepEqual(await animation.ensureAlpha().raw().toBuffer(), data);
  cardStudio.backgroundEffect.frameDelays.pop();
  assert.equal((await request(owner, url)).status, 422);
});

test('Only personal audio and music with matching types are exported, and local video remains guarded', async t => {
  const bytes = Buffer.from(encodeWav(new Float32Array(4410)));
  for (const kind of ['audio', 'music']) {
    const { request, url } = await savedElement(t, bytes, kind, 'audio/wav', 'wav');
    const file = await request(owner, url);
    assert.equal(file.status, 200);
    assert.equal(file.headers['content-type'], 'audio/wav');
    assert.match(file.headers['content-disposition'], /^attachment;.*\.wav$/);
    assert.deepEqual(file.body, bytes);
  }
  const wrong = await savedElement(t, bytes, 'music', 'audio/mpeg', 'mp3');
  assert.equal((await wrong.request(owner, wrong.url)).status, 422);
  const video = await savedElement(t, bytes, 'video', 'video/webm', 'webm');
  assert.equal((await video.request(owner, video.url)).status, 403);
});

test('Creator can submit a system template for review through the same draft and artwork routes as a blank card', async t => {
  const { dir } = await fixture(t);
  const draft = templateId => {
    const document = createDocument({ presetId: 'envelope-basic' });
    document.cardStudio = createCardDesign({ templateId });
    return { id: randomUUID(), title: 'QA Card', revision: 3, ownerId: owner.sub, document,
      source: { kind: 'blank' }, provenance: templateId ? { selectedCardTemplate: templateId } : {} };
  };
  const blank = draft(null), system = draft('editorial-noir'), received = draft('cherry-post');
  blank.document.cardStudio.card.elements = structuredClone(system.document.cardStudio.card.elements)
    .filter(item => item.type === 'image' || item.props.binding === 'message');
  system.createdAt = '2026-10-01T10:00:00Z';
  const imported = { id: randomUUID(), createdAt: system.createdAt, ownerId: owner.sub, designId: system.id, status: 'ready' };
  const uploaded = { ...imported, id: randomUUID(), createdAt: '2026-10-01T11:00:00Z' };
  system.document.cardStudio.card.assetId = imported.id;
  system.document.cardStudio.envelope.assetId = uploaded.id;
  system.document.assets = [imported, uploaded].map(asset => ({ assetId: asset.id, kind: 'image' }));
  received.provenance.regift = true;
  const rows = [blank, system, received];
  const designs = {
    repository: {
      list: async () => rows,
      draftImages: async () => [imported, uploaded],
      getAsset: async (_, id) => [imported, uploaded].find(asset => asset.id === id),
    },
    get: async (_, id) => rows.find(row => row.id === id),
    studioCatalog: { requireSelectableStickers() {}, requireSelectableResources() {} },
  };
  const request = routes(t, dir, { CREATOR_ASSETS: 'true', CREATOR_PROFILES: 'true', COMMUNITY_PUBLISH: 'true' }, designs);
  const profile = { handle: 'qa-cards', name: 'QA Cards', avatar: 'cat', bio: '', accepted: true, expectedRevision: 0 };
  assert.equal((await request(owner, '/creator/profile', profile)).status, 200);
  const admin = { sub: 'qa-admin', role: 'admin' };
  assert.equal((await request(admin, '/admin/community/profile', {
    userId: owner.sub, expectedRevision: 1, decision: 'approve', reason: '',
  })).status, 200);
  const drafts = await request(owner, '/creator/drafts');
  assert.deepEqual(drafts.body.designs.map(row => row.id), [blank.id, system.id]);
  const form = { id: null, expectedRevision: 0, designId: system.id, designRevision: 3, title: 'QA Card',
    topic: '', style: '', collection: '', fields: ['message', 'photo'], rights: true, artworkIds: [] };
  assert.equal((await request(owner, '/creator/drafts/' + received.id + '/artwork')).status, 403);
  const artwork = '/creator/drafts/' + system.id + '/artwork';
  assert.deepEqual((await request(owner, artwork)).body.images.map(image => image.assetId), [uploaded.id]);
  assert.equal((await request(owner, artwork, { assetId: imported.id, designRevision: 3, confirmed: true })).status, 403);
  assert.equal((await request(owner, '/creator/works', { ...form, designId: received.id })).status, 403);
  assert.equal((await request(owner, '/creator/works', { ...form, rights: false })).status, 422);
  assert.equal((await request(owner, '/creator/works', { ...form, designRevision: 2 })).status, 409);
  for (const design of [blank, system]) {
    assert.equal((await request(owner, '/creator/drafts/' + design.id + '/artwork')).status, 200);
    const saved = await request(owner, '/creator/works', { ...form, designId: design.id });
    assert.equal(saved.status, 200);
    const submitted = await request(owner, '/creator/works/' + saved.body.work.id + '/submit', { expectedRevision: 1, confirmed: true });
    assert.equal(submitted.status, 200);
    assert.equal(submitted.body.work.status, 'pending');
  }
});

test('Publishing still requires a Creator and changing feature flags hides existing profile data', async t => {
  const { dir } = await fixture(t);
  const request = routes(t, dir, { CREATOR_ASSETS: 'true', CREATOR_PROFILES: 'true', COMMUNITY_PUBLISH: 'true' });
  for (const url of ['/creator/works', '/creator/drafts']) assert.equal((await request(owner, url)).status, 403);
  assert.equal((await request(owner, '/creator/assets/unknown/submit', { confirmed: true })).status, 403);
  const profile = { handle: 'may-qa', name: 'QA', avatar: 'cat', bio: '', accepted: true, expectedRevision: 0 };
  const saved = await request(owner, '/creator/profile', profile);
  assert.equal(saved.body.canUsePersonalAssets, true);
  assert.equal(saved.body.canPublish, false);
  const assetsOnly = routes(t, dir, { CREATOR_ASSETS: 'true' });
  assert.equal((await assetsOnly(owner, '/creator/me')).body.profile, null);
  const profilesOnly = routes(t, dir, { CREATOR_PROFILES: 'true' });
  const { body } = await profilesOnly(owner, '/creator/me');
  assert.equal(body.canUsePersonalAssets, false);
  assert.equal(body.profile.handle, profile.handle);
  assert.equal((await profilesOnly(owner, '/creator/assets')).status, 404);
  assert.equal((await profilesOnly(owner, '/creator/effects/prepare', {})).status, 404);
});

test('Ink keeps faint pixels and strokes touching the border, removes hidden RGB and rejects blank drawings', async () => {
  const pixels = Buffer.alloc(12 * 10 * 4);
  const raw = { width: 12, height: 10, channels: 4 };
  const ink = async () => prepareAsset({ ...input(await sharp(pixels, { raw }).png().toBuffer()), source: 'ink' });
  await assert.rejects(ink(), invalid);
  pixels.set([255, 0, 0, 255], 12 * 4 * 3);
  pixels.set([0, 255, 0, 1], (12 * 5 + 6) * 4);
  pixels.set([33, 55, 77, 0], 12 * 4);
  const result = await ink();
  assert.deepEqual([result.width, result.height], [9, 7]);
  const cropped = await sharp(result.bytes).raw().toBuffer();
  assert.deepEqual([...cropped.slice(0, 4)], [0, 0, 0, 0]);
  assert.equal(cropped[(9 * 2) * 4 + 3], 255);
  assert.equal(cropped[(9 * 4 + 6) * 4 + 3], 1);
});

test('JPEG orientation is applied, metadata discarded and WebP dimensions scaled proportionally', async () => {
  const jpeg = await shape().withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const { bytes } = await prepareAsset(input(jpeg, 'jpeg'));
  const meta = await sharp(bytes).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['png', 12, 24]);
  for (const key of ['exif', 'icc', 'xmp', 'iptc', 'orientation']) assert.equal(meta[key], undefined);
  const webp = await shape(2000, 500).webp().toBuffer();
  const result = await prepareAsset(input(webp, 'webp'));
  assert.deepEqual([result.width, result.height], [1024, 256]);
});

test('Rejects content spoofing, malformed requests and oversized inputs before storing media', async () => {
  const png = await shape().png().toBuffer();
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  for (const value of [input(svg), input(svg, 'svg+xml'), input(png, 'jpeg'), input(png.subarray(0, 20)),
    { ...input(png), source: 'admin' }, { ...input(png), ownerId: 'other' }, { ...input(png), priceVnd: 1 },
    { ...input(png), image: input(png).image + '!!' }, { ...input(png), name: ' ' }, { ...input(png), collection: {} }])
    await assert.rejects(prepareAsset(value), invalid);
  await assert.rejects(prepareAsset(input(Buffer.alloc(2 * 1024 * 1024 + 1))), tooLarge);
  await assert.rejects(prepareAsset(input(await shape(8193, 1).png().toBuffer())), tooLarge);
  await assert.rejects(prepareAsset(input(await shape(4001, 4000).png().toBuffer())), tooLarge);
});

test('Private IDs, metadata, ownership and immutable media survive duplicate uploads and archiving', async t => {
  const { state, dir, prepared } = await fixture(t);
  const { asset } = await saveAsset(state, owner, prepared, dir);
  assert.deepEqual(asset, { id: asset.id, name: 'Mây', collection: 'Thiệp', source: 'upload', width: 24, height: 12,
    revision: 1, canUse: true, canDownload: true, downloadReason: null });
  assert.deepEqual(await saveAsset(state, owner, prepared, dir), { asset });
  assert.deepEqual(listAssets(state, owner), { assets: [asset] });
  assert.deepEqual(listAssets(state, other), { assets: [] });
  await assert.rejects(readAsset(state, other, asset.id, dir), missing);
  assert.throws(() => archiveAsset(state, other, asset.id), missing);
  const second = await saveAsset(state, other, prepared, dir);
  assert.notEqual(second.asset.id, asset.id);
  assert.equal(state.assets.length, 2);
  assert.deepEqual(await fs.readdir(dir), [prepared.hash + '.png']);
  assert.deepEqual(archiveAsset(state, owner, asset.id), { archived: true });
  assert.deepEqual(listAssets(state, owner), { assets: [] });
  await assert.rejects(readAsset(state, owner, asset.id, dir), missing);
  assert.deepEqual(await readAsset(state, other, second.asset.id, dir), prepared.bytes);
  assert.deepEqual(await saveAsset(state, owner, prepared, dir), { asset: { ...asset, revision: 2 } });
  assert.equal(state.assets.length, 2);
});

test('Private media stays with the Sender through registration, moderation, suspension and restoration', async t => {
  const { state, dir, prepared } = await fixture(t);
  state.profiles = [];
  const { asset } = await saveAsset(state, owner, prepared, dir);
  for (const status of [null, 'pending', 'changes', 'active', 'suspended', 'pending']) {
    state.profiles = status ? [{ userId: owner.sub, status }] : [];
    const identity = me(state, owner);
    assert.equal(identity.canUsePersonalAssets, true);
    assert.equal(identity.canPublish, status === 'active');
    assert.equal(identity.canCreate, ['pending', 'changes', 'active'].includes(status));
    assert.deepEqual(listAssets(state, owner).assets, [asset]);
    assert.deepEqual((await downloadAsset(state, owner, asset.id, dir)).bytes, prepared.bytes);
    assert.deepEqual(await saveAsset(state, owner, prepared, dir), { asset });
  }
  assert.deepEqual(listAssets(state, other).assets, []);
  await assert.rejects(readAsset(state, other, asset.id, dir), missing);
  await assert.rejects(downloadAsset(state, other, asset.id, dir), missing);
  for (const actor of [{ ...owner, role: 'admin' }, { ...owner, role: 'guest' }]) {
    assert.throws(() => listAssets(state, actor), { status: 403 });
    assert.throws(() => archiveAsset(state, actor, asset.id), { status: 403 });
    await assert.rejects(readAsset(state, actor, asset.id, dir), { status: 403 });
    await assert.rejects(saveAsset(state, actor, prepared, dir), { status: 403 });
  }
  await assert.rejects(readAsset(state, null, asset.id, dir), { status: 401 });
  state.flags.assets = false;
  assert.throws(() => listAssets(state, owner), { status: 403 });
  await assert.rejects(saveAsset(state, owner, prepared, dir), { status: 403 });
  await assert.rejects(downloadAsset(state, owner, asset.id, dir), { status: 403 });
  assert.equal(state.assets[0].archivedAt, null);
});

test('Legacy asset edits preserve immutable snapshots and export rechecks the source and claims', async t => {
  const { state, dir, prepared } = await fixture(t);
  const { asset } = await saveAsset(state, owner, prepared, dir);
  delete state.assets[0].revision;
  const pinned = { ownerId: owner.sub, hash: prepared.hash, name: asset.name, status: 'approved' };
  state.stickers = [pinned];
  const patch = { name: 'Mưa', collection: '', expectedRevision: 1 };
  for (const change of [{ ownerId: other.sub }, { source: 'upload' }, { name: 'Line\nbreak' }, { collection: {} }])
    assert.throws(() => updateAssetMetadata(state, owner, asset.id, { ...patch, ...change }), invalid);
  assert.equal(updateAssetMetadata(state, owner, asset.id, patch).asset.revision, 2);
  assert.equal(pinned.name, asset.name);
  assert.deepEqual((await downloadAsset(state, owner, asset.id, dir)).bytes, prepared.bytes);
  state.artworks = [{ ownerId: other.sub, stickerHash: prepared.hash, status: 'approved' }];
  assert.equal(listAssets(state, owner).assets[0].downloadReason, 'restricted_source');
  await assert.rejects(downloadAsset(state, owner, asset.id, dir), { status: 403 });
  state.artworks = [];
  const bundle = { ownerId: other.sub, status: 'pending', items: [{ kind: 'sticker', hash: prepared.hash }] };
  state.bundleVersions = [bundle];
  assert.equal(listAssets(state, owner).assets[0].canDownload, true);
  for (const status of ['approved', 'hidden']) {
    bundle.status = status;
    await assert.rejects(downloadAsset(state, owner, asset.id, dir), { status: 403 });
  }
  bundle.ownerId = owner.sub;
  assert.equal(listAssets(state, owner).assets[0].canDownload, true);
  state.assets[0].status = 'blocked';
  assert.equal(listAssets(state, owner).assets[0].canDownload, false);
  await assert.rejects(downloadAsset(state, owner, asset.id, dir), { status: 403 });
});

test('Owner count and retained byte quotas reject new media before any disk write', async t => {
  const { state, dir, prepared } = await fixture(t);
  const quota = { status: 413, code: 'CREATOR_ASSET_QUOTA' };
  state.assets = Array.from({ length: 100 }, () => ({ ownerId: owner.sub, bytes: 1, archivedAt: 'archived' }));
  await assert.rejects(saveAsset(state, owner, prepared, dir), quota);
  state.assets = [{ ownerId: owner.sub, bytes: 32 * 1024 * 1024 }];
  await assert.rejects(saveAsset(state, owner, prepared, dir), quota);
  assert.deepEqual(await fs.readdir(dir), []);
  await saveAsset(state, other, prepared, dir);
});

test('Tampered upload, corrupted or missing file and malformed stored key fail closed', async t => {
  const { state, dir, prepared } = await fixture(t);
  await assert.rejects(saveAsset(state, owner, { ...prepared }, dir), invalid);
  const { asset } = await saveAsset(state, owner, prepared, dir);
  const file = path.join(dir, prepared.hash + '.png');
  await fs.writeFile(file, 'broken');
  await assert.rejects(readAsset(state, owner, asset.id, dir), unavailable);
  await assert.rejects(saveAsset(state, other, prepared, dir), unavailable);
  assert.equal(state.assets.length, 1);
  assert.equal(await fs.readFile(file, 'utf8'), 'broken');
  assert.deepEqual(await fs.readdir(dir), [prepared.hash + '.png']);
  await fs.unlink(file);
  await assert.rejects(readAsset(state, owner, asset.id, dir), unavailable);
  state.assets[0].hash = '../other';
  await assert.rejects(readAsset(state, owner, asset.id, dir), unavailable);
  prepared.bytes.fill(0);
  await assert.rejects(saveAsset(state, owner, prepared, dir), invalid);
});
