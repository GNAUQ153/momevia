import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const historicalSticker = 'cutout-15-sky-blue-blossom';
const cardMessage = 'Nội dung giả lập kiểm tra bảo toàn dữ liệu Card Studio.';

async function cardDraft(sender, apiJson, { template, mode }) {
  const { design } = await apiJson(await sender.post('/api/designs/designs', { data: {
    source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardTemplate: template, cardMode: mode,
    title: `Baseline QA – ${mode}`, mutationId: randomUUID(),
  } }), 201);
  for (const [key, value] of Object.entries({ recipientName: 'QA Recipient', senderName: 'QA Sender', message: cardMessage }))
    design.document.bindings[key].value = value;
  return design;
}

async function saveDraft(sender, apiJson, draft) {
  const root = `/api/designs/designs/${draft.id}`;
  await apiJson(await sender.post(`${root}/save`, { data: {
    expectedRevision: draft.revision, mutationId: randomUUID(), title: draft.title, document: draft.document,
  } }), 200);
  return (await apiJson(await sender.get(root), 200)).design;
}

async function publish(sender, apiJson, draft) {
  const { canPublish, documentHash, blockers } = await apiJson(await sender.post(`/api/designs/designs/${draft.id}/preflight`, { data: {
    expectedRevision: draft.revision,
  } }), 200);
  assert.equal(canPublish, true, JSON.stringify(blockers));
  const { gift } = await apiJson(await sender.post('/api/gifts/gifts/from-design', { data: {
    designId: draft.id, expectedRevision: draft.revision, expectedDocumentHash: documentHash, idempotencyKey: randomUUID(),
    access: { open: 'link', send: 'link', read: 'sender' },
  } }), 201);
  return gift;
}

export async function captureAdminBaseline({ app, apiJson, guest, sender, senderId, seedOrder }) {
  const greeting = await cardDraft(sender, apiJson, { template: 'cherry-post', mode: 'greeting' });
  const greetingGift = await publish(sender, apiJson, await saveDraft(sender, apiJson, greeting));
  const greetingPath = `/api/gifts/gifts/${greetingGift.slug}`;
  const greetingRead = (await apiJson(await guest.get(greetingPath), 200)).gift;
  assert.equal(greetingRead.message, cardMessage);
  assert.equal(greetingRead.documentSnapshot.cardStudio.mode, 'greeting');

  const draft = await cardDraft(sender, apiJson, { template: 'cherry-post', mode: 'greeting' });
  draft.document.cardStudio.envelope.stickers[0].props.sticker = historicalSticker;
  const legacyDraft = await saveDraft(sender, apiJson, draft);
  assert.equal(legacyDraft.document.cardStudio.envelope.stickers[0].props.sticker, historicalSticker);
  const oldAsset = await guest.get(`/assets/card-studio/reference-stickers/${historicalSticker.slice('cutout-'.length)}.webp`);
  assert.equal(oldAsset.status(), 200);

  const invitation = await cardDraft(sender, apiJson, { template: 'ivory-romance', mode: 'invitation' });
  invitation.document.cardStudio.event.date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  invitation.document.cardStudio.event.time = '18:30';
  invitation.document.personalization = { version: 1, mode: 'list', names: [{ row: 2, name: 'QA Recipient' }] };
  const invitationGift = await publish(sender, apiJson, await saveDraft(sender, apiJson, invitation));
  const { recipients } = await apiJson(await sender.get(`/api/gifts/gifts/mine/${invitationGift.slug}/recipients`), 200);
  assert.equal(recipients.length, 1);
  const recipientUrl = new URL(recipients[0].url);
  const invitationPath = `/api/gifts/gifts/${invitationGift.slug}`;
  const available = (await apiJson(await guest.get(invitationPath + recipientUrl.search), 200)).gift;
  assert.equal(available.documentSnapshot.cardStudio.mode, 'invitation');
  assert.equal(available.rsvp.canRespond, true);
  const result = await apiJson(await guest.post(invitationPath + '/rsvp' + recipientUrl.search, { data: { status: 'attending' } }), 200);
  assert.equal(result.rsvp.status, 'attending');
  const afterRsvp = await apiJson(await guest.get(invitationPath + recipientUrl.search), 200);
  assert.equal(afterRsvp.gift.rsvp.status, 'attending');

  let historicalOrder = {
    id: randomUUID(), userId: senderId, templateId: 'qa-retired-template', templateTitle: 'Đơn mẫu lịch sử QA',
    currency: 'VND', status: 'demo_paid', paymentProvider: 'local_demo_only', grossAmount: 10_000,
    platformFee: 2_000, creatorAmount: 8_000, createdAt: '2026-11-01T00:00:00.000Z',
  };
  if (seedOrder) historicalOrder = await seedOrder(historicalOrder);
  else app.modules.checkout.service.repository.insert(historicalOrder);
  const { orders } = await apiJson(await sender.get('/api/checkout/orders'), 200);
  assert(orders.some(order => order.id === historicalOrder.id && order.status === 'demo_paid'));

  console.log('PASS pre-upgrade fixture for sent greeting, legacy sticker draft, invitation with recorded RSVP and historical order');
  return { greetingGift, legacyDraft, invitationGift, historicalOrder };
}
