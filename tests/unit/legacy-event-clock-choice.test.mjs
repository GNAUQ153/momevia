import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { createDocument, publicDocument } from '../../web/js/shared/canvas/index.js';
import { editInvitation } from '../../web/js/shared/canvas/invitation.js';
import { hash } from '../../src/modules/designs/document-hash.mjs';
import { JsonDesignRepository } from '../../src/modules/designs/json.repository.mjs';
import { MySqlPublicationUnitOfWork } from '../../src/modules/designs/mysql-publication.mjs';
import { GiftService } from '../../src/modules/gifts/gifts.service.mjs';
import { correctEvent, effectiveSnapshot, unknownClockLayers } from '../../src/modules/gifts/event-corrections.mjs';
import { openEventCorrection } from '../../web/js/features/gifts/event-correction.js';
import { localEventTime } from '../../web/js/shared/canvas/interactions.js';

const at = days => new Date(Date.now() + days * 86400_000).toISOString().slice(0, 16) + ':00.000Z';
const owner = { sub: 'sender-qa' };
function fixture() {
  const document = createDocument({ template: { id: 'garden-tea' } });
  for (const entry of Object.values(document.bindings)) entry.value = 'Thư mời';
  editInvitation(document, 'zone', 'UTC');
  editInvitation(document, 'date', at(3).slice(0, 16));
  editInvitation(document, 'venue', 'Hội trường A');
  const clock = document.elements.find(el => el.id === 'event-clock');
  const scene = document.scenes.find(s => s.elementIds.includes(clock.id));
  const other = structuredClone(clock);
  other.id = 'other-clock';
  other.props.entries[0].heading = 'Tiệc riêng';
  delete other.props.clockSource;
  other.props.timeZone = document.invitation.timeZone;
  other.props.eventAt = document.invitation.eventAt;
  scene.elementIds.push(other.id);
  document.elements.push(other);
  const snapshot = publicDocument(document);
  const design = { ownerId: owner.sub, id: randomUUID(), revision: 4, document, documentHash: hash(document) };
  const version = { id: randomUUID(), designId: design.id, revision: 4, documentHash: design.documentHash, document: snapshot };
  const gift = { id: randomUUID(), userId: owner.sub, slug: 'old-published-clock-123456', designVersionId: version.id,
    documentSnapshot: snapshot, expiresAt: at(9), access: { open: 'link', read: 'sender', send: 'link' } };
  return { document, gift, design, version, edit: { mutationId: randomUUID(), expectedVersion: 0,
    eventAt: at(4), timeZone: 'Asia/Ho_Chi_Minh', venue: 'Hội trường B' } };
}
function clockTimes(gift) {
  return Object.fromEntries(effectiveSnapshot(gift).elements.filter(el => ['event-clock','other-clock'].includes(el.id)).map(el => [el.id, el.props.eventAt]));
}
async function jsonFixture(t) {
  const models = fixture(), { gift, version, design } = models;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-clock-choice-')), file = path.join(dir, 'qa.json');
  t.after(() => { fs.unlinkSync(file); fs.rmdirSync(dir); });
  const repo = new JsonDesignRepository(file);
  await repo.change(state => {
    state.designs[design.id] = design;
    state.versions[version.id] = version;
    state.publications.sample = { ownerId: owner.sub, result: { gift } };
  });
  const service = new GiftService({ giftsRepo: { getBySlug: async () => null }, repliesRepo: { all: () => [] },
    canvas: { profile: { mode: 'json' }, repository: repo, publication: repo, flags: { read: true } }, config: {} });
  return { ...models, repo, file, service };
}

