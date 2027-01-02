import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JsonRepository } from '../../../src/shared/storage.mjs';
import { Router } from '../../../src/shared/http.mjs';
import { GiftService } from '../../../src/modules/gifts/gifts.service.mjs';
import { registerRoutes } from '../../../src/modules/gifts/routes.mjs';
import { JsonDesignRepository } from '../../../src/modules/designs/json.repository.mjs';
import { JourneyService } from '../../../src/modules/analytics/service.mjs';
import { recordGiftResponse } from '../../../src/modules/analytics/hooks.mjs';
import { checkAuthorRace } from '../../integration/runtime/reply-author-edit.mjs';

const day = 86400000, epoch = Date.UTC(2026, 9, 12, 2);
const secret = () => randomBytes(32).toString('base64url');
function fixture(t, mode, audience = 'sender') {
  t.mock.timers.enable({ apis: ['Date'], now: epoch });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-author-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const giftsRepo = new JsonRepository(path.join(root, 'gifts.json'));
  const repliesRepo = new JsonRepository(path.join(root, 'replies.json'));
  const repository = new JsonDesignRepository(path.join(root, 'canvas.json'));
  const owner = { sub: randomUUID() }, other = { sub: randomUUID() };
  const gift = { id: randomUUID(), userId: owner.sub, slug: randomBytes(18).toString('base64url'), templateId: 'sunny-wishes',
    recipientName: 'QA', senderName: 'QA', message: 'QA', access: { open: 'link', send: 'link', read: audience },
    replyCount: 0, createdAt: new Date().toISOString(), expiresAt: new Date(epoch + 7 * day).toISOString() };
  if (mode === 'canvas') {
    gift.documentSnapshot = { bindings: {}, assets: [], elements: [], scenes: [] };
    const state = repository.read();
    state.publications.fixture = { ownerId: owner.sub, result: { gift } };
    repository.write(state);
  } else giftsRepo.insert(gift);
  const events = new Map(), session = randomUUID();
  const analytics = new JourneyService({ repository: { insert: async r => { if (!events.has(r.key)) events.set(r.key, r); } },
    secret: 'synthetic-qa', enabled: true });
  const allow = { consume: () => true };
  const config = { baseUrl: 'http://localhost' };
  const service = new GiftService({ giftsRepo, repliesRepo, config, repliesLimit: allow, canvas: { repository, profile: { mode: 'json' }, flags: { read: true } } });
  service.analytics = analytics;
  const router = new Router();
  registerRoutes(router, { service, config, recordGiftResponse, globalReplies: allow, resolveUser: req => req.headers.cookie === 'owner' ? owner : req.headers.cookie === 'admin' ? { sub: randomUUID(), role: 'admin' } : other });
  async function call(url, body, cookie) {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    Object.assign(req, { method: body ? 'POST' : 'GET', url, socket: { remoteAddress: '127.0.0.1' }, headers: {
      'content-type': 'application/json', 'sec-fetch-site': 'same-origin', origin: 'http://localhost',
      'x-momevia-journey-session': session, cookie,
    } });
    let status, cacheControl, data;
    await router.handle(req, { setHeader() {}, writeHead(code, headers) { status = code; cacheControl = headers['cache-control']; },
      end(bytes) { data = JSON.parse(bytes); } });
    return { status, cacheControl, data };
  }
  const update = patch => mode === 'canvas' ? repository.mutateGift(gift.id, row => Object.assign(row, patch)) : giftsRepo.update(gift.id, patch);
  return { call, slug: gift.slug, ownerCookie: 'owner', otherCookie: 'other', query: '', root, analytics, events, update,
    storedGift: () => service.validateSlug(gift.slug),
    secondLegacyGift: () => giftsRepo.insert({ ...gift, id: randomUUID(), slug: randomBytes(18).toString('base64url') }) };
}

test('Admin sessions cannot send or edit replies or RSVPs on a card', async t => {
  const f = fixture(t, 'legacy', 'link');
  const root = '/gifts/' + f.slug;
  for (const url of [root + '/replies', root + '/replies/' + randomUUID() + '/edit', root + '/rsvp']) {
    const { status, data } = await f.call(url, { name: 'Admin', message: 'Kiểm tra' }, 'admin');
    assert.equal(status, 403, url);
    assert.equal(data.messageKey, 'errors.gift.adminResponse', url);
  }
  assert.equal((await f.storedGift()).replyCount, 0);
  const sent = await f.call(root + '/replies', { name: 'Khách', message: 'Chúc mừng' }, f.otherCookie);
  assert.notEqual(sent.status, 403);
});

