import test from 'node:test';
import assert from 'node:assert/strict';
import { createActionDispatcher } from '../../web/js/app/action-dispatcher.js';
import { createShellActions } from '../../web/js/app/shell-actions.js';
import { createStudioActions } from '../../web/js/app/studio-actions.js';

const element = (dataset = {}) => ({ dataset, isConnected: true, disabled: false });
// Khóa danh sách action cũ; không để mất alias hoặc đăng ký trùng khi tách module.
test('Các action hiện hữu có đúng một handler', () => {
  const expected = `report-content claim-report resolve-report login register support demo-mode toggle-password close-modal account-menu toggle-menu logout correct-event download-cover archive-design revoke-gift delete-selected-drafts renew-gift archive-gift restore-gift-list recipient-results gift-inbox duplicate-design copy-link share-gift qr`.split(' ');
  const groups = [createShellActions({}), createStudioActions({})];
  expected.push('toggle-color-mode');
  expected.push('restore-design', 'purge-design', 'purge-selected-drafts', 'card-plan-addon', 'edit-published-gift', 'social-share');
  assert.deepEqual(groups.flatMap(group => group.flatMap(([names]) => names)).sort(), expected.sort());
  assert.doesNotThrow(() => createActionDispatcher(...groups));
});

test('Dispatcher giữ alias, giá trị trả về và lỗi handler; action lạ không có tác dụng', async () => {
  const trigger = element();
  const failure = new Error('offline');
  const dispatch = createActionDispatcher([
    [['open', 'reveal'], async (name, el) => { assert.equal(el, trigger); return name; }],
    [['failure'], async () => { throw failure; }],
  ]);
  assert.equal(await dispatch('open', trigger), 'open');
  assert.equal(await dispatch('reveal', trigger), 'reveal');
  assert.equal(await dispatch('constructor', trigger), undefined);
  assert.equal(await dispatch('__proto__', trigger), undefined);
  await assert.rejects(dispatch('failure', trigger), error => error === failure);
  assert.throws(() => createActionDispatcher([[['a'], () => {}]], [[['a'], () => {}]]), /Duplicate action/);
});

test('Logout giữ beforeLeave và đọc route controller hiện hành', async () => {
  const calls = [];
  let controller = { beforeLeave: () => false, dispose: () => calls.push('unexpected') };
  const dispatch = createActionDispatcher(createShellActions({
    getRouteController: () => controller, clearRouteController: () => { controller = null; calls.push('clear'); },
    api: { post: async path => calls.push(path) }, setUser: user => calls.push(user),
    toast: () => {}, navigate: path => calls.push(path),
  }));
  await dispatch('logout', element());
  assert.deepEqual(calls, []);
  controller = { beforeLeave: () => true, dispose: () => calls.push('dispose') };
  await dispatch('logout', element());
  assert.deepEqual(calls, ['dispose', 'clear', '/auth/logout', null, '/']);
});
