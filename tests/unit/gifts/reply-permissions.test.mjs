import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import test from 'node:test';
import { JourneyService } from '../../../src/modules/analytics/service.mjs';
import { recordGiftResponse } from '../../../src/modules/analytics/hooks.mjs';
import { registerJourneyRoutes } from '../../../src/modules/analytics/routes.mjs';
import { createGiftAccess } from '../../../src/modules/gifts/access.mjs';
import { GiftService } from '../../../src/modules/gifts/gifts.service.mjs';
import { issueGiftGrant } from '../../../src/modules/gifts/password.mjs';
import { createDocument } from '../../../web/js/shared/canvas/index.js';
import { registerRoutes } from '../../../src/modules/gifts/routes.mjs';
import { HttpError, Router } from '../../../src/shared/http.mjs';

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
  registerRoutes(router, { config, service, resolveUser, recordGiftResponse, globalReplies: noLimit });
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

test('A warm reader skips rendering until RSVP, credentials, source data or the viewing deadline changes', async t => {
  const start = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const person = { id: randomUUID(), token: token(), name: 'QA' };
  const gift = makeGift({ recipients:[person], recipientMode:'list', passwordHash:'fixture',
    eventCorrections:[{version:1,event:{eventAt:new Date(start+1000).toISOString()}}] });
  const secret = token();
  const service = new GiftService({ config:{jwtSecret:secret}, giftsRepo:{all:()=>[gift]}, repliesRepo:{all:()=>[]} });
  const grant = issueGiftGrant(gift,secret);
  const render = t.mock.method(service,'renderPublicGift');
  const read = (tag, cookie=grant, receipt=person.token) => service.revalidateReader(gift.slug,null,receipt,cookie,tag,'vi');
  const first = await read();
  assert.equal(first.gift.rsvp.canRespond,true);
  assert.deepEqual(await read(first.etag),{etag:first.etag});
  assert.equal(render.mock.callCount(),1);
  await assert.rejects(read(first.etag,'invalid'),{status:403});
  await assert.rejects(read(first.etag,grant,'invalid'),{status:403});
  t.mock.timers.tick(1001);
  const closed = await read(first.etag);
  assert.equal(closed.gift.rsvp.canRespond,false);
  assert.notEqual(closed.etag,first.etag);
  person.rsvp = {status:'attending',partySize:2};
  const changed = await read(closed.etag);
  assert.equal(changed.gift.rsvp.partySize,2);
  gift.expiresAt = new Date(start+2000).toISOString();
  const renewed = await read(changed.etag);
  t.mock.timers.tick(1000);
  await assert.rejects(read(renewed.etag),{status:410});
});

test('Opening a multi-recipient gift counts only visible replies and keeps its source snapshot untouched', async () => {
  const recipients = ['An', 'Minh'].map(name => ({ id: randomUUID(), token: token(), name }));
  const gift = makeGift({ recipients, recipientMode: 'list', documentSnapshot: createDocument(),
    ...createGiftAccess({ open: 'link', send: 'link', read: 'link' }) });
  const scopes = [];
  const service = new GiftService({
    giftsRepo: { getBySlug: async (_slug, options) => { assert.equal(options.includeInboxCounts, false); return gift; } },
    repliesRepo: { countForRecipient: async (id, recipientId) => {
      assert.equal(id, gift.id);
      scopes.push(recipientId);
      return recipientId === recipients[0].id ? 2 : 0;
    } }, config: {},
  });
  for (const [i, person] of recipients.entries()) {
    const view = await service.publicGift(gift.slug, null, person.token);
    assert.equal(view.replyCount, i === 0 ? 2 : 0);
    assert.equal(view.replied, i === 0 ? true : undefined);
    assert.equal(view.documentSnapshot.bindings.recipientName.value, person.name);
  }
  assert.equal(gift.documentSnapshot.bindings.recipientName.value, '');
  gift.access.read = 'sender';
  const hidden = await service.publicGift(gift.slug, null, recipients[0].token);
  assert.equal(Object.hasOwn(hidden, 'replyCount'), false);
  // Không được đọc lời đáp vẫn phải biết chính mình đã gửi chưa: đếm thêm đúng phạm vi người nhận đó.
  assert.equal(hidden.replied, true);
  await service.publicStatus(gift.slug, null, recipients[0].token);
  await assert.rejects(service.publicGift(gift.slug, null, 'invalid'), { status: 403 });
  gift.revokedAt = new Date().toISOString();
  await assert.rejects(service.publicStatus(gift.slug, null, recipients[0].token), { status: 410 });
  assert.deepEqual(scopes, [...recipients.map(person => person.id), recipients[0].id]);
});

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