for (const adapter of ['legacy', 'canvas']) {
  test(adapter + ' JSON sends once, allows author correction under sender-only read and preserves counters', async t => {
    const f = fixture(t, adapter);
    const { proof, winning } = await checkAuthorRace(f);
    const gift = await f.storedGift();
    assert.equal(gift.replyCount, 2);
    assert.equal(gift.unreadCount, 1);
    await f.analytics.close();
    assert.equal([...f.events.values()].filter(row => row.type === 'reply_sent').length, 2);
    const eventText = JSON.stringify([...f.events.values()]);
    assert.ok(![f.slug, proof.intentId, proof.editKey, winning.message].some(value => eventText.includes(value)));
    for (const filename of fs.readdirSync(f.root)) assert.ok(!fs.readFileSync(path.join(f.root, filename), 'utf8').includes(proof.editKey),
      'The server stored a browser author secret in plaintext');
  });

  test(adapter + ' JSON measures 24 hours from creation, keeps read access until gift expiry and respects sender controls', async t => {
    const f = fixture(t, adapter, 'link');
    const root = '/gifts/' + f.slug + '/replies';
    const proof = { intentId: randomUUID(), editKey: secret() };
    const send = await f.call(root, { ...proof, name: 'QA', message: 'QA initial' });
    assert.equal(send.status, 201);
    const id = send.data.reply.id;
    const read = () => f.call(root + '/author', proof);
    const edit = (revision, message) => f.call(root + '/' + id + '/edit', { editKey: proof.editKey, expectedRevision: revision, message });
    for (const message of ['', ' '.repeat(4), 'x'.repeat(1001), null]) assert.equal((await edit(0, message)).status, 400);
    for (const revision of [null, '0', -1, 0.5]) assert.equal((await edit(revision, 'QA invalid version')).status, 422);
    const extra = await f.call(root + '/' + id + '/edit', { editKey: proof.editKey, message: 'QA', expectedRevision: 0, name: 'QA replacement' });
    assert.equal(extra.status, 422);
    assert.equal((await read()).data.author.revision, 0);
    assert.equal((await f.call(root)).status, 200);
    const shared = await f.call(root);
    assert.ok(shared.data.replies[0].message === 'QA initial');
    assert.ok(!/author|edit.?key|hash|revision|editableUntil|canEdit/i.test(JSON.stringify(shared.data)));
    await f.update({ access: { open: 'link', send: 'disabled', read: 'sender' } });
    const disabled = await read();
    assert.equal(disabled.status, 200);
    assert.equal(disabled.data.author.canEdit, false);
    assert.equal((await edit(0, 'QA disabled')).status, 403);
    await f.update({ access: { open: 'link', send: 'link', read: 'sender' } });
    t.mock.timers.setTime(epoch + day - 1);
    const last = await edit(0, 'QA last permitted');
    assert.equal(last.status, 200);
    assert.equal(last.data.author.revision, 1);
    assert.equal(Date.parse(last.data.author.editableUntil), epoch + day);
    for (const offset of [0, 1, day]) {
      t.mock.timers.setTime(epoch + day + offset);
      const own = await read();
      assert.equal(own.status, 200);
      assert.equal(own.data.author.canEdit, false);
      assert.ok(own.data.reply.message === 'QA last permitted');
      assert.equal((await edit(1, 'QA too late')).status, 410);
    }
    await f.update({ expiresAt: new Date(epoch + day).toISOString() });
    assert.equal((await read()).status, 410);
    assert.equal((await edit(1, 'QA expired')).status, 410);
    await f.analytics.close();
    assert.equal(f.events.size, 1);
  });
}

