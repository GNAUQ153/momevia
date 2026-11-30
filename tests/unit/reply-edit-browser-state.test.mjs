import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { createRecipientReplies } from '../../web/js/features/gifts/recipient-replies.js';
import { createReplyAuthorStore, forgetSelfReplyContext, readSelfReplyContext, replyScope } from '../../web/js/features/gifts/reply-author-store.js';
import { openRecipientGate } from '../../web/js/features/gifts/recipient-gate.js';

function storage() {
  const items = new Map();
  return { get length() { return items.size; }, key: index => [...items.keys()][index] ?? null,
    getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key), clear: () => items.clear() };
}

function installGlobals(t, globals) {
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
}

const replyInput = { name: 'QA-R', message: 'QA-M' };
const token = () => randomBytes(32).toString('base64url');
const readValues = storage => Array.from({ length: storage.length }, (_, index) => storage.getItem(storage.key(index)));
const author = { editableUntil: new Date(Date.now() + 60_000).toISOString(), revision: 0, canEdit: true };
function apiReply(input = replyInput, metadata = author) {
  return { reply: { id: randomUUID(), ...input, createdAt: new Date().toISOString() }, author: metadata };
}

test('the browser persists one independent key per reply before sending, recovers a lost ACK and keeps it scoped to the receiving link', async t => {
  const localStorage = storage(), sessionStorage = storage();
  installGlobals(t, { localStorage, sessionStorage });
  const giftId = randomUUID(), receiptId = randomUUID(), otherReceiptId = randomUUID();
  const slug = 'synthetic-card', endpoint = '/gifts/gifts/' + slug;
  const firstReply = apiReply(), pending = [];
  let acknowledgmentsLost = true;
  const api = { async post(url, body) {
    if (url.includes('/author')) {
      assert(url.startsWith(endpoint + '/replies/author?r='));
      assert(!url.includes(body.editKey), 'Requests keep the key in the body');
      return firstReply;
    }
    pending.push(body);
    const { editKey, intentId } = body;
    const persisted = createReplyAuthorStore(replyScope(giftId, receiptId)).editKeyFor(intentId);
    assert(persisted === editKey, 'Key must be persisted before each POST');
    assert(Buffer.from(editKey, 'base64url').length === 32 && editKey !== intentId);
    if (acknowledgmentsLost) throw Object.assign(new Error('Fixture ACK lost'), { status: 0 });
    return firstReply;
  } };
  const args = { api, endpoint, slug, giftId, receiptId, query: '?r=' + token() };
  const access = createRecipientReplies(args);
  await assert.rejects(access.send(replyInput), { status: 0 });
  const reopened = createRecipientReplies(args);
  assert(reopened.author.hasProof());
  assert(!createRecipientReplies({ ...args, receiptId: otherReceiptId }).author.hasProof());
  assert(!readValues(localStorage).concat(readValues(sessionStorage)).some(value =>
    value.includes(replyInput.name) || value.includes(replyInput.message)));
  acknowledgmentsLost = false;
  const clonedSession = [...Array(sessionStorage.length).keys()].map(index => {
    const key = sessionStorage.key(index);
    return [key, sessionStorage.getItem(key)];
  });
  const freshTab = await import('../../web/js/features/gifts/reply-intent.js?fresh-tab');
  sessionStorage.clear();
  const authorStore = createReplyAuthorStore(replyScope(giftId, receiptId));
  await freshTab.submitReplyIntent(replyScope(slug, receiptId), replyInput, body => api.post(endpoint + '/replies', body), { authorStore });
  assert(pending[0].intentId === pending[1].intentId && pending[0].editKey === pending[1].editKey);
  // A clone that retained the in-flight tab state must observe the shared confirmation before a new send.
  for (const [key, value] of clonedSession) sessionStorage.setItem(key, value);
  const duplicatedTab = await import('../../web/js/features/gifts/reply-intent.js?duplicated-tab');
  await duplicatedTab.submitReplyIntent(replyScope(slug, receiptId), replyInput, body => api.post(endpoint + '/replies', body), { authorStore });
  assert(pending[1].intentId !== pending[2].intentId && pending[1].editKey !== pending[2].editKey);
  assert.equal(createReplyAuthorStore(replyScope(giftId, receiptId)).proofs().length, 2);
});

