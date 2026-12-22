import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpError } from '../../../../src/shared/http.mjs';
import { browse, decide, hide, interact, live, publish, resolveReport, submit } from '../../../../src/modules/creator/community.mjs';
import { saveWork } from '../../../../src/modules/creator/works.mjs';
import { createCardDesign } from '../../../../web/js/shared/card-studio/index.js';
import { createDocument } from '../../../../web/js/shared/canvas/index.js';

const owner = { sub: 'private-owner', role: 'sender' };
const reader = { sub: 'private-reader', role: 'sender' };
const admin = { sub: 'private-admin', role: 'admin' };
const author = { name: 'Mây', avatar: 'cat', handle: 'may', bio: 'Chào bạn' };
const approval = { expectedRevision: 1, decision: 'approve', reason: '' };
const request = { expectedRevision: 1, confirmed: true };

function fixture(empty = false) {
  const state = { profiles: [{ ...author, userId: owner.sub, status: 'active', reason: 'private-reason' }],
    works: [], versions: [], usage: [], saves: [], follows: [], reports: [], audit: [] };
  const document = createDocument({ presetId: 'envelope-basic' });
  document.cardStudio = createCardDesign();
  const point = { x: 20, y: 30, width: 220, height: 100, rotation: 0 };
  if (!empty) document.cardStudio.card.elements.push(
    { ...point, id: 'photo', type: 'image', props: { assetId: null, frame: 'rect' } },
    { ...point, id: 'message', y: 220, type: 'text', props: { text: '', binding: 'message', color: '#341268', align: 'left', font: 'sans', size: 28 } }
  );
  document.cardStudio.envelope.letter = { title: 'private-event' };
  const design = { id: 'private-design', ownerId: owner.sub, source: { kind: 'blank' }, revision: 1, document };
  const save = (title, previous) => saveWork(state, owner, {
    id: previous?.id ?? null, designId: design.id, designRevision: design.revision, expectedRevision: previous?.revision ?? 0,
    title, topic: 'Sinh nhật', style: 'Giấy', collection: 'Nắng', fields: ['message', 'photo'], rights: true,
  }, design).work;
  const { id } = save('Bình minh');
  const send = () => submit(state, owner, id, { expectedRevision: state.works[0].revision, confirmed: true }).versionId;
  const release = () => {
    const versionId = send();
    decide(state, admin, versionId, approval);
    publish(state, owner, id, { expectedRevision: state.works[0].revision, versionId });
    return versionId;
  };
  return { state, id, save, send, release };
}

function refused(state, action, status) {
  const before = structuredClone(state);
  assert.throws(action, error => error instanceof HttpError && error.status === status);
  assert.deepEqual(state, before);
}

test('A blank draft stays private when it lacks the promised personalization slots', () => {
  const { state, send } = fixture(true);
  refused(state, send, 422);
  assert.equal(state.versions.length, 0);
});

test('Only an active owner can submit a confirmed free snapshot and an independent admin can review it once', () => {
  const { state, id, send } = fixture();
  refused(state, () => submit(state, null, id, request), 401);
  refused(state, () => submit(state, admin, id, request), 403);
  refused(state, () => submit(state, reader, id, request), 403);
  refused(state, () => submit(state, owner, id, { ...request, priceVnd: 1 }), 403);
  refused(state, () => submit(state, owner, id, { ...request, confirmed: 'true' }), 422);
  state.profiles[0].status = 'pending';
  refused(state, send, 403);
  state.profiles[0].status = 'active';
  state.works[0].priceVnd = 100;
  refused(state, send, 403);
  state.works[0].priceVnd = 0;
  const versionId = send();
  assert.equal(JSON.stringify(state.versions[0]).includes('private-event'), false);
  refused(state, send, 409);
  refused(state, () => publish(state, owner, id, { expectedRevision: 2, versionId }), 409);
  refused(state, () => decide(state, reader, versionId, approval), 403);
  refused(state, () => decide(state, { ...admin, sub: owner.sub }, versionId, approval), 403);
  refused(state, () => decide(state, admin, versionId, { ...approval, decision: 'changes' }), 422);
  decide(state, admin, versionId, approval);
  refused(state, () => decide(state, { ...admin, sub: 'second' }, versionId, approval), 409);
  refused(state, () => live(state, id), 404);
  assert.equal(state.audit.length, 1);
  assert.equal(state.audit[0].targetId, versionId);
  assert.equal(state.audit[0].actorId, admin.sub);
  assert.equal(state.versions[0].revision, 2);
  refused(state, () => publish(state, owner, id, { expectedRevision: 2, versionId }), 409);
  refused(state, () => publish(state, owner, id, { expectedRevision: 3, versionId, priceVnd: 1 }), 403);
  state.versions[0].document.cardStudio.card.paper = '#101010';
  refused(state, () => publish(state, owner, id, { expectedRevision: 3, versionId }), 409);
});

