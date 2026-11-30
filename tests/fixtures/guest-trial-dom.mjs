// Isolated DOM fixture. Use the jsdom installation supplied with Fabric.
// Requests and navigation stay in process. No HTTP listener or live account.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { createDocument } from '../../web/js/shared/canvas/presets.js';
import { mountGuestTrialPage } from '../../web/js/features/catalog/guest-trial-page.js';
import { readGuestTrial } from '../../web/js/features/catalog/guest-trial-store.js';
import { takeAuthReturn } from '../../web/js/core/auth-return.js';
import { mountRsvp } from '../../web/js/features/gifts/rsvp.js';

const dom = new JSDOM('<main></main>', { url: 'http://localhost:4110/create/confetti?mode=trial', pretendToBeVisual: true });
const window = dom.window;
for (const key of ['window', 'document', 'location', 'sessionStorage', 'localStorage', 'getComputedStyle',
  'requestAnimationFrame', 'cancelAnimationFrame', 'Node', 'HTMLElement', 'AbortController', 'AbortSignal', 'Event',
  'addEventListener', 'removeEventListener']) {
  const value = window[key];
  globalThis[key] = typeof value === 'function' && /^[a-z]/.test(key) ? value.bind(window) : value;
}
globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
globalThis.fetch = async () => ({ ok: true });

const owner = { id: crypto.randomUUID(), email: 'qa@example.test' };
const other = { id: crypto.randomUUID(), email: 'other@example.test' };
const source = { kind: 'template', templateId: 'confetti', templateVersionId: crypto.randomUUID() };
const documentModel = createDocument({ template: { id: source.templateId } });
const requests = [], destinations = [];
let accept = true, loseAck = true, page;
window.confirm = () => accept;
const api = {
  async post(path, body) {
    if (path === '/designs/template-trial') {
      return { document: structuredClone(documentModel), source, trialPreview: { locale: 'vi', documentHash: 'fixture' } };
    }
    assert.equal(path, '/designs/designs');
    requests.push(structuredClone(body));
    if (loseAck) throw Object.assign(new Error('offline'), { status: 0 });
    return { design: { id: 'saved' } };
  },
};
const host = window.document.querySelector('main');
async function open(user) {
  page?.dispose();
  page = mountGuestTrialPage(host, { templateId: source.templateId, user, api, navigate: path => destinations.push(path) });
  await delay(0);
}
function click(selector) {
  const control = host.querySelector(selector);
  assert(control, host.textContent);
  control.click();
}

try {
  await open(null);
  assert.equal(host.querySelectorAll('[data-trial-binding]').length, 3);
  assert(host.querySelector('.gift-runtime'), host.textContent);
  const scenes = host.querySelector('.gift-runtime-scene-select');
  scenes.value = 'scene-surprise';
  scenes.dispatchEvent(new Event('change', { bubbles: true }));
  const markers = { recipientName: 'QA-R7', senderName: 'QA-S7', message: 'QA-M7' };
  for (const [key, value] of Object.entries(markers)) {
    const field = host.querySelector(`[data-trial-binding=${key}]`);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  await delay(220);
  assert.equal(host.querySelector('.gift-runtime-scene-select'), scenes, 'Typing should keep the mounted preview');
  assert.equal(scenes.value, 'scene-surprise');
  const stage = host.querySelector('.gift-runtime-stage');
  assert(Object.values(markers).every(value => stage.textContent.includes(value)), 'All trial fields should render in the selected scene');
  const input = host.querySelector('[data-trial-binding=message]');
  click('.guest-trial-actions .btn--dark');
  assert.equal(destinations.pop(), '/login');
  assert.equal(takeAuthReturn().path, '/create/confetti?mode=trial');

  await open(owner);
  assert.equal(host.querySelector('[data-trial-binding=message]').value, input.value);
  accept = false;
  click('.guest-trial-actions .btn--dark');
  assert.equal(requests.length, 0);
  accept = true;
  click('.guest-trial-actions .btn--dark');
  await delay(0);
  assert.equal(requests.length, 1);
  assert(readGuestTrial(sessionStorage).pending);
  assert.equal(host.querySelector('[role=status]').textContent, 'offline');

  await open(other);
  assert.equal(host.querySelectorAll('[data-trial-binding], button').length, 0);
  await open(owner);
  loseAck = false;
  click('button');
  await delay(0);
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(destinations.pop(), '/design/saved?mode=quick');
  assert.equal(readGuestTrial(sessionStorage), null);
  page.dispose();

  const lifetime = new AbortController();
  let attempts = 0;
  const realNow = Date.now;
  const start = Date.now();
  // Cross the deadline at the next scheduled check, independent of CPU speed.
  let now = start;
  Date.now = () => now;
  try {
    mountRsvp(host, { status: null, canRespond: true }, {
      signal: lifetime.signal, eventAt: new Date(start + 100).toISOString(), onClosed() {},
      submit: async status => {
        if (++attempts === 1) throw new Error('offline');
        return { status, canRespond: true };
      },
    });
    const form = host.querySelector('form');
    const select = form.elements.status;
    select.value = 'attending';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await delay(0);
    assert(!select.disabled);
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await delay(0);
    assert.equal(attempts, 2);
    now = start + 101;
    await delay(125);
    assert(select.disabled && host.querySelector('button').disabled);
  } finally {
    Date.now = realNow;
    lifetime.abort();
  }
  console.log('PASS isolated DOM guest editing, account confirmation, lost ACK retry, wrong-account lock and RSVP cutoff.');
} finally {
  page?.dispose();
  window.close();
}
