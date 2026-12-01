import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import test from 'node:test';
import { JourneyService } from '../../src/modules/analytics/service.mjs';
import { registerJourneyRoutes } from '../../src/modules/analytics/routes.mjs';
import { createGiftAccess } from '../../src/modules/gifts/access.mjs';
import { GiftService } from '../../src/modules/gifts/gifts.service.mjs';
import { registerRoutes } from '../../src/modules/gifts/routes.mjs';
import { HttpError, Router } from '../../src/shared/http.mjs';

const token = () => randomBytes(32).toString('base64url');
const noLimit = { consume: () => true };
const day = 86_400_000;
const sender = 'fixture-owner';
function makeGift(extra = {}) {
  return { id: randomUUID(), slug: randomBytes(18).toString('base64url'), userId: sender, templateId: 'confetti',
    recipientName: 'QA-R', senderName: 'QA-S', message: 'QA-G', createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 4 * day).toISOString(), ...extra };
}

function fixture(t, gifts) {
  let replies = [];
  const giftsRepo = {
    all: () => structuredClone(gifts),
    update: (id, values) => Object.assign(gifts.find(gift => gift.id === id), values),
    mutate: (id, update) => update(gifts.find(gift => gift.id === id)),
  };
  const repliesRepo = {
    all: () => structuredClone(replies),
    insert: reply => replies.push(structuredClone(reply)),
    write: updated => { replies = updated; },
  };
  const resolveUser = (req, _secret, required = true) => {
    if (req.headers.actor) return { sub: req.headers.actor };
    if (required) throw new HttpError(401, 'Unauthorized');
  };
  const config = { baseUrl: 'https://fixture.test' };
  const service = new GiftService({ giftsRepo, repliesRepo, config, repliesLimit: noLimit });
  const router = new Router();
  registerRoutes(router, { config, service, resolveUser, globalReplies: noLimit });
  const observed = new Map();
  const analytics = new JourneyService({ repository: { insert: row => observed.set(row.key, row) }, secret: token(), enabled: true });
  service.analytics = analytics;
  const journey = registerJourneyRoutes({ analytics, designs: { router: new Router() }, gifts: { router, service }, resolveUser });
  t.after(async () => { journey.close(); await analytics.close(); });
  const session = randomUUID();
  async function call(route, expected, { body, actor } = {}) {
    const headers = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', 'origin': config.baseUrl,
      'x-momevia-journey-session': session, ...(actor ? { actor } : {}) };
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    Object.assign(req, { method: body ? 'POST' : 'GET', url: route, headers, socket: { remoteAddress: '127.0.0.1' } });
    let status, result;
    await router.handle(req, { setHeader() {}, writeHead(code) { status = code; }, end(bytes) { result = JSON.parse(bytes); } });
    assert.equal(status, expected, 'Gift route returned an unexpected status');
    return result;
  }
  return { call, analytics, observed };
}

const view = gift => '/gifts/' + gift.slug;
const studio = gift => '/gifts/mine/' + gift.slug;
const reply = () => ({ intentId: randomUUID(), name: 'QA-A', message: 'QA-T' });

test('existing public replies and newer sender-only replies preserve each card’s permissions and exact inbox counts', async t => {
  const old = makeGift();
  const restricted = makeGift(createGiftAccess());
  const { call } = fixture(t, [old, restricted]);
  const oldResponse = await call(view(old) + '/replies', 201, { body: reply() });
  const oldList = await call(view(old) + '/replies', 200);
  assert(oldList.replies.length === 1 && oldList.replies[0].id === oldResponse.reply.id);
  assert(!Object.hasOwn(oldList.replies[0], 'unread'));

  const submitted = reply();
  const first = await call(view(restricted) + '/replies', 201, { body: submitted });
  const replayed = await call(view(restricted) + '/replies', 201, { body: submitted });
  assert(first.reply.id === replayed.reply.id);
  const { gift } = await call(view(restricted), 200);
  assert.deepEqual(gift.replyPermissions, { canSend: true, canRead: false, replyAudience: 'sender', repliesDisabled: false });
  assert(!Object.hasOwn(gift, 'replyCount'));
  await call(view(restricted) + '/replies', 403);
  const inbox = studio(restricted) + '/replies';
  await call(inbox, 401);
  await call(inbox, 404, { actor: 'fixture-other' });
  const { replies } = await call(inbox, 200, { actor: sender });
  assert(replies.length === 1 && replies[0].id === first.reply.id && replies[0].unread);
  assert(replies[0].message === submitted.message);
  const body = { ids: [oldResponse.reply.id, first.reply.id] };
  await call(inbox + '/read', 404, { actor: 'fixture-other', body });
  assert.equal((await call(inbox + '/read', 200, { actor: sender, body })).unreadCount, 0);
  assert.equal((await call(studio(old) + '/replies', 200, { actor: sender })).replies[0].unread, true);
  assert.equal((await call(inbox, 200, { actor: sender })).replies[0].unread, false);
  restricted.revokedAt = new Date().toISOString();
  await call(view(restricted), 410);
  await call(view(restricted) + '/replies', 410, { body: reply() });
  assert.equal((await call(inbox, 200, { actor: sender })).replies.length, 1);
});

