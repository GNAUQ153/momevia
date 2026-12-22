import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveSession } from '../../../../web/js/features/canvas-editor/session.js';
import { createEditorStore } from '../../../../web/js/features/canvas-editor/store.js';
import { mergeDraft } from '../../../../web/js/features/canvas-editor/live-merge.js';

const draft = { id: 'card', revision: 1, documentHash: 'one', title: 'Sinh nhật',
  document: { text: 'Gửi bạn 🌻', elements: [{ id: 'photo', x: 10 }, { id: 'text', x: 2 }] } };
const server = { ...draft, revision: 2, documentHash: 'two', title: 'Điện thoại' };

function open(t, { design = draft, remote = server, request } = {}) {
  const store = createEditorStore(design);
  const data = new Map();
  const storage = { setItem: (k, v) => data.set(k, v), getItem: k => data.get(k), removeItem: k => data.delete(k) };
  const sent = [];
  const session = createSaveSession({ design, store, userId: 'owner', storage,
    request: async (path, body) => {
      sent.push(body);
      if (request) return request(body);
      return { mutationId: body.mutationId, savedRevision: body.expectedRevision + 1, documentHash: 'next' };
    },
    live: { load: async () => remote, validate: doc => assert(Array.isArray(doc.elements)) },
  });
  t.after(() => session.dispose());
  return { session, store, sent };
}

test('concurrent layer reorder, photo move, independent additions and Vietnamese text spans survive', () => {
  const mine = structuredClone(draft.document), theirs = structuredClone(draft.document);
  mine.elements[0].x = 75;
  mine.elements.push({ id: 'red' });
  theirs.elements.reverse();
  theirs.elements.push({ id: 'blue' });
  mine.text = 'Thân gửi bạn 🌻';
  theirs.text += ' nhé!';
  const result = mergeDraft(draft.document, mine, theirs);
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.value.text, 'Thân gửi bạn 🌻 nhé!');
  assert.deepEqual(result.value.elements, [{ id: 'text', x: 2 }, { id: 'photo', x: 75 }, { id: 'blue' }, { id: 'red' }]);
});

test('delete versus move requires a choice, never reassigns coordinates by index', () => {
  const mine = structuredClone(draft.document), theirs = structuredClone(draft.document);
  mine.elements.shift();
  theirs.elements[0].x = 80;
  assert.deepEqual(mergeDraft(draft.document, mine, theirs).conflicts, [['elements', 'photo']]);
  assert.deepEqual(mergeDraft(draft.document, mine, theirs, 'remote').value, theirs);
  assert.deepEqual(mergeDraft(draft.document, mine, theirs, 'local').value, mine);
});

test('remote operation rebases local undo and redo without echoing the server change', async t => {
  const { session, store, sent } = open(t);
  store.update(value => { value.document.elements[0].x = 19; });
  await session.receive({ previous: 1, revision: 2, baseHash: 'one', documentHash: 'two',
    operations: [{ path: ['title'], value: server.title }] });
  assert(store.undo());
  assert.equal(store.get().title, server.title);
  assert(!session.dirty);
  assert.equal(sent.length, 0);
  assert(store.redo());
  await session.save();
  assert.equal(sent[0].expectedRevision, 2);
  assert.equal(sent[0].title, server.title);
  assert.equal(sent[0].document.elements[0].x, 19);
});

test('choice applies only to overlapping fields and preserves unsent work after reload', async t => {
  const { session, store } = open(t);
  store.update(value => { value.title = 'Máy tính'; value.document.text = 'Chào'; });
  await session.receive({ revision: 2 });
  assert.equal(session.status, 'conflict');
  const reopened = open(t, { design: server });
  reopened.session.restore(session.readRecovery());
  assert.equal(reopened.session.status, 'conflict');
  await reopened.session.resolveOverlap('remote');
  assert.equal(reopened.sent[0].title, server.title);
  assert.equal(reopened.sent[0].document.text, 'Chào');
});

test('replay after a lost ACK and a later remote revision keeps the original mutation and subsequent edits', async t => {
  const original = open(t, { request: () => { throw Object.assign(new Error(), { status: 0 }); } });
  original.store.update(value => { value.document.text = 'Đã nhận'; });
  await assert.rejects(original.session.save());
  original.store.update(value => { value.document.elements[0].x = 88; });
  const latest = { ...server, revision: 3, document: original.sent[0].document };
  const reopened = open(t, { design: latest, remote: latest, request: body => {
    if (body.expectedRevision === 2) throw Object.assign(new Error(), { code: 'REVISION_CONFLICT', status: 409 });
    return { mutationId: body.mutationId, savedRevision: body.expectedRevision + 1, documentHash: 'saved' };
  } });
  reopened.session.restore(original.session.readRecovery());
  await reopened.session.save();
  assert.deepEqual(reopened.sent[0], original.sent[0]);
  assert.equal(reopened.session.revision, 4);
  assert.equal(reopened.store.get().title, latest.title);
  assert.equal(reopened.store.get().document.elements[0].x, 88);
});
