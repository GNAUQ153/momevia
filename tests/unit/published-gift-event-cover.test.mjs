import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDocument, publicDocument } from '../../web/js/shared/canvas/index.js';
import { editInvitation, publicInvitation } from '../../web/js/shared/canvas/invitation.js';
import { eventClockIds, correctEvent, effectiveInvitation, effectiveSnapshot } from '../../src/modules/gifts/event-corrections.mjs';
import { eventCalendar, eventMapUrl, eventRemaining } from '../../web/js/features/gifts/invitation-tools.js';
import { publicGiftView } from '../../src/modules/designs/design-views.mjs';
import { JsonDesignRepository } from '../../src/modules/designs/json.repository.mjs';
import { MySqlGiftsRepository } from '../../src/modules/gifts/mysql.repositories.mjs';
import { GiftService } from '../../src/modules/gifts/gifts.service.mjs';
import { giftOwnerLinks } from '../../src/modules/gifts/links.mjs';
import { giftQrDataUrl } from '../../web/js/features/gifts/qr.js';
import { coverSources } from '../../web/js/features/gifts/published-cover.js';
import { updateRsvp, rsvpView } from '../../src/modules/gifts/rsvp.mjs';
import { createGiftViews } from '../../web/js/pages/gifts.js';
import { createActionDispatcher } from '../../web/js/app/action-dispatcher.js';
import { createStudioActions } from '../../web/js/app/studio-actions.js';
import { JSDOM } from 'jsdom';
import { previewSvg } from '../../web/js/shared/canvas/cover-svg.js';

const now = Date.now();
const at = days => new Date(now + days * 86400_000).toISOString().slice(0, 16) + ':00.000Z';
const owner = { sub: 'owner', role: 'sender' }, other = { sub: 'other', role: 'admin' };
function fixture() {
  const doc = createDocument({ template: { id: 'garden-tea' } });
  for (const binding of Object.values(doc.bindings)) binding.value = 'Mến chúc';
  doc.personalization = { version: 1, mode: 'list' };
  editInvitation(doc, 'zone', 'UTC');
  editInvitation(doc, 'date', at(5).slice(0, 16));
  editInvitation(doc, 'venue', 'Vườn hồng');
  const gift = { id: randomUUID(), slug: 'qa-published-event-12345678', userId: owner.sub, title: 'Thiệp mời',
    recipientMode: 'list', recipients: [{ id: randomUUID(), name: 'Tên khách riêng', token: 'x'.repeat(43), source: 'list' }],
    access: { open: 'invite', read: 'sender', send: 'invite' }, inviteToken: 'i'.repeat(43),
    createdAt: at(-1), expiresAt: at(10), replyCount: 0, documentSnapshot: publicDocument(doc),
    eventClockIds: eventClockIds({ document: doc }), assetIds: doc.assets.map(a => a.assetId) };
  return { doc, gift };
}
const edit = (version = 0, changes = {}) => ({
  mutationId: randomUUID(), expectedVersion: version, eventAt: at(3), timeZone: 'Asia/Ho_Chi_Minh', venue: 'Hội trường số 2', ...changes,
});
const config = { baseUrl: 'https://example.test' };

