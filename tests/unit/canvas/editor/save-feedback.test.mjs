import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveSession } from '../../../../web/js/features/canvas-editor/session.js';
import { createEditorStore } from '../../../../web/js/features/canvas-editor/store.js';
import { describeSaveFeedback } from '../../../../web/js/features/canvas-editor/save-feedback.js';

const design = () => ({
  id: 'draft-1', title: 'Một món quà', revision: 1, documentHash: 'sha256:before',
  document: { schemaVersion: 1, text: 'Thông tin riêng' },
});
function cache(blocked = false) {
  const map = new Map();
  return {
    getItem(key) { if (blocked) throw Error('denied'); return map.get(key) ?? null; },
    setItem(key, value) { if (blocked) throw Error('denied'); map.set(key, value); },
    removeItem(key) { if (blocked) throw Error('denied'); map.delete(key); },
  };
}
function sessionFor({ online = () => true, request, recoveryStorage = cache(), backup, debounceMs = 10 } = {}) {
  const initial = design();
  const store = createEditorStore(initial);
  const reports = [];
  const session = createSaveSession({
    design: initial, store, userId: 'u-1', storage: cache(), recoveryStorage, backup,
    isOnline: online, debounceMs, makeId: () => 'mutation-one',
    tabEventTarget: null, onStatus: report => reports.push(report),
    request: request || (async (url, body) => ({
      mutationId: body.mutationId, savedRevision: body.expectedRevision + 1,
      documentHash: 'sha256:saved',
    })),
  });
  return { store, session, reports };
}
test('Hết phiên: chỉ thử lại bản đang lưu và thay đổi mới nhất khi đúng chủ nháp đăng nhập lại', async () => {
  let user = null;
  const writes = [];
  const { store, session } = sessionFor({ request: async (url, body) => {
    if (url === '/auth/me') return { user };
    writes.push(structuredClone(body));
    if (!user) throw Object.assign(new Error('expired'), { status: 401 });
    return { mutationId: body.mutationId, savedRevision: body.expectedRevision + 1 };
  } });
  store.update(v => { v.title = 'Lần đầu'; });
  await assert.rejects(session.save(), { status: 401 });
  store.update(v => { v.title = 'Mới nhất'; });
  user = { id: 'u-2' };
  await assert.rejects(session.save());
  assert.equal(writes.length, 1);
  assert.equal(session.status, 'session-expired');
  assert.equal(session.readRecovery().value.title, 'Mới nhất');
  user = { id: 'u-1' };
  await Promise.all([session.save(), session.save()]);
  assert.deepEqual(writes[1], writes[0]);
  assert.equal(writes[2].title, 'Mới nhất');
  assert.equal(session.status, 'clean');
  assert.equal(session.readRecovery(), null);
  session.dispose();
});

test('Offline autosave does not issue request, preserves copy, explicit retry after reconnect', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let online = false;
  let calls = 0;
  const { store, session, reports } = sessionFor({ online: () => online, request: async (url, body) => {
    calls++;
    return { mutationId: body.mutationId, savedRevision: body.expectedRevision + 1, documentHash: 'sha256:ack' };
  } });
  store.update(value => { value.document.text = 'Bản chưa đồng bộ'; });
  t.mock.timers.tick(35);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 0);
  assert.equal(session.status, 'offline');
  assert.equal(session.recoveryPersisted, true);
  assert.equal(reports.at(-1).recoveryPersisted, true);
  assert.ok(session.readRecovery());
  online = true;
  await session.save();
  assert.equal(calls, 1);
  assert.equal(session.status, 'clean');
  assert.equal(session.recoveryPersisted, false);
  assert.ok(Number.isFinite(session.lastSavedAt));
  assert.equal(session.readRecovery(), null);
  session.dispose();
});

test('Network failure never repeatedly autosaves while typing, and explicit retry retains idempotent pending payload', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  let fail = true;
  const { store, session } = sessionFor({ request: async (url, body) => {
    calls.push(structuredClone(body));
    if (fail) throw Object.assign(Error('Network down'), { status: 0 });
    return { mutationId: body.mutationId, savedRevision: body.expectedRevision + 1, documentHash: 'sha256:ack' };
  } });
  store.update(value => { value.document.text = 'Bản đầu'; });
  await assert.rejects(session.save(), /Network down/);
  assert.equal(session.status, 'offline');
  store.update(value => { value.document.text = 'Bản tiếp theo'; });
  t.mock.timers.tick(40);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1, 'No uncontrolled repeated autosave during failure');
  assert.equal(session.status, 'offline');
  fail = false;
  await session.save();
  assert.equal(calls.length, 3, 'First replay exact pending; then save fresh edits');
  assert.deepEqual(calls[1], calls[0]);
  assert.notEqual(calls[2].document.text, calls[0].document.text);
  session.dispose();
});

test('Mất một phản hồi khi trình duyệt vẫn online sẽ tự thử lại đúng yêu cầu rồi lưu sửa đổi mới hơn', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const writes = [];
  const { session, store } = sessionFor({ request: async (path, body) => {
    writes.push(structuredClone(body));
    if (writes.length === 1) throw Object.assign(Error('offline'), { status: 0 });
    return { mutationId: body.mutationId, savedRevision: body.expectedRevision + 1 };
  } });
  try {
    store.update(value => { value.title = 'Đang gửi'; });
    await assert.rejects(session.save());
    store.update(value => { value.title = 'Chỉnh tiếp'; });
    t.mock.timers.tick(4999);
    assert.equal(writes.length, 1);
    t.mock.timers.tick(1);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(writes.length, 3);
    assert.deepEqual(writes[0], writes[1]);
    assert.equal(writes[2].title, 'Chỉnh tiếp');
    assert.equal(session.status, 'clean');
  } finally { session.dispose(); }
});

