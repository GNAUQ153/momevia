import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { JourneyService } from '../../src/modules/analytics/service.mjs';
import { registerJourneyRoutes } from '../../src/modules/analytics/routes.mjs';
import { createGiftAccess } from '../../src/modules/gifts/access.mjs';
import { GiftService } from '../../src/modules/gifts/gifts.service.mjs';
import { registerRoutes } from '../../src/modules/gifts/routes.mjs';
import { HttpError, Router } from '../../src/shared/http.mjs';
import { message, selectLocale, setText } from '../../web/js/core/i18n.js';
import { mountReplyComposer } from '../../web/js/features/gifts/reply-composer.js';
import { createDocument } from '../../web/js/shared/canvas/presets.js';
import { editInvitation } from '../../web/js/shared/canvas/invitation.js';

const token = () => randomBytes(32).toString('base64url');
const noLimit = { consume: () => true };
const day = 86_400_000;
const access = { open: 'invite', send: 'invite', read: 'invite' };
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

test('list and self event recipients open and reply with scoped receipts while Sender sees the exact results', async t => {
  const templateId = 'loi-moi-ben-hien';
  const documentSnapshot = createDocument({ template: { id: templateId } });
  editInvitation(documentSnapshot, 'enabled', true);
  editInvitation(documentSnapshot, 'zone', 'UTC');
  editInvitation(documentSnapshot, 'date', new Date(Date.now() + 2 * day).toISOString().slice(0, 16));
  editInvitation(documentSnapshot, 'venue', 'QA-V');
  const receipts = ['A', 'B'].map(suffix => ({ id: randomUUID(), token: token(), name: 'QA-' + suffix, source: 'list' }));
  const list = makeGift({ templateId, documentSnapshot, recipientMode: 'list', recipients: receipts, ...createGiftAccess(access) });
  const self = makeGift({ templateId, documentSnapshot, recipientMode: 'self', recipients: [], ...createGiftAccess() });
  const { call, analytics, observed } = fixture(t, [list, self]);
  const publicQuery = receipt => '?' + new URLSearchParams({ invite: list.inviteToken, r: receipt.token });
  await call(view(list) + publicQuery({ token: token() }), 403);
  await call(view(list) + '?invite=' + list.inviteToken, 403);
  await call(view(list) + '?r=' + receipts[0].token, 403);
  const opening = async (gift, query, actor) => call(view(gift) + '/interactive-open' + query, 200, { actor, body: {} });
  await opening(list, publicQuery(receipts[0]), sender);
  await opening(self, '');
  await analytics.close();
  assert.equal(observed.size, 0, 'Owner and unconfirmed self views must stay out of recipient opens');

  const sharedIntent = reply();
  const sent = [];
  for (const receipt of receipts) {
    const query = publicQuery(receipt);
    const { gift } = await call(view(list) + query, 200);
    assert(gift.receiptId === receipt.id && gift.replyPermissions.canRead && gift.rsvp.canRespond);
    assert(!Object.hasOwn(gift, 'recipients') && !Object.hasOwn(gift, 'recipientCount'));
    await opening(list, query);
    sent.push((await call(view(list) + '/replies' + query, 201, { body: sharedIntent })).reply.id);
    const { replies } = await call(view(list) + '/replies' + query, 200);
    assert(replies.length === 1 && replies[0].id === sent.at(-1) && !Object.hasOwn(replies[0], 'recipientId'));
  }
  assert(sent[0] !== sent[1], 'A reused intent is scoped to the recipient receipt');
  const ownerReplies = (await call(studio(list) + '/replies', 200, { actor: sender })).replies;
  assert(ownerReplies.length === 2 && ownerReplies.every((item, index) => item.recipientId === receipts[index].id));
  const { recipients } = await call(studio(list) + '/recipients', 200, { actor: sender });
  assert(recipients.length === 2 && recipients.every(item => item.status === 'replied' && item.rsvp.status === null));
  assert.equal((await call(studio(list) + '/replies/read', 200, { actor: sender, body: { ids: [sent[0]] } })).unreadCount, 1);

  const held = token();
  assert.equal((await call(view(self), 200)).gift.nameRequired, true);
  await call(view(self) + '/replies', 403, { body: reply() });
  const { recipient } = await call(view(self) + '/recipient', 200, { body: { token: held, name: 'QA-C' } });
  const selfQuery = '?r=' + held;
  const { gift } = await call(view(self) + selfQuery, 200);
  assert(gift.receiptId === recipient.id && gift.rsvp.canRespond && !gift.replyPermissions.canRead);
  await opening(self, selfQuery);
  await call(view(self) + '/replies' + selfQuery, 201, { body: reply() });
  await call(view(self) + '/replies' + selfQuery, 403);
  assert.equal((await call(studio(self) + '/replies', 200, { actor: sender })).replies.length, 1);
  await analytics.close();
  const events = [...observed.values()];
  assert.equal(events.filter(event => event.type === 'interactive_open').length, 2);
  assert.equal(events.filter(event => event.type === 'reply_sent').length, 3);
  assert(events.every(event => event.card === 'invitation'));
});

test('mobile reply composer announces the same localized audience as the card', async () => {
  const dom = new JSDOM('<main><p></p><form><label><input name="name"></label>' +
    '<label><textarea name="message"></textarea></label><button type="submit"></button></form></main>');
  const { window } = dom;
  const globals = {
    window, document: window.document, Node: window.Node, NodeFilter: window.NodeFilter,
    AbortController: window.AbortController, MutationObserver: window.MutationObserver,
    ResizeObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    fetch: async () => ({ ok: true, json: async () =>
      JSON.parse(await readFile(new URL('../../web/assets/locales/en.json', import.meta.url), 'utf8')) }),
  };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const lifetime = new AbortController();
  try {
    const host = window.document.querySelector('main');
    const notice = host.querySelector('p');
    setText(notice, message('gift.reply.senderAudience'));
    mountReplyComposer(host.querySelector('form'), host, { signal: lifetime.signal, privacy: notice });
    host.querySelector('.reply-step-launch').click();
    const dialog = window.document.querySelector('dialog[open]');
    assert(dialog);
    const description = window.document.getElementById(dialog.getAttribute('aria-describedby'));
    assert(dialog.contains(description) && description.textContent === notice.textContent);
    const oldText = description.textContent;
    await selectLocale('en', { persist: false });
    assert(description.textContent === notice.textContent && description.textContent !== oldText);
  } finally {
    lifetime.abort();
    await selectLocale('vi', { persist: false });
    Object.assign(globalThis, previous);
    window.close();
  }
});