test('one event projection drives owner, public date/venue, linked clocks, RSVP, cover, map and calendar', async () => {
  const { gift, doc } = fixture(), before = structuredClone(gift), input = edit();
  const clone = structuredClone(gift);
  const service = new GiftService({ giftsRepo: { getBySlug: async () => gift }, repliesRepo: { all: () => [] }, config,
    canvas: { profile: { mode: 'mysql' }, flags: { read: true } } });
  const links = giftOwnerLinks(config.baseUrl, gift), qr = giftQrDataUrl(links.inviteUrl);
  const receipt = gift.recipients[0];
  updateRsvp(gift, gift.inviteToken, receipt.token, { status: 'attending', partySize: 2 }, () => {});
  const reply = structuredClone(receipt.rsvp);
  assert.equal(correctEvent(gift, owner.sub, input).eventVersion, 1);
  assert.deepEqual(correctEvent(gift, owner.sub, input), { eventVersion: 1, invitation: effectiveInvitation(gift), replayed: true });
  assert.equal(gift.eventCorrections.length, 1);
  assert.equal(gift.eventCorrections[0].ownerId, owner.sub);
  assert.deepEqual(gift.documentSnapshot, before.documentSnapshot);
  assert.deepEqual(publicInvitation(doc), effectiveInvitation(clone));
  assert.deepEqual(receipt.rsvp, reply);
  assert.deepEqual(gift.assetIds, before.assetIds);
  assert.deepEqual(giftOwnerLinks(config.baseUrl, gift), links);
  assert.equal(giftQrDataUrl(giftOwnerLinks(config.baseUrl, gift).inviteUrl), qr);
  const view = await service.publicGift(gift.slug, gift.inviteToken, receipt.token);
  assert.equal(view.recipientName, receipt.name);
  assert.deepEqual(view.invitation, service.ownerView(gift).invitation);
  assert.deepEqual(view.invitation, publicInvitation(effectiveSnapshot(gift)));
  assert.equal(view.documentSnapshot.elements.find(e => e.id === 'event-location').props.text, input.venue);
  assert.match(view.documentSnapshot.elements.find(e => e.id === 'event-date').props.text, /Asia\/Ho_Chi_Minh/);
  assert.equal(view.documentSnapshot.elements.find(e => e.id === 'event-clock').props.eventAt, input.eventAt);
  assert.equal(view.eventVersion, 1);
  assert.deepEqual(await service.publicStatus(gift.slug, gift.inviteToken, receipt.token), { status: 'active', eventVersion: 1 });
  assert.deepEqual(view.rsvp, { ...reply, canRespond: true });
  assert.equal(rsvpView(gift, receipt, true, Date.parse(input.eventAt)).canRespond, false);
  assert.throws(() => updateRsvp(gift, gift.inviteToken, receipt.token, { status: 'declined' }, () => {}, Date.parse(input.eventAt)), { status: 409 });
  assert.equal(new URL(eventMapUrl(view.invitation.venue)).searchParams.get('query'), input.venue);
  assert.deepEqual(eventRemaining(view.invitation.eventAt, Date.parse(at(2))), [1,0,0,0]);
  const calendar = eventCalendar(view.invitation, gift.title, { uid: gift.id, version: view.eventVersion });
  assert.ok(calendar.includes('UID:' + gift.id + '@momevia.io.vn'));
  assert.match(calendar, /SEQUENCE:1\r\n/);
  const cover = await service.cover(owner, gift.slug);
  assert.equal(cover.document.elements.find(e => e.id === 'event-location').props.text, input.venue);
  for (const privateValue of [input.mutationId, receipt.name, receipt.token, gift.inviteToken])
    assert.ok(!JSON.stringify(cover).includes(privateValue));
  assert.ok(!JSON.stringify(view).includes(input.mutationId));
  assert.ok(!JSON.stringify(view).includes(receipt.token));
  assert.equal(publicGiftView(clone).eventVersion, 0);
});

test('stale tabs, altered retries, invalid schedule, old unstructured gifts, and inactive gifts fail closed', () => {
  const { gift } = fixture(), input = edit();
  for (const invalid of [{ venue: '' }, { timeZone: 'Bad/Unknown' }, { eventAt: at(10) },
    { eventAt: at(-1) }, { eventAt: '2030-02-30T12:30:00.000Z' }, { dateElementId: 'invented' }])
    assert.throws(() => correctEvent(gift, owner.sub, { ...input, ...invalid }), { status: 422 });
  assert.throws(() => correctEvent(gift, other.sub, input), { status: 404 });
  assert.throws(() => correctEvent({ ...gift, documentSnapshot: undefined }, owner.sub, input), { status: 422 });
  assert.throws(() => correctEvent(gift, owner.sub, input, Date.parse(at(5))), { status: 409 });
  correctEvent(gift, owner.sub, input);
  assert.throws(() => correctEvent(gift, owner.sub, edit()), { status: 409 });
  assert.throws(() => correctEvent(gift, owner.sub, { ...input, venue: 'Sửa khác' }), { status: 409 });
  const undo = edit(1, publicInvitation(gift.documentSnapshot));
  correctEvent(gift, owner.sub, undo);
  assert.deepEqual(effectiveInvitation(gift), publicInvitation(gift.documentSnapshot));
  assert.equal(correctEvent(gift, owner.sub, input).eventVersion, 1);
  assert.equal(gift.eventCorrections.length, 2);
  for (const closed of [{ ...gift, expiresAt: at(-1) }, { ...gift, revokedAt: at(-1) }])
    assert.throws(() => correctEvent(closed, owner.sub, input), { status: 410 });
});

