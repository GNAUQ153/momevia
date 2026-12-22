import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

export async function checkGiftPasswords(base, senderCookie, { request, createCardGift, photo, publicPreview }) {
  const password = 'Mật🎁';
  const receipt = randomBytes(32).toString('base64url');
  const one = await createCardGift(base, senderCookie, { password, photo, personalization: { version: 1, mode: 'self' } });
  const root = '/api/gifts/gifts/' + one.gift.slug;
  const call = (route, options) => request(base, root + route, options);
  const post = (body, cookie) => ({ method: 'POST', body, cookie });
  const unlock = supplied => call('/unlock', post({ password: supplied }));
  const replies = '/replies?r=' + receipt;
  for (const [route, options] of [
    ['', {}], ['/status', {}], ['/assets/' + one.assetId, {}], ['/photo', {}],
    ['/recipient', post({ name: 'Mai', token: receipt })],
    [replies, {}], [replies, post({ message: 'QA' })], ['/replies/author', post({})],
    ['/replies/qa/edit', post({})], ['/rsvp', post({ status: 'attending' })],
  ]) {
    const denied = await call(route, options);
    assert.equal(denied.status, 403, route);
    assert(!denied.data.gift && !denied.data.replies && !denied.data.recipient);
  }
  assert.equal((await call('')).data.code, 'GIFT_PASSWORD_REQUIRED');
  assert.equal((await unlock('wrong')).headers['set-cookie'], undefined);
  const accepted = await unlock(password);
  assert.equal(accepted.status, 200);
  const [header] = accepted.headers['set-cookie'];
  assert(header.includes('Path=' + root + ';') && header.includes('HttpOnly'));
  assert.doesNotMatch(header, /Max-Age|Expires/i);
  const cookie = header.split(';')[0];
  const genericPreview = await call('/share-preview.jpg');
  assert.equal(genericPreview.status, 200);
  assert.equal(genericPreview.headers['content-type'], 'image/jpeg');
  assert.notDeepEqual(genericPreview.bytes, publicPreview);
  assert.deepEqual((await call('/share-preview.jpg', { cookie })).bytes, genericPreview.bytes);
  assert.equal((await call('', { cookie })).data.gift.nameRequired, true);
  assert.equal((await call('/recipient', post({ name: 'Mai', token: receipt }, cookie))).status, 200);
  const named = await call('?r=' + receipt, { cookie });
  assert.equal(named.data.gift.recipientName, 'Mai');
  assert.equal((await call('/assets/' + one.assetId + '?r=' + receipt, { cookie })).status, 200);
  assert.equal((await call('/assets/' + one.assetId + '?r=' + receipt)).data.code, 'GIFT_PASSWORD_REQUIRED');
  assert.equal((await call(replies, post({ message: 'Cảm ơn!' }, cookie))).status, 201);
  assert.equal((await call(replies, { cookie })).data.replies.length, 1);
  assert.equal((await call(replies)).data.code, 'GIFT_PASSWORD_REQUIRED');
  // One wrong attempt was made above. Successful guests on this network did not consume any tries.
  for (let i = 1; i < 10; i++) assert.equal((await unlock('wrong')).status, 403);
  assert.equal((await unlock('wrong')).status, 429);
  assert.equal((await call('?r=' + receipt, { cookie })).status, 200);

  const two = await createCardGift(base, senderCookie, { password, access: { open: 'invite', send: 'disabled', read: 'sender' },
    personalization: { version: 1, mode: 'list', names: [{ name: 'An', row: 2 }] } });
  const owner = '/api/gifts/gifts/mine/' + two.gift.slug;
  const rows = await request(base, owner + '/recipients', { cookie: senderCookie });
  const personal = new URL(rows.data.recipients[0].url);
  const list = '/api/gifts/gifts/' + two.gift.slug;
  const personalPreviewPage = (await request(base, personal.pathname + personal.search)).bytes.toString();
  assert.match(personalPreviewPage, /property="og:image" content="https?:\/\/[^"\n]+\/share-preview\.jpg"/);
  assert.doesNotMatch(personalPreviewPage, /property="og:url"/);
  assert(!personalPreviewPage.includes(personal.searchParams.get('invite')));
  assert(!personalPreviewPage.includes(personal.searchParams.get('r')));
  assert.deepEqual((await request(base, list + '/share-preview.jpg')).bytes, genericPreview.bytes);
  const unlockList = params => request(base, list + '/unlock' + params, post({ password }));
  assert.equal((await unlockList('?invite=' + personal.searchParams.get('invite'))).status, 403);
  assert.equal((await unlockList('?r=' + personal.searchParams.get('r'))).status, 403);
  assert.equal((await request(base, list + personal.search, { cookie })).data.code, 'GIFT_PASSWORD_REQUIRED');
  const listSession = await unlockList(personal.search);
  assert.equal(listSession.status, 200);
  const listCookie = listSession.headers['set-cookie'][0].split(';')[0];
  assert.equal((await request(base, list + personal.search, { cookie: listCookie })).data.gift.recipientName, 'An');
  assert.equal((await request(base, list, { cookie: listCookie })).status, 403);
  assert.equal((await request(base, list + '/replies' + personal.search, post({ message: 'QA' }, listCookie))).status, 403);
  assert.equal((await request(base, owner + '/revoke', post({}, senderCookie))).status, 200);
  assert.equal((await request(base, list + personal.search, { cookie: listCookie })).status, 410);
  assert.equal((await unlockList(personal.search)).status, 410);
  assert.equal((await request(base, list + '/share-preview.jpg')).status, 410);
  console.log('PASS  Mật khẩu riêng từng thiệp, phiên, link mời, danh sách, tự điền tên, ảnh, phản hồi và thu hồi');
}