test('A late verdict cannot overwrite a newer edit or approve that edit for publication', () => {
  const { state, id, save, send } = fixture();
  const versionId = send();
  const v2 = save('V2', state.works[0]);
  state.works[0].document.cardStudio.card.paper = '#abcdef';
  state.works[0].fields.push('senderName');
  const before = structuredClone(state.works[0]);
  decide(state, admin, versionId, approval);
  assert.deepEqual(state.works[0], before);
  assert.equal(state.versions[0].title, 'Bình minh');
  assert.deepEqual(state.versions[0].fields, ['message', 'photo']);
  assert.notEqual(state.versions[0].document.cardStudio.card.paper, '#abcdef');
  refused(state, () => publish(state, owner, id, { expectedRevision: v2.revision, versionId }), 409);
  assert.equal(browse(state, null).total, 0);
});

test('Changes or rejection of a newer snapshot keep the previous version public until the owner hides it', () => {
  const { state, id, release, send, save } = fixture();
  const v1 = release();
  for (const choice of ['changes', 'reject']) {
    save('Private next title', state.works[0]);
    const next = send();
    decide(state, admin, next, { ...approval, decision: choice, reason: 'private-review' });
    assert.equal(state.works[0].reason, 'private-review');
    assert.equal(live(state, id).id, v1);
    const view = browse(state, null, { id });
    assert.equal(view.works[0].title, 'Bình minh');
    assert.doesNotMatch(JSON.stringify(view), /private|digest|document|designId|ownerId/i);
  }
  const expectedRevision = state.works[0].revision;
  refused(state, () => hide(state, reader, id, { expectedRevision }), 403);
  hide(state, owner, id, { expectedRevision });
  refused(state, () => live(state, id), 404);
  assert.equal(browse(state, null).total, 0);
  assert.equal(state.versions.length, 3);
});

test('Browse filters, owner privacy and unique follows, saves and usage remain consistent', () => {
  const { state, id, release } = fixture();
  const versionId = release();
  const follow = { handle: author.handle, enabled: true };
  const save = { workId: id, enabled: true, collection: 'private-list' };
  refused(state, () => browse(state, null, { following: '1' }), 401);
  refused(state, () => interact(state, null, 'saves', save), 401);
  refused(state, () => interact(state, owner, 'follows', follow), 403);
  refused(state, () => interact(state, owner, 'saves', save), 403);
  refused(state, () => interact(state, reader, 'saves', { ...save, enabled: 1 }), 422);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(interact(state, reader, 'follows', follow), { following: true });
    assert.equal(interact(state, reader, 'saves', save).saved, true);
    state.usage.push({ userId: reader.sub, designId: 'private-usage', workId: id, versionId });
  }
  state.usage.push({ userId: owner.sub, designId: 'own', workId: id, versionId });
  assert.equal(state.follows.length, 1);
  assert.equal(state.saves.length, 1);
  const view = browse(state, reader, { handle: 'may', q: 'binh minh', mode: 'greeting', price: 'free',
    saved: '1', following: '1', offset: '0', limit: '1' });
  assert.equal(view.total, 1);
  assert.deepEqual(view.author, { ...author, following: true, followers: 1, uses: 1 });
  assert.deepEqual(view.works[0], { id, versionId, title: 'Bình minh', topic: 'Sinh nhật', style: 'Giấy', collection: 'Nắng',
    fields: ['message', 'photo'], mode: 'greeting', author, priceVnd: 0, following: true, saved: true, saves: 1, uses: 1 });
  assert.doesNotMatch(JSON.stringify(view), /private|digest|document|designId|ownerId/i);
  assert.equal(browse(state, null).works[0].saved, false);
  assert.equal(browse(state, null, { price: 'paid' }).total, 0);
  assert.equal(browse(state, null, { mode: 'invitation' }).total, 0);
  assert.equal(browse(state, null, { offset: 1 }).works.length, 0);
  refused(state, () => browse(state, null, { offset: '-1' }), 422);
  refused(state, () => browse(state, null, { limit: '101' }), 422);
  interact(state, reader, 'follows', { ...follow, enabled: false });
  interact(state, reader, 'saves', { ...save, enabled: false });
  assert.equal(browse(state, reader, { saved: '1' }).total, 0);
  assert.equal(browse(state, reader, { following: '1' }).total, 0);
  state.profiles[0].status = 'suspended';
  assert.equal(browse(state, null).total, 0);
  refused(state, () => live(state, id), 404);
  refused(state, () => browse(state, null, { handle: author.handle }), 404);
});