test('Each named or single recipient can send one reply; a shared link only relies on the browser', async t => {
  const people = ['An', 'Minh'].map(name => ({ id: randomUUID(), token: token(), name }));
  const shared = makeGift(createGiftAccess());
  const listed = makeGift({ ...createGiftAccess(), recipients: people, recipientMode: 'list' });
  const single = makeGift({ ...createGiftAccess(), deliveryMode: 'single' });
  const { call } = fixture(t, [shared, listed, single]);
  await call(view(shared) + '/replies', 201, { body: reply() });
  await call(view(shared) + '/replies', 201, { body: reply() });
  assert.equal((await call(view(shared), 200)).gift.replied, undefined);

  const as = person => '?r=' + encodeURIComponent(person.token);
  const first = reply();
  assert.equal((await call(view(listed) + as(people[0]), 200)).gift.replied, undefined);
  await call(view(listed) + '/replies' + as(people[0]), 201, { body: first });
  // Gửi lại đúng lần trước (mất phản hồi mạng) vẫn nhận kết quả cũ; lời đáp mới thì bị từ chối.
  await call(view(listed) + '/replies' + as(people[0]), 201, { body: first });
  const again = await call(view(listed) + '/replies' + as(people[0]), 409, { body: reply() });
  assert.equal(again.messageKey, 'errors.gift.replyAlreadySent');
  assert.equal((await call(view(listed) + as(people[0]), 200)).gift.replied, true);
  assert.equal((await call(view(listed) + as(people[1]), 200)).gift.replied, undefined);
  await call(view(listed) + '/replies' + as(people[1]), 201, { body: reply() });

  await call(view(single) + '/replies', 201, { body: { ...reply(), name: 'Lan Anh' } });
  await call(view(single) + '/replies', 409, { body: { ...reply(), name: 'Bảo Ngọc' } });
  assert.equal((await call(view(single), 200)).gift.replied, true);
});

test('Người nhận chỉ thấy cờ chia sẻ story với thiệp mở bằng link thường', async t => {
  const open = makeGift(createGiftAccess());
  const invited = makeGift({ ...createGiftAccess({ open: 'invite', send: 'link', read: 'sender' }), inviteTokenHash: 'fixture' });
  const listed = makeGift({ recipients: [], recipientMode: 'self' });
  const { call } = fixture(t, [open, invited, listed]);
  assert.equal((await call(view(open), 200)).gift.shareable, true);
  const self = await call(view(listed), 200);
  assert.equal(self.gift.shareable, undefined, 'Thiệp người nhận tự điền tên chưa có bản xem để chia sẻ');
  const service = new GiftService({ giftsRepo: { all: () => [] }, repliesRepo: { all: () => [] }, config: {} });
  assert.equal(service.openToLink(open), true);
  assert.equal(service.openToLink(invited), false);
  assert.equal(service.openToLink({ ...open, passwordHash: 'x' }), false);
  assert.equal(service.openToLink({ ...open, deliveryMode: 'roster' }), false);
  assert.equal(service.openToLink({ ...open, recipientMode: 'list' }), false);
});
