import test from 'node:test';
import assert from 'node:assert/strict';
import { createActionDispatcher } from '../../web/js/app/action-dispatcher.js';
import { createFinanceActions } from '../../web/js/app/finance-actions.js';
import { createShellActions } from '../../web/js/app/shell-actions.js';
import { createStudioActions } from '../../web/js/app/studio-actions.js';

const element = (dataset = {}) => ({ dataset, isConnected: true, disabled: false });
// Khóa danh sách action cũ; không để mất alias hoặc đăng ký trùng khi tách module.
test('Các action hiện hữu có đúng một handler', () => {
  const expected = `admin-finance-export admin-refund-next admin-refund-prev admin-refund-move admin-refund-history admin-payment-refresh admin-payment-audit retry-admin-queues report-content claim-report resolve-report login register support demo-mode toggle-password close-modal account-menu toggle-menu logout correct-event download-cover archive-design revoke-gift delete-selected-drafts renew-gift archive-gift restore-gift-list recipient-results gift-inbox duplicate-design copy-link share-gift qr`.split(' ');
  const groups = [createFinanceActions({}), createShellActions({}), createStudioActions({})];
  expected.push('restore-design', 'purge-design', 'purge-selected-drafts', 'card-plan-addon', 'edit-published-gift', 'studio-receipt');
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

test('Finance export đọc role hiện tại và chỉ gọi endpoint đúng phạm vi', async () => {
  const state = { user: { role: 'sender' } };
  const calls = [];
  const files = [];
  const report = { records: [{}] };
  const dispatch = createActionDispatcher(createFinanceActions({
    state, api: { get: async path => { calls.push(path); return { audit: report }; } },
    adminExceptionsCsv: value => { assert.equal(value, report); return 'csv'; },
    exportFileName: kind => `${kind}.csv`, downloadCsvFile: (...args) => files.push(args),
  }));
  const trigger = element({ creatorId: 'other' });
  await dispatch('admin-finance-export', trigger);
  assert.deepEqual(calls, []);
  state.user = { role: 'admin' };
  await dispatch('admin-finance-export', trigger);
  assert.deepEqual(calls, ['/checkout/payments/admin/finance/exceptions?limit=100']);
  assert.deepEqual(files, [['admin-exceptions.csv', 'csv']]);
  assert.equal(trigger.disabled, false);
});

test('Phân trang refund lấy cursor mới, không giữ snapshot lúc đăng ký', async () => {
  let queue = { index: 0, cursors: [null], nextCursor: null };
  const calls = [];
  const dispatch = createActionDispatcher(createFinanceActions({
    state: { user: { role: 'admin' } }, getRefundQueue: () => queue,
    loadAdminRefundQueue: async args => calls.push(args),
  }));
  await dispatch('admin-refund-next', element());
  queue = { index: 1, cursors: [null, 'current'], nextCursor: 'next' };
  await dispatch('admin-refund-next', element());
  await dispatch('admin-refund-prev', element());
  assert.deepEqual(calls, [{ index: 2, cursor: 'next' }, { index: 0, cursor: null }]);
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