test('storage unavailable or an older server preserves ordinary first send, and definite conflict lets the user choose a new send', async t => {
  const localStorage = storage(), sessionStorage = storage();
  installGlobals(t, { localStorage, sessionStorage });
  const originalSet = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('Storage disabled'); };
  const calls = [];
  const oldReply = { reply: apiReply().reply };
  let fail;
  const api = { async post(_path, body) { calls.push(body); if (fail) throw fail; return oldReply; } };
  const access = createRecipientReplies({ api, endpoint: '/gifts/gifts/fixture', query: '', slug: 'fixture', giftId: randomUUID() });
  assert((await access.send(replyInput)) === oldReply);
  assert(!Object.hasOwn(calls[0], 'editKey') && !access.author.hasProof());
  localStorage.setItem = originalSet;
  assert((await access.send(replyInput)) === oldReply);
  assert(Object.hasOwn(calls[1], 'editKey'), 'Old server can ignore an optional key');
  assert(!access.author.hasProof(), 'An ordinary ACK must not leave an ungranted key');

  fail = Object.assign(new Error('ACK lost'), { status: 0 });
  await assert.rejects(access.send(replyInput), { status: 0 });
  localStorage.clear();
  fail = Object.assign(new Error('Conflict'), { status: 409, translation: { key: 'errors.gift.replyConflict' } });
  await assert.rejects(access.send(replyInput), error => error.status === 409 && error.translation?.key === 'gift.reply.ownSendConflict');
  assert(calls[2].intentId === calls[3].intentId, 'Retry is unchanged until an authoritative conflict');
  fail = undefined;
  await access.send(replyInput);
  assert(calls[4].intentId !== calls[3].intentId);
});

function openDom(t) {
  const dom = new JSDOM('<main></main>', { url: 'http://localhost/' });
  const { window } = dom;
  installGlobals(t, { document: window.document, window, AbortController: window.AbortController,
    localStorage: storage(), sessionStorage: storage() });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')); };
  t.after(() => dom.window.close());
  return window;
}

test('ordinary ACKs show guidance, discard only the ungranted key and avoid an empty self recovery link', async t => {
  const window = openDom(t);
  const host = window.document.querySelector('main');
  const slug = 'ordinary-self', giftId = randomUUID(), receiptId = randomUUID(), selfReceipt = token();
  const endpoint = '/gifts/gifts/' + slug;
  let supported = false;
  const api = { async post() { return supported ? apiReply() : { reply: apiReply().reply }; } };
  const access = createRecipientReplies({ api, endpoint, query: '?r=' + selfReceipt, slug, giftId, receiptId, selfReceipt });
  const lifetime = new window.AbortController();
  access.author.mount(host, { signal: lifetime.signal });
  const status = host.querySelector('.own-replies-unavailable');
  assert.equal(status.textContent, '');
  await access.send(replyInput);
  assert(status.textContent.length > 0 && !access.author.hasProof());
  assert.equal(readSelfReplyContext(slug), null);

  supported = true;
  await access.send(replyInput);
  const store = createReplyAuthorStore(replyScope(giftId, receiptId));
  const prior = store.proofs()[0];
  assert(prior && readSelfReplyContext(slug) && !status.textContent);
  supported = false;
  await access.send(replyInput);
  const [kept] = store.proofs();
  assert(store.proofs().length === 1 && prior.intentId === kept.intentId && prior.editKey === kept.editKey);
  assert(readSelfReplyContext(slug) && status.textContent.length > 0);
  lifetime.abort();
});