test('A report sent from an outdated preview cannot target a replacement version', () => {
  const { state, id, save, release } = fixture();
  const v1 = release();
  const report = { workId: id, reason: 'private-evidence' };
  refused(state, () => interact(state, reader, 'reports', report), 422);
  save('V2', state.works[0]);
  const v2 = release();
  refused(state, () => interact(state, reader, 'reports', { ...report, versionId: v1 }), 409);
  assert.deepEqual(state.reports, []);
  interact(state, reader, 'reports', { ...report, versionId: v2 });
  assert.deepEqual(state.reports.map(row => row.versionId), [v2]);
});

test('Moderation addresses the reported version only, preserves evidence and prohibits republishing a blocked version', () => {
  const { state, id, save, release } = fixture();
  const v1 = release();
  const report = versionId => interact(state, reader, 'reports', { workId: id, versionId, reason: 'private-evidence' });
  const { reportId } = report(v1);
  assert.equal(report(v1).reportId, reportId);
  assert.equal(state.reports.length, 1);
  const verdict = { expectedRevision: 1, decision: 'hide', reason: 'Moderation' };
  refused(state, () => resolveReport(state, owner, reportId, verdict), 403);
  for (const sub of [reader.sub, owner.sub])
    refused(state, () => resolveReport(state, { ...admin, sub }, reportId, verdict), 403);
  save('V2', state.works[0]);
  const v2 = release();
  resolveReport(state, admin, reportId, verdict);
  assert.equal(live(state, id).id, v2);
  assert.equal(state.reports[0].reason, 'private-evidence');
  refused(state, () => resolveReport(state, admin, reportId, verdict), 409);
  resolveReport(state, admin, report(v2).reportId, verdict);
  refused(state, () => live(state, id), 404);
  assert.equal(state.works[0].status, 'rejected');
  assert.equal(state.works[0].reason, verdict.reason);
  refused(state, () => publish(state, owner, id, { expectedRevision: state.works[0].revision, versionId: v2 }), 409);
  assert.equal(state.audit.at(-1).type, 'report');
});

test('Owner hiding is reversible until a report is upheld for that version', () => {
  const { state, id, release } = fixture();
  const versionId = release();
  const { reportId } = interact(state, reader, 'reports', { workId: id, versionId, reason: 'private-evidence' });
  const hidden = hide(state, owner, id, { expectedRevision: state.works[0].revision }).work;
  assert.equal(hidden.status, 'hidden');
  const again = publish(state, owner, id, { expectedRevision: hidden.revision, versionId }).work;
  assert.equal(again.status, 'published');
  const stopped = hide(state, owner, id, { expectedRevision: again.revision }).work;
  resolveReport(state, admin, reportId, { expectedRevision: 1, decision: 'hide', reason: 'Moderation' });
  assert.equal(state.works[0].revision, stopped.revision + 1);
  assert.equal(state.works[0].status, 'rejected');
  refused(state, () => publish(state, owner, id, { expectedRevision: stopped.revision + 1, versionId }), 409);
});