test('JSON serializes editors, RSVP and revoke on one gift and preserves the publication after reopen', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-event-revision-')), file = path.join(directory, 'canvas.json');
  t.after(() => { fs.unlinkSync(file); fs.rmdirSync(directory); });
  const repo = new JsonDesignRepository(file);
  const { gift } = fixture();
  await repo.change(state => { state.publications.sample = { ownerId: owner.sub, result: { gift } }; });
  const service = new GiftService({ giftsRepo: { getBySlug: async () => null }, repliesRepo: { all: () => [] }, config,
    canvas: { repository: repo, profile: { mode: 'json' }, flags: { read: true } }, repliesLimit: { consume: () => true } });
  const results = await Promise.allSettled([service.correctInvitation(owner, gift.slug, edit()), service.correctInvitation(owner, gift.slug, edit()),
    service.respondRsvp(gift.slug, gift.inviteToken, gift.recipients[0].token, { status: 'attending' })]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 2);
  assert.equal(results.find(r => r.status === 'rejected').reason.status, 409);
  await service.revoke(owner, gift.slug);
  await assert.rejects(service.correctInvitation(owner, gift.slug, edit(1)), { status: 410 });
  await assert.rejects(service.cover(owner, gift.slug), { status: 410 });
  const stored = await new JsonDesignRepository(file).findBySlug(gift.slug);
  assert.deepEqual(stored.documentSnapshot, gift.documentSnapshot);
  assert.equal(stored.eventCorrections.length, 1);
  assert.equal(stored.recipients[0].rsvp.status, 'attending');
});

test('MySQL adapter writes the revision to the locked gift payload and rechecks owner at that point', async () => {
  const { gift } = fixture(), requests = [];
  const row = { id: gift.id, slug: gift.slug, user_id: owner.sub, created_at: gift.createdAt, expires_at: gift.expiresAt, payload: JSON.stringify(gift) };
  const tx = { execute: async (sql, values) => {
    requests.push(sql);
    if (sql.startsWith('SELECT')) return [[row]];
    row.payload = values[0];
    return [{}];
  } };
  const repo = new MySqlGiftsRepository({ withTransaction: work => work(tx) });
  await repo.mutateGift(gift.id, record => correctEvent(record, owner.sub, edit()));
  assert.match(requests[0], /FOR UPDATE/);
  assert.equal(JSON.parse(row.payload).eventCorrections.length, 1);
  assert.deepEqual(JSON.parse(row.payload).documentSnapshot, gift.documentSnapshot);
  row.user_id = other.sub;
  await assert.rejects(repo.mutateGift(gift.id, record => correctEvent(record, owner.sub, edit(1))), { status: 404 });
  assert.equal(requests.filter(s => s.startsWith('UPDATE')).length, 1);
});