test('a reopened dialog reads only proven replies, saves with the revision, and shows read-only replies beyond the limit', async t => {
  const window = openDom(t);
  const host = window.document.querySelector('main');
  const slug = 'test-authored', endpoint = '/gifts/gifts/' + slug, giftId = randomUUID(), receiptId = randomUUID();
  const first = apiReply(), expired = apiReply(replyInput, { ...author, canEdit: false });
  const lookup = new Map();
  let savedRevision, watchNotified = false;
  const api = { async post(path, body) {
    assert(!path.includes(body.editKey), 'The private key must stay outside the URL');
    if (path.endsWith('/author?r=fixture')) return lookup.get(body.intentId);
    assert(path.endsWith('/edit?r=fixture'));
    savedRevision = body.expectedRevision;
    const expected = createReplyAuthorStore(replyScope(giftId, receiptId)).proofs()[0].editKey;
    assert(expected === body.editKey);
    return { reply: { ...first.reply, message: body.message }, author: { ...author, revision: 1 } };
  } };
  const store = createReplyAuthorStore(replyScope(giftId, receiptId));
  for (const item of [first, expired]) {
    const intent = randomUUID();
    await store.remember(intent, JSON.stringify([replyInput.name, replyInput.message]));
    lookup.set(intent, item);
  }
  const access = createRecipientReplies({ api, endpoint, query: '?r=fixture', slug, giftId, receiptId });
  const lifetime = new window.AbortController();
  access.onEdit(() => { watchNotified = true; }, lifetime.signal);
  access.author.mount(host, { signal: lifetime.signal });
  const launch = host.querySelector('[data-own-replies-launch]');
  launch.click();
  await tick();
  let dialog = window.document.querySelector('[data-own-replies-dialog]');
  assert.equal(dialog.querySelectorAll('[data-own-reply-card]').length, 2);
  assert.equal(await store.findPending(JSON.stringify([replyInput.name, replyInput.message])), null);
  assert.equal(dialog.querySelectorAll('[data-own-reply-edit]').length, 1);
  dialog.querySelector('[data-own-reply-edit]').click();
  const field = dialog.querySelector('textarea[name=message]');
  field.value = 'QA-U';
  field.closest('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  await tick();
  assert.equal(savedRevision, 0);
  assert(watchNotified && [...dialog.querySelectorAll('.own-reply-message')].some(node => node.textContent === field.value));
  dialog.close();
  assert.equal(window.document.activeElement, launch);
  globalThis.localStorage.clear();
  launch.click();
  await tick();
  dialog = window.document.querySelector('[data-own-replies-dialog]');
  assert.equal(dialog.querySelectorAll('[data-own-reply-card]').length, 0);
  lifetime.abort();
  assert.equal(window.document.querySelector('[data-own-replies-dialog]'), null);
});

test('closing the self tab retains explicit own-reply recovery without silently reopening that identity', async t => {
  const window = openDom(t);
  const id = randomUUID();
  const giftId = id.slice(0, 14) + '8' + id.slice(15);
  const slug = 'fixture-self', receiptId = randomUUID(), selfReceipt = token();
  const endpoint = '/gifts/gifts/' + slug;
  let registrations = 0;
  const api = { async post(path) { if (path.endsWith('/recipient')) registrations++; return apiReply(); } };
  const access = createRecipientReplies({ api, endpoint, query: '?r=' + selfReceipt, slug, giftId, receiptId, selfReceipt });
  await access.send(replyInput);
  globalThis.sessionStorage.clear();
  const saved = readSelfReplyContext(slug);
  assert(saved?.giftId === giftId && saved.receiptToken === selfReceipt);
  const lifetime = new window.AbortController();
  const host = window.document.querySelector('main');
  const gate = openRecipientGate(host, { slug, endpoint: endpoint + '/recipient', api, signal: lifetime.signal,
    mountOwn: target => access.author.mount(target, { signal: lifetime.signal }) });
  assert.equal(registrations, 0);
  assert.equal(host.querySelector('[name=cardName]').value, '');
  host.querySelector('[name=cardName]').value = 'QA-New';
  host.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  const currentReceipt = await gate;
  assert(currentReceipt !== selfReceipt);
  assert.equal(registrations, 1);
  assert.equal(readSelfReplyContext(slug), null);
  forgetSelfReplyContext(slug);
  lifetime.abort();
});