test('identical timestamps do not establish an event link; the owner must choose, including an explicit empty selection', () => {
  const { gift, edit } = fixture();
  const original = gift.documentSnapshot.invitation.eventAt;
  const choices = unknownClockLayers(gift);
  assert.deepEqual(choices.map(el => el.id), ['event-clock','other-clock']);
  assert.ok(choices.every(layer => layer.scene && layer.label && layer.layerNumber > 0));
  assert.throws(() => correctEvent(gift, owner.sub, edit), { messageKey: 'gift.correction.clockRequired' });
  for (const ids of [['missing'], ['event-date'], ['event-clock','event-clock'], null, 'event-clock'])
    assert.throws(() => correctEvent(gift, owner.sub, { ...edit, selectedClockIds: ids }), { status: 422 });
  assert.throws(() => correctEvent(gift, 'someone-else', { ...edit, selectedClockIds: [] }), { status: 404 });
  const noClocks = structuredClone(gift);
  correctEvent(noClocks, owner.sub, { ...edit, selectedClockIds: [] });
  assert.deepEqual(noClocks.eventClockIds, []);
  assert.deepEqual(clockTimes(noClocks), { 'event-clock': original, 'other-clock': original });
  const selected = { ...edit, selectedClockIds: ['other-clock'] };
  correctEvent(gift, owner.sub, selected);
  assert.deepEqual(clockTimes(gift), { 'event-clock': original, 'other-clock': edit.eventAt });
  assert.deepEqual(gift.eventCorrections[0].selectedClockIds, ['other-clock']);
  assert.equal(correctEvent(gift, owner.sub, selected).replayed, true);
  assert.throws(() => correctEvent(gift, owner.sub, { ...selected, selectedClockIds: [] }), { status: 409 });
  assert.throws(() => correctEvent(gift, owner.sub, { ...selected, mutationId: randomUUID() }), { status: 409 });
});

test('a venue-only correction leaves missing clock provenance undecided; old revisions keep audit data and can be resolved explicitly', () => {
  const { gift, edit } = fixture(), original = gift.documentSnapshot.invitation;
  const venue = { ...edit, eventAt: original.eventAt, timeZone: original.timeZone };
  correctEvent(gift, owner.sub, venue);
  assert.ok(!Object.hasOwn(gift, 'eventClockIds'));
  assert.throws(() => correctEvent(gift, owner.sub, { ...venue, mutationId: randomUUID(), expectedVersion: 1, venue: 'C', selectedClockIds: [] }), { status: 422 });
  const prior = { version: 2, expectedVersion: 1, mutationId: randomUUID(), ownerId: owner.sub, updatedAt: at(0),
    event: { eventAt: edit.eventAt, timeZone: edit.timeZone, venue: edit.venue } };
  gift.eventCorrections.push(prior);
  const history = structuredClone(gift.eventCorrections);
  assert.deepEqual(clockTimes(gift), { 'event-clock': original.eventAt, 'other-clock': original.eventAt });
  const retry = { ...edit, expectedVersion: 1, mutationId: prior.mutationId };
  assert.equal(correctEvent(gift, owner.sub, retry).replayed, true);
  const repair = { ...edit, expectedVersion: 2, mutationId: randomUUID(), selectedClockIds: ['event-clock'] };
  correctEvent(gift, owner.sub, repair);
  assert.deepEqual(gift.eventCorrections.slice(0, 2), history);
  assert.deepEqual(clockTimes(gift), { 'event-clock': edit.eventAt, 'other-clock': original.eventAt });
});

