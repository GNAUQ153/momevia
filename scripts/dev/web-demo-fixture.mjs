import { registrationConsent } from '../../web/js/shared/registration-consent.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Launcher sở hữu một profile JSON loopback mới; mọi dữ liệu thử đều ghi qua HTTP.
// Kho mẫu, Creator và mua mẫu đã gỡ: dữ liệu demo chỉ gồm bản nháp và thiệp Card Studio.
export async function seedWebDemo({ base, accounts }) {
  function client() {
    let cookie;
    return async (path, { body, expected = 200 } = {}) => {
      const method = body ? 'POST' : 'GET';
      const response = await fetch(`${base}/api${path}`, {
        method, redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(method === 'POST' ? { origin: base, 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(response.status, expected, `${method} ${path.split('?')[0]}`);
      const issued = response.headers.get('set-cookie');
      if (issued) cookie = issued.split(';')[0];
      return response.headers.get('content-type')?.includes('application/json') ? response.json() : null;
    };
  }

  const admin = client(), sender = client(), guest = client();
  const post = (actor, path, body, expected = 200) => actor(path, { body, expected });
  const designPath = id => `/designs/designs/${id}`;
  const health = await guest('/designs/health');
  assert.equal(health.profile.mode, 'json');
  assert.equal((await post(admin, '/auth/login', accounts.admin)).user.role, 'admin');
  await post(sender, '/auth/register', {
    ...accounts.sender, consent: registrationConsent(true, true), confirmPassword: accounts.sender.password,
  }, 201);

  // Bản nháp Card Studio theo đúng luồng "Tạo thiết kế mới" với một bộ thiết kế.
  async function cardDraft(title, cardTemplate, copy) {
    const { design } = await post(sender, '/designs/designs', {
      source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardTemplate, title, mutationId: randomUUID(),
    }, 201);
    assert.equal(design.document.cardStudio.templateId, cardTemplate);
    for (const [key, value] of Object.entries(copy)) design.document.bindings[key].value = value;
    await post(sender, designPath(design.id) + '/save', {
      expectedRevision: design.revision, mutationId: randomUUID(), title: design.title, document: design.document,
    });
    return (await sender(designPath(design.id))).design;
  }

  const privateMessage = 'An Nhiên ơi, chúc bạn một tuổi mới thật tự do, đủ can đảm để làm điều mình thích và luôn có người cùng thổi nến.';
  const greeting = await cardDraft('Sinh nhật của An Nhiên', 'cherry-post', {
    recipientName: 'An Nhiên', senderName: 'Minh Khôi', message: privateMessage,
  });
  const invitation = await cardDraft('Tiệc tân gia nhà Minh Khôi', 'editorial-noir', {
    recipientName: 'Bạn thân', senderName: 'Minh Khôi', message: 'Mời bạn ghé nhà mới của mình, cùng ăn tối và nghe nhạc nhé.',
  });
  await cardDraft('Thiệp Starlight đang làm dở', 'y2k-starlight', { recipientName: '', senderName: '', message: '' });

  // Xuất bản như nút "Gửi thiệp": kiểm tra trước, rồi tạo quà với quyền truy cập đã chọn.
  async function publish(draft, access) {
    const preflight = await post(sender, designPath(draft.id) + '/preflight', { expectedRevision: draft.revision });
    assert.equal(preflight.canPublish, true, 'Bản nháp demo phải gửi được');
    return (await post(sender, '/gifts/gifts/from-design', {
      designId: draft.id, expectedRevision: draft.revision, expectedDocumentHash: preflight.documentHash,
      idempotencyKey: randomUUID(), access,
    }, 201)).gift;
  }
  const mainGift = await publish(greeting, { open: 'link', send: 'invite', read: 'sender' });
  const privateGift = await publish(greeting, { open: 'invite', send: 'disabled', read: 'sender' });
  const revokedGift = await publish(invitation, { open: 'link', send: 'link', read: 'link' });
  await post(sender, `/gifts/gifts/mine/${revokedGift.slug}/revoke`, {});
  await post(guest, `/gifts/gifts/${mainGift.slug}/replies${new URL(mainGift.inviteUrl).search}`, {
    name: 'An Nhiên', message: 'Cảm ơn Khôi! Mình đã mở phong thư và đọc thiệp rồi.',
  }, 201);

  // Một báo cáo nội dung cho Admin thử tiếp nhận và xử lý.
  const report = await post(guest, '/support/requests', {
    name: 'Khách demo', email: 'visitor@momevia.test', topic: 'Báo cáo nội dung',
    message: 'Báo cáo demo để thử bước tiếp nhận và xử lý trong Admin.', reportKind: 'gift', reportId: mainGift.slug,
  }, 201);
  const ticket = (await admin('/support/admin/requests')).requests.find(item => item.code === report.ticket.code);
  await post(admin, `/support/admin/requests/${ticket.id}/resolve`, { action: 'claim' });

  assert.equal((await guest(`/gifts/gifts/${mainGift.slug}`)).gift.documentSnapshot.bindings.message.value, privateMessage);
  assert.equal((await sender(`/gifts/gifts/mine/${mainGift.slug}/replies`)).replies.length, 1);
  await guest(`/gifts/gifts/${privateGift.slug}`, { expected: 403 });
  await guest(`/gifts/gifts/${privateGift.slug}${new URL(privateGift.inviteUrl).search}`);
  await guest(`/gifts/gifts/${revokedGift.slug}`, { expected: 410 });

  return {
    base, explore: base + '/explore', newDesign: base + '/design/new',
    admin: base + '/admin', studio: base + '/studio',
    senderDraft: base + '/design/' + greeting.id,
    invitationDraft: base + '/design/' + invitation.id,
    share: base + '/success/' + mainGift.slug, gift: mainGift.url, invite: mainGift.inviteUrl,
    privateGift: privateGift.url, privateInvite: privateGift.inviteUrl, revoked: revokedGift.url,
  };
}
