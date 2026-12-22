import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';

const secret = () => randomBytes(32).toString('base64url');

function checkDto(data, key, author = false) {
  const json = JSON.stringify(data);
  assert.ok(!json.includes(key), 'An author secret appeared in a response');
  assert.ok(!/editKey|edit_key|originalMessageHash|original_message_hash|editRevision/i.test(json), 'Proof storage fields appeared in a response');
  if (!author) assert.ok(!/editableUntil|"canEdit"|"author"|"revision"/.test(json), 'Private author metadata appeared in a shared reply');
}

// The same black-box race runs through both JSON adapters and real MySQL/HTTP.
export async function checkAuthorRace({ call, slug, query, ownerCookie, otherCookie }) {
  const endpoint = '/gifts/' + slug + '/replies', inbox = '/gifts/mine/' + slug + '/replies';
  const payload = { name: 'QA', message: 'QA ' + randomUUID(), intentId: randomUUID(), editKey: secret() };
  const proof = { intentId: payload.intentId, editKey: payload.editKey };
  const post = body => call(endpoint + query, body);
  const author = body => call(endpoint + '/author' + query, body || proof);
  const initial = await Promise.all([post(payload), post(payload)]);
  for (const r of initial) {
    assert.equal(r.status, 201);
    assert.equal(r.data.author.revision, 0);
    assert.equal(r.data.author.canEdit, true);
    checkDto(r.data, proof.editKey, true);
  }
  // Neither create ACK is needed to recover the reply from the original intent and code.
  const first = await author();
  assert.equal(first.status, 200);
  assert.match(first.cacheControl, /no-store/);
  const id = first.data.reply.id;
  assert.ok(initial.every(r => r.data.reply.id === id));
  assert.ok(first.data.reply.message === payload.message);
  assert.equal(Date.parse(first.data.author.editableUntil) - Date.parse(first.data.reply.createdAt), 86400000);
  assert.equal((await call(endpoint + query)).status, 403);
  assert.equal((await call(inbox, undefined, otherCookie)).status, 404);
  assert.equal((await call(inbox + '/read', { ids: [id] }, ownerCookie)).status, 200);

  const edit = body => call(endpoint + '/' + id + '/edit' + query, body);
  const options = Array.from({ length: 2 }, () => ({ editKey: payload.editKey, expectedRevision: 0, message: 'QA ' + randomUUID() }));
  const changed = await Promise.all(options.map(edit));
  assert.deepEqual(changed.map(r => r.status).sort(), [200, 409]);
  const winning = options[changed.findIndex(r => r.status === 200)];
  const retried = await edit(winning);
  assert.equal(retried.status, 200);
  assert.equal(retried.data.author.revision, 1);
  assert.ok(retried.data.reply.message === winning.message);
  assert.ok(retried.data.reply.createdAt === first.data.reply.createdAt);
  assert.ok(retried.data.author.editableUntil === first.data.author.editableUntil);
  assert.equal((await post({ ...payload, editKey: secret() })).status, 409);
  assert.equal((await post({ ...payload, message: winning.message })).status, 409);
  const replay = await post(payload);
  assert.equal(replay.status, 201);
  assert.ok(replay.data.reply.id === id && replay.data.reply.message === winning.message);
  assert.equal(replay.data.author.revision, 1);
  assert.ok((await author()).data.reply.message === winning.message);
  const sender = await call(inbox, undefined, ownerCookie);
  assert.equal(sender.data.replies.length, 1);
  assert.ok(sender.data.replies[0].message === winning.message);
  assert.equal(sender.data.replies[0].unread, false);
  checkDto(sender.data, proof.editKey);
  const other = { ...payload, message: 'QA separate', intentId: randomUUID(), editKey: secret() };
  const distinct = await post(other);
  assert.equal(distinct.status, 201);
  assert.ok(distinct.data.reply.id !== id);
  assert.equal((await author({ ...proof, editKey: other.editKey })).status, 404);
  assert.equal((await author({ ...proof, intentId: other.intentId })).status, 404);
  assert.equal((await edit({ ...winning, editKey: other.editKey, expectedRevision: 1 })).status, 404);
  return { id, proof, winning };
}

export async function runReplyAuthorEdit({ base, ownerCookie, otherCookie }) {
  assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  async function call(path, body, cookie) {
    const headers = { origin: base, ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) };
    const res = await fetch(base + '/api/gifts' + path, { headers, method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, cacheControl: res.headers.get('cache-control'), data: await res.json() };
  }
  const gift = await call('/gifts', { templateId: 'sunny-wishes', recipientName: 'QA', senderName: 'QA', message: 'QA',
    access: { open: 'invite', send: 'invite', read: 'sender' }, idempotencyKey: randomUUID(),
    personalization: { version: 1, mode: 'list', names: [{ row: 2, name: 'QA' }, { row: 3, name: 'QA' }] } }, ownerCookie);
  assert.equal(gift.status, 201);
  const slug = gift.data.gift.slug;
  const ownerPath = '/gifts/mine/' + slug;
  const roster = await call(ownerPath + '/recipients', undefined, ownerCookie);
  assert.equal(roster.status, 200);
  const [first, second] = roster.data.recipients.map(row => new URL(row.url));
  const { proof, id, winning } = await checkAuthorRace({ call, slug, query: first.search, ownerCookie, otherCookie });
  const root = '/gifts/' + slug + '/replies';
  const withoutGuest = new URL(first), withoutInvite = new URL(first);
  withoutGuest.searchParams.delete('r');
  withoutInvite.searchParams.delete('invite');
  for (const query of [second.search, withoutGuest.search, withoutInvite.search]) {
    const read = await call(root + '/author' + query, proof);
    assert.ok([403, 404].includes(read.status), 'An unrelated guest read the reply');
    assert.ok(!JSON.stringify(read.data).includes(winning.message));
    const denied = await call(root + '/' + id + '/edit' + query, { ...winning, expectedRevision: 1 });
    assert.ok([403, 404].includes(denied.status), 'An unrelated guest edited the reply');
  }
  const unkeyed = { intentId: randomUUID(), name: 'QA', message: 'QA ordinary' };
  const ordinary = await call(root + second.search, unkeyed);
  assert.equal(ordinary.status, 201);
  checkDto(ordinary.data, proof.editKey);
  assert.equal((await call(root + '/author' + second.search, { intentId: unkeyed.intentId, editKey: proof.editKey })).status, 404);
  const legacyReplay = await call(root + second.search, { ...unkeyed, editKey: proof.editKey });
  assert.equal(legacyReplay.status, 201);
  assert.ok(legacyReplay.data.reply.id === ordinary.data.reply.id);
  checkDto(legacyReplay.data, proof.editKey);
  assert.equal((await call(root + '/author' + second.search, { intentId: unkeyed.intentId, editKey: proof.editKey })).status, 404);
  assert.equal((await call(ownerPath + '/revoke', {}, ownerCookie)).status, 200);
  assert.equal((await call(root + '/author' + first.search, proof)).status, 410);
  assert.equal((await call(root + '/' + id + '/edit' + first.search, { ...winning, expectedRevision: 1 })).status, 410);
  const sender = await call(ownerPath + '/replies', undefined, ownerCookie);
  assert.equal(sender.data.replies.length, 3);
  assert.ok(sender.data.replies.find(row => row.id === id)?.message === winning.message);
  checkDto(sender.data, proof.editKey);
}