test('JSON recovers only an owner-matched, exact published revision and actual source hash, pinning its IDs with the edit', async t => {
  const { gift, edit, repo, service, file, design } = await jsonFixture(t);
  const source = structuredClone(gift.documentSnapshot);
  assert.deepEqual((await service.eventEditor(owner, gift.slug)).clockChoices, []);
  assert.ok(!Object.hasOwn(await repo.findBySlug(gift.slug), 'eventClockIds'));
  await service.correctInvitation(owner, gift.slug, edit);
  const saved = await new JsonDesignRepository(file).findBySlug(gift.slug);
  assert.deepEqual(saved.eventClockIds, ['event-clock']);
  assert.deepEqual(saved.documentSnapshot, source);
  assert.deepEqual(clockTimes(saved), { 'event-clock': edit.eventAt, 'other-clock': source.invitation.eventAt });
  await repo.change(state => {
    state.designs[design.id].revision++;
    state.designs[design.id].document.bindings.message.value = 'Private unpublished change';
  });
  assert.equal(await repo.publishedClockIds(gift), null);
  const publicView = await service.publicGift(gift.slug, null, null);
  assert.ok(!JSON.stringify(publicView).includes('Private unpublished change'));
  assert.equal(publicView.documentSnapshot.elements.find(el => el.id === 'event-clock').props.eventAt, edit.eventAt);
  await assert.rejects(service.eventEditor({ sub: 'other-owner' }, gift.slug), { status: 404 });
});

test('a changed draft triggers the explicit form, CAS rejects a stale second tab, and untrusted version/owner/source hashes never resolve IDs', async t => {
  const { gift, edit, repo, service, design, version } = await jsonFixture(t);
  await repo.change(state => { state.designs[design.id].document.bindings.message.value = 'Private later text'; });
  assert.equal(await repo.publishedClockIds(gift), null);
  const editor = await service.eventEditor(owner, gift.slug);
  assert.equal(editor.clockChoices.length, 2);
  assert.ok(!JSON.stringify(editor).includes('Private later text'));
  const [a,b] = await Promise.allSettled([
    service.correctInvitation(owner, gift.slug, { ...edit, selectedClockIds: [] }),
    service.correctInvitation(owner, gift.slug, { ...edit, mutationId: randomUUID(), selectedClockIds: ['event-clock'] }),
  ]);
  assert.equal([a,b].filter(r=>r.status === 'fulfilled').length, 1);
  assert.equal([a,b].find(r=>r.status === 'rejected').reason.status, 409);
  await repo.change(state => { state.designs[design.id] = design; state.versions[version.id].documentHash = hash({}); });
  assert.equal(await repo.publishedClockIds(gift), null);
  await repo.change(state => { state.versions[version.id] = version; state.designs[design.id].ownerId = 'different-owner'; });
  assert.equal(await repo.publishedClockIds(gift), null);
  assert.equal(await repo.publishedClockIds({ ...gift, designVersionId: randomUUID() }), null);
});

test('MySQL joins gift, published version and owner before independently recomputing the document hash', async () => {
  const { gift, design, version } = fixture();
  const row = { version_id: version.id, snapshot: version.document, source_hash: version.documentHash, published_revision: 4,
    design_id: design.id, owner_id: owner.sub, revision: 4, document_hash: design.documentHash, document: design.document, provenance: {} };
  const repo = new MySqlPublicationUnitOfWork({ execute: async (sql, args) => {
    assert.match(sql, /v\.id=g\.design_version_id/);
    assert.match(sql, /d\.owner_id=g\.user_id/);
    assert.match(sql, /CASE WHEN \? AND d\.revision=v\.revision AND d\.document_hash=v\.document_hash THEN d\.document END/);
    assert.deepEqual(args, [true, true, gift.id, owner.sub, version.id]);
    return [[row]];
  } });
  assert.deepEqual(await repo.publishedClockIds(gift), ['event-clock']);
  row.document = structuredClone(row.document);
  row.document.elements.find(el => el.id === 'other-clock').props.clockSource = 'invitation';
  assert.equal(await repo.publishedClockIds(gift), null);
  row.document = design.document; row.owner_id = 'other-owner';
  assert.equal(await repo.publishedClockIds(gift), null);
});