test('self registration keeps two authors distinct on the same link even when their display names match', async t => {
  const f = fixture(t, 'legacy');
  const giftPath = '/gifts/' + f.slug;
  await f.update({ recipientMode: 'self', recipients: [], access: { open: 'link', send: 'link', read: 'link' } });
  const [a, b] = [secret(), secret()];
  for (const token of [a, b]) assert.equal((await f.call(giftPath + '/recipient', { token, name: 'QA' })).status, 200);
  const replyPath = giftPath + '/replies';
  const proof = { editKey: secret(), intentId: randomUUID() };
  const same = { ...proof, name: 'QA', message: 'QA initial' };
  const create = await f.call(replyPath + '?r=' + a, same);
  assert.equal(create.status, 201);
  const edit = { editKey: proof.editKey, expectedRevision: 0, message: 'QA correction' };
  const editPath = replyPath + '/' + create.data.reply.id + '/edit';
  for (const token of ['', '?r=' + b]) {
    assert.ok([403, 404].includes((await f.call(editPath + token, edit)).status));
    assert.ok([403, 404].includes((await f.call(replyPath + '/author' + token, proof)).status));
  }
  assert.equal((await f.call(editPath + '?r=' + a, edit)).status, 200);
  assert.deepEqual((await f.call(replyPath + '?r=' + b)).data.replies, []);
  const shared = await f.call(replyPath + '?r=' + a);
  assert.ok(shared.data.replies[0].message === edit.message);
  assert.ok(!/author|edit.?key|hash|revision|editableUntil|canEdit/i.test(JSON.stringify(shared.data)));
  assert.equal((await f.storedGift()).replyCount, 1);
  await f.analytics.close();
  assert.equal(f.events.size, 1);
});

test('a reply is bound to its own card when the same intent and author code are presented on another card', async t => {
  const f = fixture(t, 'legacy');
  const first = '/gifts/' + f.slug + '/replies', second = '/gifts/' + f.secondLegacyGift().slug + '/replies';
  const proof = { intentId: randomUUID(), editKey: secret() };
  const payload = { ...proof, name: 'QA', message: 'QA scoped' };
  const left = await f.call(first, payload);
  assert.equal(left.status, 201);
  assert.equal((await f.call(second + '/author', proof)).status, 404);
  const update = { editKey: proof.editKey, expectedRevision: 0, message: 'QA independent' };
  assert.equal((await f.call(second + '/' + left.data.reply.id + '/edit', update)).status, 404);
  const right = await f.call(second, payload);
  assert.equal(right.status, 201);
  assert.ok(right.data.reply.id !== left.data.reply.id);
  assert.equal((await f.call(second + '/' + right.data.reply.id + '/edit', update)).status, 200);
  const own = await f.call(first + '/author', proof);
  assert.ok(own.data.reply.message === payload.message);
  assert.equal(own.data.author.revision, 0);
  await f.analytics.close();
  assert.equal(f.events.size, 2);
});

test('older clients can still send; a legacy reply cannot be claimed and malformed proofs leave the inbox untouched', async t => {
  const f = fixture(t, 'legacy');
  const root = '/gifts/' + f.slug + '/replies';
  const payload = { intentId: randomUUID(), name: 'QA', message: 'QA old client' };
  const one = await f.call(root, payload);
  assert.equal(one.status, 201);
  assert.ok(!Object.hasOwn(one.data, 'author'));
  assert.equal((await f.call(root, payload)).data.reply.id, one.data.reply.id);
  const proof = { intentId: payload.intentId, editKey: secret() };
  assert.equal((await f.call(root + '/author', proof)).status, 404);
  const legacyReplay = await f.call(root, { ...payload, editKey: proof.editKey });
  assert.equal(legacyReplay.status, 201);
  assert.ok(legacyReplay.data.reply.id === one.data.reply.id && !Object.hasOwn(legacyReplay.data, 'author'));
  assert.equal((await f.call(root + '/author', proof)).status, 404);
  assert.equal((await f.call(root, { ...payload, editKey: proof.editKey, message: 'QA changed' })).status, 409);
  const canonical = Buffer.alloc(32).toString('base64url');
  const alias = canonical.slice(0, -1) + 'B'; // same decoded bytes, nonzero pad bits
  for (const key of ['', 'short', canonical + '=', alias]) {
    const invalid = await f.call(root, { ...payload, intentId: randomUUID(), editKey: key });
    assert.equal(invalid.status, 422);
  }
  const missing = await f.call(root + '/' + one.data.reply.id + '/edit', { message: 'QA', expectedRevision: 0 });
  assert.ok([404, 422].includes(missing.status));
  const noIntent = await f.call(root, { name: 'QA', message: 'QA anonymous' });
  assert.equal(noIntent.status, 201);
  assert.equal((await f.call('/gifts/mine/' + f.slug + '/replies', undefined, 'owner')).data.replies.length, 2);
  await f.analytics.close();
});
