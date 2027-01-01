import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorStore } from '../../../../web/js/features/canvas-editor/store.js';
import { createSaveSession } from '../../../../web/js/features/canvas-editor/session.js';

function open(t, rejectFirst) {
  const design = { id: 'sample', revision: 2, title: 'Initial', document: { text: 'Hello' } };
  const store = createEditorStore(design);
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const requests = [];
  const session = createSaveSession({
    design, store, userId: 'owner', storage, debounceMs: 10,
    request: async (path, body) => {
      requests.push(body);
      if (requests.length === 1) await rejectFirst();
      return { mutationId: body.mutationId, savedRevision: body.expectedRevision + 1, documentHash: 'saved' };
    },
  });
  t.after(() => session.dispose());
  const rename = title => store.update(row => { row.title = title; }, 'Rename', { merge: 'title' });
  return { session, store, requests, rename };
}

test('A definitive 422 preserves recovery but the correction gets a new mutation', async t => {
  const { session, requests, rename } = open(t, () => { throw Object.assign(Error('invalid'), { status: 422 }); });
  rename('Rejected');
  await assert.rejects(session.save(), { status: 422 });
  assert.equal(session.readRecovery().value.title, 'Rejected');
  assert.equal(session.readRecovery().pending, null);
  rename('Corrected');
  assert.equal(session.status, 'dirty');
  await session.save();
  assert.deepEqual(requests.map(item => item.title), ['Rejected', 'Corrected']);
  assert.notEqual(requests[0].mutationId, requests[1].mutationId);
  assert.equal(requests[1].expectedRevision, 2);
  assert.equal(session.readRecovery(), null);
});

test('A correction made in flight autosaves after the rejected snapshot', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const gate = Promise.withResolvers();
  const { session, requests, rename } = open(t, () => gate.promise);
  rename('Rejected');
  const first = session.save();
  rename('Corrected');
  gate.reject(Object.assign(Error('invalid'), { status: 422 }));
  await assert.rejects(first, { status: 422 });
  t.mock.timers.tick(20);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requests.map(item => item.title), ['Rejected', 'Corrected']);
  assert.equal(session.status, 'clean');
});

test('A server failure with uncertain outcome still replays the original mutation before edits', async t => {
  const { session, requests, rename } = open(t, () => { throw Object.assign(Error('unavailable'), { status: 503 }); });
  rename('First');
  await assert.rejects(session.save(), { status: 503 });
  rename('Second');
  await session.save();
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(requests[2].title, 'Second');
  assert.equal(requests[2].expectedRevision, 3);
});

test('A rejected draft can recover and save its corrected contents after reload', async t => {
  const first = open(t, () => { throw Object.assign(Error('validation'), { status: 422 }); });
  first.rename('Rejected');
  await assert.rejects(first.session.save(), { status: 422 });
  first.rename('Recovered');
  const recovery = first.session.readRecovery();
  first.session.dispose();
  const reopened = open(t, () => {});
  reopened.session.restore(recovery);
  assert.equal(reopened.store.get().title, 'Recovered');
  await reopened.session.save();
  assert.deepEqual(reopened.requests.map(row => row.title), ['Recovered']);
  assert.equal(reopened.session.status, 'clean');
});

test('Undo during a definitive rejection keeps the confirmed server value and clears stale recovery', async t => {
  const gate = Promise.withResolvers();
  const { session, requests, store, rename } = open(t, () => gate.promise);
  rename('Rejected');
  const first = session.save();
  store.undo();
  gate.reject(Object.assign(Error('validation'), { status: 422 }));
  await assert.rejects(first, { status: 422 });
  assert.equal(store.get().title, 'Initial');
  assert.equal(session.dirty, false);
  assert.equal(session.status, 'clean');
  assert.equal(session.readRecovery(), null);
  assert.equal(requests.length, 1);
});