test('Thử lại tối đa ba lần sau 5, 15, 30 giây dù tiếp tục sửa, vẫn giữ bản cục bộ', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let writes = 0;
  const { session, store } = sessionFor({ request: async () => {
    writes++;
    throw Object.assign(Error('offline'), { status: 0 });
  } });
  try {
    store.update(value => { value.title = 'Bản đầu'; });
    await assert.rejects(session.save());
    for (const delay of [5000, 15000, 30000]) {
      const before = writes;
      store.update(value => { value.title = 'Bản ' + before; });
      t.mock.timers.tick(delay - 1);
      assert.equal(writes, before);
      t.mock.timers.tick(1);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(writes, before + 1);
    }
    t.mock.timers.tick(60000);
    assert.equal(writes, 4);
    assert.equal(session.readRecovery().value.title, 'Bản 3');
    assert.equal(session.status, 'offline');
  } finally { session.dispose(); }
});

test('Không tự gửi lại khi hết phiên, xung đột, bị giới hạn, mất mạng hẳn hoặc đã rời trang', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const [status, leave] of [[401], [409], [429], [0], [0, true]]) {
    let writes = 0, online = true;
    const { session, store } = sessionFor({ online: () => online, request: async () => {
      writes++;
      throw Object.assign(Error('failed'), { status });
    } });
    store.update(value => { value.title = 'Chưa gửi'; });
    await assert.rejects(session.save());
    if (leave) session.dispose({ discard: true });
    else if (status === 0) online = false;
    t.mock.timers.tick(60000);
    assert.equal(writes, 1);
    session.dispose({ discard: true });
  }
});

test('Bản dự phòng chậm không thể thay đổi trạng thái sau khi máy chủ xác nhận', async () => {
  const gate = Promise.withResolvers();
  let cleared = 0;
  const backup = { write: () => gate.promise, clear() { cleared++; } };
  const { store, session, reports } = sessionFor({ recoveryStorage: cache(true), backup });
  store.update(value => { value.title = 'Lưu trước'; });
  assert.equal(session.recoveryPersisted, false);
  await session.save();
  const count = reports.length;
  gate.resolve(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(cleared, 1);
  assert.equal(session.status, 'clean');
  assert.equal(session.recoveryPersisted, false);
  assert.equal(reports.length, count);
  session.dispose();
});

test('Chỉ phục hồi bản mới nhất đúng tài khoản và đúng thiết kế từ kho dự phòng', async () => {
  const recoveryStorage = cache();
  const backup = { async read() { return this.item; }, clear() {} };
  const { store, session } = sessionFor({ recoveryStorage, backup, online: () => false });
  store.update(value => { value.title = 'Bản cũ'; });
  const local = session.readRecovery();
  const latest = { ...local, savedAt: local.savedAt + 1, value: { ...local.value, title: 'Bản mới' } };
  backup.item = latest;
  assert.equal((await session.loadRecovery()).value.title, 'Bản mới');
  for (const invalid of [{ ownerId: 'u-2' }, { designId: 'draft-2' }, { savedAt: local.savedAt - 1 }, { schemaVersion: 9 }]) {
    backup.item = { ...latest, ...invalid };
    assert.deepEqual(await session.loadRecovery(), local);
  }
  session.dispose();
});

test('Hoàn tác về đúng nội dung đã lưu sẽ bỏ bản tạm nếu chưa gửi gì', () => {
  const { store, session } = sessionFor({ online: () => false });
  store.update(value => { value.title = 'Sửa khi mất mạng'; });
  assert.equal(session.status, 'offline');
  store.undo();
  assert.equal(session.readRecovery(), null);
  assert.equal(session.status, 'clean');
  assert.equal(session.dirty, false);
  session.dispose();
});

test('Blocked local storage does not falsely claim an offline backup exists', async () => {
  const { store, session, reports } = sessionFor({
    online: () => false, recoveryStorage: cache(true),
  });
  store.update(value => { value.document.text = 'Riêng tư'; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(session.recoveryPersisted, false);
  assert.equal(reports.at(-1).recoveryUnavailable, true);
  assert.equal(reports.at(-1).recoveryPersisted, false);
  assert.match(describeSaveFeedback(reports.at(-1)).detail, /Tránh đóng tab/);
  session.dispose();
});

test('Vietnamese UI distinguishes confirmed server ACK from unsynced local work', () => {
  const saved = describeSaveFeedback({ status: 'clean', revision: 12, lastSavedAt: Date.UTC(2026, 10, 20) });
  assert.match(saved.label, /Đã lưu trên máy chủ.*r12/);
  assert.match(saved.detail, /Lần lưu được xác nhận/);
  for (const status of ['offline', 'error', 'conflict', 'session-expired']) {
    const pending = describeSaveFeedback({ status, recoveryPersisted: true });
    assert.match(pending.detail, /bản nháp tạm/);
    assert.doesNotMatch(pending.label, /Đã lưu trên máy chủ/);
  }
  assert.equal(describeSaveFeedback({ status: 'saving' }).tone, 'saving');
});
