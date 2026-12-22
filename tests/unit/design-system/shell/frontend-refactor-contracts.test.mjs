import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { api } from '../../../../web/js/core/api.js';
import { trackVisit, trialHeaders } from '../../../../web/js/features/analytics/journey.js';
import { button, trapDialog } from '../../../../web/js/features/canvas-editor/dom.js';
import { designSetUrl } from '../../../../web/js/pages/design-sets.js';

function replaceGlobal(t, name, descriptor) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, ...descriptor });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else delete globalThis[name];
  });
}

test('API and analytics share one sliding session even when sessionStorage is blocked', async t => {
  replaceGlobal(t, 'sessionStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  const timeout = 30 * 60_000;
  let now = Date.UTC(2026, 0, 1);
  t.mock.method(Date, 'now', () => now);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const headers = new Headers(options.headers);
    calls.push({ url, headers, session: headers.get('x-momevia-journey-session') });
    return Response.json({});
  });

  trackVisit();
  trackVisit();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/designs/journey');
  const first = calls.shift().session;
  assert.match(first, /^[0-9a-f-]{36}$/i);

  const trial = '11111111-1111-4111-8111-111111111111';
  now += timeout - 1;
  await api.post('/designs/designs', {}, { headers: trialHeaders(trial) });
  assert.equal(calls[0].headers.get('x-momevia-journey-trial'), trial);
  now += timeout - 1;
  await api.post('/gifts/gifts/sample/replies?r=fixture');
  await api.post('/gifts/gifts/sample/rsvp');
  trackVisit();
  assert.deepEqual(calls.map(call => call.session), [first, first, first]);
  calls.length = 0;

  await api.get('/gifts/gifts/sample/replies');
  await api.post('/gifts/gifts/sample/replies/edit');
  await api.post('/designs/designs/other');
  assert.deepEqual(calls.map(call => call.session), [null, null, null]);
  calls.length = 0;

  // The first call after expiry can be an API write, before analytics runs again.
  now += timeout;
  await api.post('/gifts/gifts/sample/rsvp?r=fixture');
  const second = calls[0].session;
  assert.ok(second && second !== first);
  trackVisit();
  trackVisit();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, '/api/designs/journey');
  assert.equal(calls[1].session, second);
});

test('Design links keep a template id in a single selectedSet parameter', () => {
  const id = 'mùa hè/1?x=2&mode=other#card';
  assert.equal(designSetUrl(id), '/design/new?selectedSet=' + encodeURIComponent(id));
});

test('Editor dialogs restore focus on cancel and dispose exactly once on abort', t => {
  const { window } = new JSDOM('<button id="opener">Open</button>');
  t.after(() => window.close());
  const { document } = window;
  replaceGlobal(t, 'document', { value: document });
  const opener = document.querySelector('#opener');
  for (const abort of [false, true]) {
    const owner = new window.AbortController();
    const lifetime = new window.AbortController();
    const dialog = document.createElement('dialog');
    const action = button('Save', 'save');
    assert.equal(action.dataset.editorAction, 'save');
    dialog.append(action);
    document.body.append(dialog);
    dialog.showModal = () => { dialog.open = true; action.focus(); };
    dialog.close = () => { dialog.open = false; };
    opener.focus();
    let closed = 0;
    const close = trapDialog(dialog, () => closed++, { signal: owner.signal, lifetime });
    assert.equal(document.activeElement, action);
    if (abort) owner.abort();
    else dialog.dispatchEvent(new window.Event('cancel', { cancelable: true }));
    assert.equal(dialog.isConnected, false);
    assert.equal(lifetime.signal.aborted, true);
    assert.equal(document.activeElement === opener, !abort);
    close();
    owner.abort();
    assert.equal(closed, 1);
  }
});
