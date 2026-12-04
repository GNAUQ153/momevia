import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export async function runGiftModerationQa({ admin, guest, sender, lockedGuest, apiJson }) {
  const password = 'QA-card-password';
  const { design } = await apiJson(await sender.post('/api/designs/designs', { data: {
    source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardTemplate: 'cherry-post',
    title: 'Kiểm thử kiểm duyệt', mutationId: randomUUID(),
  } }), 201);
  const root = `/api/designs/designs/${design.id}`;
  const photo = await sharp({ create: { width: 24, height: 24, channels: 3, background: '#7f2525' } }).png().toBuffer();
  const { asset } = await apiJson(await sender.post(root + '/assets', { data: photo,
    headers: { 'content-type': 'image/png', 'x-mutation-id': randomUUID() } }), 201);
  design.document.assets.push({ assetId: asset.id, kind: 'image' });
  design.document.cardStudio.card.elements.find(element => element.type === 'image').props.assetId = asset.id;
  for (const [key, value] of Object.entries({ recipientName: 'QA Recipient', senderName: 'QA Sender', message: 'Nội dung thiệp kiểm thử riêng tư.' })) {
    design.document.bindings[key].value = value;
  }
  await apiJson(await sender.post(root + '/save', { data: {
    expectedRevision: design.revision, mutationId: randomUUID(), title: design.title, document: design.document,
  } }), 200);
  const { design: saved } = await apiJson(await sender.get(root), 200);
  const { canPublish, documentHash } = await apiJson(await sender.post(root + '/preflight', { data: {
    expectedRevision: saved.revision,
  } }), 200);
  assert.equal(canPublish, true);
  const { gift } = await apiJson(await sender.post('/api/gifts/gifts/from-design', { data: {
    designId: design.id, expectedRevision: saved.revision, expectedDocumentHash: documentHash,
    idempotencyKey: randomUUID(), password, access: { open: 'invite', send: 'invite', read: 'invite' },
  } }), 201);
  const invite = new URL(gift.inviteUrl).search;
  const giftPath = `/api/gifts/gifts/${gift.slug}`;
  const { ticket } = await apiJson(await guest.post('/api/support/requests', { data: {
    name: 'QA Recipient', email: 'qa-recipient@example.test', topic: 'Báo cáo thiệp',
    message: 'Yêu cầu kiểm tra link theo kịch bản kiểm duyệt.', reportKind: 'gift', reportId: gift.slug,
    invite: new URLSearchParams(invite).get('invite'),
  } }), 201);
  const { items } = await apiJson(await admin.get('/api/support/admin/work-items?category=reports&q=' + ticket.code), 200);
  assert.equal(items.length, 1);
  const moderationPath = `/api/support/admin/work-items/${items[0].id}/moderation`;
  await apiJson(await guest.get(moderationPath), 401);
  await apiJson(await sender.post(moderationPath, { data: { action: 'block', expectedRevision: 0, reason: 'policy_violation' } }), 403);
  const { moderation: initial } = await apiJson(await admin.get(moderationPath), 200);
  assert.equal(initial.giftId, gift.id);
  assert.equal(initial.status, 'active');
  assert.equal(initial.giftStatus, 'active');
  assert(!JSON.stringify(initial).includes(design.document.bindings.message.value));
  await apiJson(await admin.post(moderationPath, { data: { action: 'block', expectedRevision: 0 } }), 422);
  const before = await apiJson(await lockedGuest.get(giftPath + invite), 403);
  assert.equal(before.code, 'GIFT_PASSWORD_REQUIRED');
  await apiJson(await guest.post(giftPath + '/unlock' + invite, { data: { password } }), 200);
  assert.equal((await guest.get(giftPath + '/assets/' + asset.id + invite)).status(), 200);

  const block = () => admin.post(moderationPath, { data: { action: 'block', expectedRevision: 0, reason: 'policy_violation' } });
  const responses = await Promise.all([block(), block()]);
  assert.deepEqual(responses.map(response => response.status()).sort(), [200, 409]);
  const { moderation: blockedState } = await apiJson(await admin.get(moderationPath), 200);
  assert.equal(blockedState.status, 'blocked');
  assert.equal(blockedState.giftStatus, 'active');
  for (const route of ['', '/status', '/assets/' + asset.id, '/photo', '/replies']) {
    const blocked = await apiJson(await guest.get(giftPath + route + invite), 410);
    assert.equal(blocked.code, 'GIFT_MODERATED', route);
    assert(!blocked.gift && !blocked.replies);
  }
  for (const [route, data] of [['/unlock', { password }], ['/replies', { message: 'QA denied' }], ['/rsvp', { status: 'attending' }]]) {
    const blocked = await apiJson(await guest.post(giftPath + route + invite, { data }), 410);
    assert.equal(blocked.code, 'GIFT_MODERATED', route);
  }
  await apiJson(await guest.get(giftPath + '/assets/' + asset.id), 403);
  const restore = revision => admin.post(moderationPath, { data: { action: 'restore', expectedRevision: revision, reason: 'resolved' } });
  await apiJson(await restore(1), 200);
  await apiJson(await guest.get(giftPath + invite), 200);
  await apiJson(await guest.get(giftPath), 403);
  assert.equal((await apiJson(await lockedGuest.get(giftPath + invite), 403)).code, 'GIFT_PASSWORD_REQUIRED');
  assert.equal((await guest.get(giftPath + '/assets/' + asset.id + invite)).status(), 200);

  await apiJson(await admin.post(moderationPath, { data: { action: 'block', expectedRevision: 2, reason: 'security_review' } }), 200);
  await apiJson(await sender.post(`/api/gifts/gifts/mine/${gift.slug}/revoke`, { data: {} }), 200);
  await apiJson(await restore(3), 200);
  assert.equal((await apiJson(await guest.get(giftPath + invite), 410)).code, 'GIFT_REVOKED');
  const { moderation } = await apiJson(await admin.get(moderationPath), 200);
  assert.equal(moderation.status, 'active');
  assert.equal(moderation.giftStatus, 'revoked');
  assert.deepEqual(moderation.history.map(item => item.action), [
    'gift.moderation_restored', 'gift.moderation_blocked', 'gift.moderation_restored', 'gift.moderation_blocked',
  ]);
  assert(!JSON.stringify(moderation).includes(password));
  assert(!JSON.stringify(moderation).includes(gift.slug));
  console.log('PASS reported card moderation, concurrent update, recipient/asset API, invite/password and sender revocation');
}
