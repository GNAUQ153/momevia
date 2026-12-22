import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { HttpError, Router } from '../../../src/shared/http.mjs';
import { JourneyService } from '../../../src/modules/analytics/service.mjs';
import { recordDraft, recordGiftResponse } from '../../../src/modules/analytics/hooks.mjs';
import { registerRoutes } from '../../../src/modules/gifts/routes.mjs';
import { setContentEditLimit } from '../../../src/modules/gifts/publication/published-edits.mjs';
import { createGiftEditSettings } from '../../../src/modules/gifts/publication/edit-settings.mjs';

const now = Date.UTC(2026, 11, 1, 12);
const at = secondsAgo => new Date(now - secondsAgo * 1000).toISOString();
const slug = 'synthetic-gift-for-route-tests';
const regiftPath = `/gifts/mine/${slug}/regift`;
const rsvpPath = `/gifts/${slug}/rsvp`;
const replyPath = `/gifts/${slug}/replies`;

function fixture(t, enabled = true) {
  const session = randomUUID();
  const design = { id: randomUUID(), createdAt: at(30), document: { cardStudio: { mode: 'greeting' } } };
  const recipients = ['query-token', 'body-token'].map(token => ({ id: randomUUID(), token }));
  const gift = { id: randomUUID(), recipientMode: 'list', recipients, documentSnapshot: { invitation: {} } };
  const reply = { id: randomUUID(), giftId: gift.id, message: 'QA', createdAt: at(10) };
  const rsvp = { status: 'yes', updatedAt: at(20) };
  const lookups = [], rows = [];
  const service = {
    async regift() { return { design, replayed: false }; },
    async reply() { return reply; },
    async respondRsvp() { return rsvp; },
    async validateSlug(value) { lookups.push(value); return gift; },
  };
  const router = new Router();
  registerRoutes(router, { config: {}, service, recordDraft, recordGiftResponse,
    globalReplies: { consume: () => true }, resolveUser: async () => ({ sub: 'owner' }) });
  // The HTTP app attaches Journey only after registering the gift routes.
  const analytics = new JourneyService({ enabled, now: () => now, secret: 'in-memory-fixture',
    repository: { async insert(row) { rows.push(row); } } });
  t.after(() => analytics.close());
  service.analytics = analytics;
  async function post(url, body = {}, headers = {}) {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    Object.assign(req, { method: 'POST', url, socket: { remoteAddress: '127.0.0.1' }, headers: {
      'content-type': 'application/json', 'sec-fetch-site': 'same-origin', origin: 'http://localhost',
      'x-momevia-journey-session': session, ...headers,
    } });
    const result = {};
    await router.handle(req, { setHeader() {}, writeHead(status) { result.status = status; },
      end(bytes) { result.body = JSON.parse(bytes); } });
    return result;
  }
  return { post, service, analytics, rows, session, gift, design, rsvp, reply, lookups };
}

test('regift uses the committed draft identity and timestamp for both creation and replay', async t => {
  const { post, service, analytics, rows, session, design } = fixture(t);
  assert.deepEqual(await post(regiftPath), { status: 201, body: { design, replayed: false } });
  service.regift = async () => ({ design, replayed: true });
  assert.deepEqual(await post(regiftPath), { status: 200, body: { design, replayed: true } });
  await analytics.close();
  const subject = analytics.alias('draft', design.id);
  const expected = { type: 'draft_created', card: 'greeting', subject, related: null, at: design.createdAt,
    session: analytics.alias('session', session), key: analytics.alias('draft_created', subject) };
  assert.deepEqual(rows, [expected, expected]);
});

test('RSVP prefers the URL receipt, falls back to the body, and replies use the saved reply id', async t => {
  const { post, analytics, rows, session, gift, rsvp, reply, lookups } = fixture(t);
  const body = { token: gift.recipients[1].token };
  assert.deepEqual(await post(rsvpPath + '?r=query-token', body), { status: 200, body: { rsvp } });
  assert.deepEqual(await post(rsvpPath, body), { status: 200, body: { rsvp } });
  assert.deepEqual(await post(replyPath, { message: reply.message }), { status: 201, body: { reply } });
  await analytics.close();
  assert.deepEqual(lookups, [slug, slug, slug]);
  const subject = analytics.alias('gift', gift.id);
  const event = (type, operation, time) => ({ type, card: 'invitation', subject, related: null, at: time,
    session: analytics.alias('session', session), key: analytics.alias(type, subject + operation) });
  assert.deepEqual(rows, [
    ...gift.recipients.map(recipient => event('rsvp_sent', recipient.id + ':' + rsvp.updatedAt, rsvp.updatedAt)),
    event('reply_sent', reply.id, reply.createdAt),
  ]);
});

test('a pending Journey write does not delay the reply response', async t => {
  const { post, analytics, reply } = fixture(t);
  const pending = Promise.withResolvers();
  let writes = 0;
  analytics.repository.insert = () => { writes++; return pending.promise; };
  try {
    assert.deepEqual(await post(replyPath), { status: 201, body: { reply } });
    assert.equal(writes, 1);
  } finally {
    pending.resolve();
  }
});

test('response analytics require a same-origin session before looking up a gift', async t => {
  const { post, analytics, rows, lookups } = fixture(t);
  assert.equal((await post(replyPath, {}, { 'sec-fetch-site': 'cross-site' })).status, 201);
  assert.equal((await post(rsvpPath + '?r=query-token', {}, { 'x-momevia-journey-session': 'invalid' })).status, 200);
  await analytics.close();
  assert.deepEqual(lookups, []);
  assert.deepEqual(rows, []);
});

for (const mode of ['disabled', 'missing']) {
  test(`gift mutations still succeed with ${mode} analytics and skip analytics lookups`, async t => {
    const { service, post, analytics, rows, lookups } = fixture(t, mode !== 'disabled');
    if (mode === 'missing') delete service.analytics;
    assert.equal((await post(regiftPath)).status, 201);
    assert.equal((await post(rsvpPath + '?r=query-token')).status, 200);
    assert.equal((await post(replyPath)).status, 201);
    await analytics.close();
    assert.deepEqual(lookups, []);
    assert.deepEqual(rows, []);
  });
}

test('gift edit settings and per-gift limits reject managed fields before any mutation', async () => {
  const input = { available_edit: 2, ownerId: 'ignored' };
  const expected = { status: 422, code: 'UNKNOWN_FIELD', details: [
    { path: 'ownerId', code: 'UNKNOWN_FIELD', message: 'Trường do server quản lý hoặc không được hỗ trợ.' },
  ] };
  const gift = { sourceKind: 'blank', documentSnapshot: { cardStudio: {} } };
  assert.throws(() => setContentEditLimit(gift, input, 1), expected);
  assert.equal(Object.hasOwn(gift, 'available_edit'), false);
  const settings = createGiftEditSettings({ execute: assert.fail });
  await assert.rejects(settings.save({}, { ...input, expectedRevision: 0 }), expected);
  assert.throws(() => setContentEditLimit(gift, [], 1), error =>
    error instanceof HttpError && error.status === 400 && error.code === 'INVALID_REQUEST');
});