test('a previously corrected card remains stable across draft edits, and the owner may pin verified links without changing the schedule again', async t => {
  const { gift, edit, repo, service, design } = await jsonFixture(t);
  const { eventAt, timeZone, venue } = edit;
  await repo.mutateGift(gift.id, current => {
    current.eventCorrections = [{ version: 1, expectedVersion: 0, mutationId: edit.mutationId, ownerId: owner.sub,
      updatedAt: at(0), event: { eventAt, timeZone, venue } }];
  });
  const reader = async () => (await service.publicGift(gift.slug)).documentSnapshot.elements.find(el => el.id === 'event-clock').props.eventAt;
  assert.equal(await reader(), gift.documentSnapshot.invitation.eventAt);
  const editor = await service.eventEditor(owner, gift.slug);
  assert.equal(editor.canConfirmClockLinks, true);
  assert.deepEqual(editor.clockChoices, []);
  await repo.change(state => { state.designs[design.id].revision++; });
  assert.equal(await reader(), gift.documentSnapshot.invitation.eventAt);
  const confirm = { mutationId: randomUUID(), expectedVersion: 1, eventAt, timeZone, venue, confirmClockLinks: true };
  await assert.rejects(service.correctInvitation(owner, gift.slug, confirm), { status: 409 });
  await repo.change(state => { state.designs[design.id] = design; });
  assert.equal((await service.correctInvitation(owner, gift.slug, confirm)).eventVersion, 2);
  assert.equal((await service.correctInvitation(owner, gift.slug, confirm)).replayed, true);
  assert.equal(await reader(), eventAt);
  await repo.change(state => { state.designs[design.id].revision++; });
  assert.equal(await reader(), eventAt);
});

test('a version which itself retains the exact original document gives immutable proof even after the working draft changes', async t => {
  const { gift, repo, version, design } = await jsonFixture(t);
  await repo.change(state => {
    state.versions[version.id].document = design.document;
    state.designs[design.id].revision++;
    state.designs[design.id].document.bindings.message.value = 'Private later text';
  });
  assert.deepEqual(await repo.publishedClockIds(gift, { includeDraft: false }), ['event-clock']);
  const changedGift = structuredClone(gift);
  changedGift.documentSnapshot.bindings.message.value = 'Unrelated publication';
  assert.equal(await repo.publishedClockIds(changedGift, { includeDraft: false }), null);
});

test('owner form requests deliberate checkbox or none only for schedule changes and carries the selection to the API', async () => {
  const { gift, edit } = fixture();
  const dom = new JSDOM('<main></main>'), modal = dom.window.document.querySelector('main');
  const calls = [], prepared = { ...gift, status: 'active', eventVersion: 0,
    invitation: { ...gift.documentSnapshot.invitation, venue: 'Hội trường A' }, clockChoices: unknownClockLayers(gift) };
  const fire = (el, event) => el.dispatchEvent(new dom.window.Event(event, { bubbles: true, cancelable: true }));
  openEventCorrection({ gift: prepared, modal, openModal: html => { modal.innerHTML = html; },
    api: { post: async (_path, body) => calls.push(body) }, render: () => {} });
  const form = modal.querySelector('form'), field = form.querySelector('fieldset'), button = form.querySelector('button');
  const submit = async () => { fire(form, 'submit'); await Promise.resolve(); await Promise.resolve(); };
  assert.ok(field.hidden);
  form.elements.venue.value = 'Hội trường B'; fire(form.elements.venue, 'input');
  assert.ok(!button.disabled && field.hidden);
  await submit(); assert.ok(!Object.hasOwn(calls[0], 'selectedClockIds'));
  form.elements.date.value = localEventTime(edit.eventAt, 'UTC'); fire(form.elements.date, 'input');
  assert.ok(button.disabled && !field.hidden);
  const selected = field.querySelector('[data-clock-id="other-clock"]'), none = field.querySelector('[data-no-clocks]');
  selected.checked = true; fire(selected, 'input');
  await submit(); assert.deepEqual(calls[1].selectedClockIds, ['other-clock']);
  none.checked = true; fire(none, 'input'); assert.ok(!selected.checked);
  await submit(); assert.deepEqual(calls[2].selectedClockIds, []);
  assert.notEqual(calls[1].mutationId, calls[2].mutationId);
  dom.window.close();
});