test('cover and media require an active owner and use the specific publication pin', async () => {
  const { gift } = fixture(), pinned = [];
  gift.assetIds = ['published-photo'];
  const service = new GiftService({ giftsRepo: { getBySlug: async () => gift }, repliesRepo: { all: () => [] }, config,
    canvas: { profile: { mode: 'mysql' }, flags: { read: true }, publication: {
      pinnedAsset: async (slug, id) => { pinned.push([slug, id]); return { status: 'ready', mime: 'image/png' }; } },
      service: { assetExists: () => true, assetPath: () => '/published/photo.png' } }, media: { find: name => name } });
  for (const method of ['cover', 'coverPhoto', 'coverAsset', 'coverStatus'])
    await assert.rejects(service[method](other, gift.slug, 'published-photo'), { status: 404 });
  await assert.rejects(service.coverAsset(owner, gift.slug, 'draft-photo'), { status: 404 });
  assert.deepEqual(await service.coverAsset(owner, gift.slug, 'published-photo'), { contentType: 'image/png', filePath: '/published/photo.png' });
  assert.deepEqual(pinned, [[gift.slug, 'published-photo']]);
  delete gift.documentSnapshot;
  gift.imageFile = 'original.png';
  const legacy = await service.cover(owner, gift.slug);
  assert.equal(legacy.legacy.hasPhoto, true);
  assert.equal(legacy.legacy.recipientName, '');
  assert.equal(await service.coverPhoto(owner, gift.slug), 'original.png');
  gift.revokedAt = at(-1);
  for (const method of ['cover', 'coverPhoto', 'coverAsset', 'coverStatus'])
    await assert.rejects(service[method](owner, gift.slug, 'published-photo'), { status: 410 });
});

test('cover SVG keeps original artboard and glyphs, only collecting media used by the visible entry scene', () => {
  const { doc } = fixture();
  const cover = doc.scenes.find(s => s.id === doc.entrySceneId);
  const hiddenScenePhoto = doc.elements.find(e => !cover.elementIds.includes(e.id) && e.type === 'image');
  hiddenScenePhoto.props.assetId = 'unrelated-private-id';
  assert.ok(!coverSources(doc, '/api/owner/cover').has('unrelated-private-id'));
  const svg = previewSvg(fixture().doc, undefined, new Map(), { canvasFonts: true, resolveText: () => 'Lời mời dự tiệc' });
  assert.ok(svg.includes(`viewBox="0 0 ${doc.artboard.baseSize.width} ${doc.artboard.baseSize.height}"`));
  assert.match(svg, /Lời mời/);
  assert.match(svg, /font-family="(?:Inter|Plus Jakarta Sans|Lora)"/);
});

test('paginated Studio keeps owner event details, correction, cover download and gift identity', () => {
  const { gift } = fixture();
  const service = new GiftService({ config });
  const views = createGiftViews({ state: {}, buttonLink: () => '', requireLogin: () => {} });
  const item = { ...service.ownerView(gift), ...giftOwnerLinks(config.baseUrl, gift) };
  const html = views.studioGifts({ items: [item] });
  assert.ok(html.includes(`data-gift-id="${gift.id}"`));
  assert.ok(html.includes(item.invitation.venue));
  assert.match(html, /data-action="correct-event"/);
  assert.match(html, /data-action="download-cover"/);
  assert.doesNotMatch(views.studioGifts({ items: [{ ...item, canCorrectEvent: false }] }), /data-action="correct-event"/);
  assert.doesNotMatch(views.studioGifts({ items: [{ ...item, status: 'expired' }] }), /data-action="correct-event"|data-action="download-cover"/);
});

test('Studio correction action opens the form and renders after a successful save', async t => {
  const { gift } = fixture();
  const prepared = { ...gift, status: 'active', eventVersion: 0, invitation: effectiveInvitation(gift) };
  const dom = new JSDOM('<main></main>');
  t.after(() => dom.window.close());
  const modal = dom.window.document.querySelector('main');
  const calls = [];
  let renders = 0;
  const dispatch = createActionDispatcher(createStudioActions({
    api: {
      get: async endpoint => { calls.push(endpoint); return { gift: prepared }; },
      post: async (endpoint, body) => { calls.push([endpoint, body]); },
    },
    modal, openModal: html => { modal.innerHTML = html; }, render: () => { renders++; },
  }));
  await dispatch('correct-event', { dataset: { id: gift.slug }, isConnected: true });
  const form = modal.querySelector('form');
  form.elements.venue.value = 'New hall';
  form.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(calls[0], `/gifts/gifts/mine/${gift.slug}/event`);
  assert.equal(calls[1][0], calls[0]);
  assert.equal(calls[1][1].venue, 'New hall');
  assert.equal(renders, 1);
});
