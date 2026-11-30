import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { authDestination, rememberAuthReturn, takeAuthReturn } from '../../web/js/core/auth-return.js';
import { trialPath, newGuestTrial, readGuestTrial, writeGuestTrial, clearGuestTrial, beginGuestClaim, claimPayload } from '../../web/js/features/catalog/guest-trial-store.js';
import { guestTrialTemplates, supportsGuestTrial, validTrialText } from '../../web/js/shared/guest-trial.js';
import { JsonDesignRepository } from '../../src/modules/designs/json.repository.mjs';
import { createDocument } from '../../web/js/shared/canvas/presets.js';
import { hash } from '../../src/modules/designs/document-hash.mjs';
import { serverText } from '../../src/shared/locale.mjs';
import { DesignsService } from '../../src/modules/designs/designs.service.mjs';
import { templates } from '../../src/modules/catalog/seed.mjs';
import { CatalogService, publicTemplate } from '../../src/modules/catalog/catalog.service.mjs';
import { registerDesignRoutes } from '../../src/modules/designs/routes.mjs';
import { Router } from '../../src/shared/http.mjs';
import { Readable } from 'node:stream';
import { JSDOM } from 'jsdom';
import { createCatalogViews, mountExploreGuestTrial } from '../../web/js/pages/catalog.js';
import { hasCanvasAttendance } from '../../web/js/shared/rsvp.js';

function tab() {
  const data = new Map();
  return { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

test('Explore points guests to a public trial the Designs route accepts, and hides unavailable offers', async t => {
  const records = new Map(templates.map(row => [row.id, row]));
  const catalog = new CatalogService({ all: async () => [...records.values()], get: async id => records.get(id) });
  const designs = new DesignsService({ flags: { edit: true }, catalog: { getTemplate: id => catalog.publicOne(id) } });
  const router = new Router();
  registerDesignRoutes(router, { service: designs });
  const state = { templates: await catalog.publicList(), search: '', catalogPage: 1 };
  const views = createCatalogViews({ state, templateCard: () => '', paginationMarkup: () => '' });
  const dom = new JSDOM('<main></main>');
  t.after(() => dom.window.close());
  const host = dom.window.document.querySelector('main');
  async function request(path, body) {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    Object.assign(req, { method: body ? 'POST' : 'GET', url: path, headers: { 'content-type': 'application/json' } });
    let result, status;
    await router.handle(req, { setHeader() {}, writeHead(code) { status = code; }, end(bytes) { result = JSON.parse(bytes); } });
    assert.equal(status, 200);
    return result;
  }
  async function entry() {
    host.innerHTML = views.explore();
    await mountExploreGuestTrial(host, { async get(path) {
      if (path === '/designs/health') return request('/health');
      assert.match(path, /^\/catalog\/templates\//);
      return { template: await catalog.publicOne(path.split('/').at(-1)) };
    } });
    return host.querySelector('a[href*="mode=trial"]');
  }
  const link = await entry();
  assert.ok(link, 'A guest must be able to find at least one supported trial in Explore');
  assert.match(link.textContent, /Make a Wish/);
  const href = link.getAttribute('href');
  assert.equal(href, '/create/confetti?mode=trial');
  const trial = await request('/template-trial', { templateId: new URL(href, 'https://example.test').pathname.split('/').pop() });
  assert.equal(trial.source.templateId, 'confetti');
  assert.deepEqual(Object.keys(trial.document.bindings).sort(), ['message', 'recipientName', 'senderName']);
  designs.flags.edit = false;
  assert.equal(await entry(), null);
  designs.flags.edit = true;
  const original = records.get('confetti');
  for (const changes of [{ price: 1000 }, { creatorId: 'creator' }, { status: 'draft' }]) {
    records.set('confetti', { ...original, ...changes });
    assert.equal(await entry(), null);
  }
});
const bindings = { recipientName: 'Lan', senderName: 'An', message: 'Chúc mừng!' };
const source = { kind: 'template', templateId: 'sunny-wishes', templateVersionId: randomUUID() };

test('the login return contains only the approved template; text, owners and retries stay in one tab', t => {
  const first = tab(), second = tab();
  t.after(() => { delete globalThis.location; delete globalThis.sessionStorage; });
  globalThis.location = new URL('http://localhost/'); globalThis.sessionStorage = first;
  const original = newGuestTrial(source, null, bindings);
  writeGuestTrial(first, original);
  rememberAuthReturn(trialPath(source.templateId));
  assert.equal(takeAuthReturn().path, '/create/sunny-wishes?mode=trial');
  assert.deepEqual(readGuestTrial(first), original);
  assert.equal(readGuestTrial(second), null);
  for (const route of ['/create/other?mode=trial','/create/confetti?mode=trial&recipient=Lan','/create/confetti?mode=trial#An','/design/confetti?mode=trial'])
    assert.equal(authDestination(route), null);
  const owner = randomUUID(), locked = beginGuestClaim(original, owner);
  writeGuestTrial(first, locked);
  assert.deepEqual(claimPayload(readGuestTrial(first), owner), claimPayload(locked, owner));
  assert.throws(() => claimPayload(locked, randomUUID()));
  clearGuestTrial(first, randomUUID());
  assert(readGuestTrial(first));
  clearGuestTrial(first, original.mutationId);
  assert.equal(readGuestTrial(first), null);
});

test('Duplicate Tab before confirmation saves independent text; a copy after sending replays the same operation', () => {
  const owner = randomUUID(), firstTab = tab(), duplicateTab = tab();
  writeGuestTrial(firstTab, newGuestTrial(source, null, bindings));
  writeGuestTrial(duplicateTab, readGuestTrial(firstTab));
  const edited = readGuestTrial(duplicateTab);
  edited.bindings.message = 'Edited in duplicate';
  writeGuestTrial(duplicateTab, edited);
  const first = beginGuestClaim(readGuestTrial(firstTab), owner);
  const second = beginGuestClaim(readGuestTrial(duplicateTab), owner);
  const a = claimPayload(first, owner), b = claimPayload(second, owner);
  assert.equal(a.trialId, b.trialId);
  assert.notEqual(a.mutationId, b.mutationId);
  assert.notEqual(a.trialBindings.message, b.trialBindings.message);
  writeGuestTrial(firstTab, first);
  const duplicateAfterSend = structuredClone(readGuestTrial(firstTab));
  assert.deepEqual(claimPayload(beginGuestClaim(duplicateAfterSend, owner), owner), a);
  assert.throws(() => beginGuestClaim(duplicateAfterSend, randomUUID()));
});

test('only the two free system sources accept exactly three bounded text fields', () => {
  for (const id of guestTrialTemplates) assert(supportsGuestTrial({ id, systemOwned: true, price: 0 }));
  for (const fields of [{price: 1000}, {systemOwned: false}, {versionId: randomUUID()}, {id: 'blank'}])
    assert.equal(supportsGuestTrial({ id: 'confetti', systemOwned: true, price: 0, ...fields }), false);
  for (const value of [{...bindings, image: 'local'}, { ...bindings, recipientName: 'A'.repeat(61) },
    { ...bindings, message: 'A'.repeat(1001) }, { message: '' }, { ...bindings, message: null }])
    assert(!validTrialText(value));
});

test('service preserves reviewed source, owner and text through double submit, lost ACK and withdrawal', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-guest-trial-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repository = new JsonDesignRepository(path.join(root, 'trial.json'));
  const user = { sub: randomUUID(), role: 'sender' };
  const catalogue = new Map(templates.map(row => [row.id, row]));
  const service = new DesignsService({ repository, publication: repository, mediaRoot: root, flags: { edit: true },
    catalog: { getTemplate: async id => {
      if (!catalogue.has(id)) throw Object.assign(new Error('withdrawn'), { status: 404 });
      return publicTemplate(catalogue.get(id));
    } } });
  const { source: reviewed } = await service.source({ kind: 'template', templateId: 'sunny-wishes' });
  const editable = newGuestTrial(reviewed, user.sub, bindings);
  const duplicateTab = structuredClone(editable);
  duplicateTab.bindings.message = 'Second tab';
  const trial = beginGuestClaim(editable, user.sub);
  const preview = createDocument({ template: await service.catalog.getTemplate('sunny-wishes'),
    localize: (key, params) => serverText('en', key, params) });
  trial.trialPreview = { locale: 'en', documentHash: hash(preview) };
  const input = claimPayload(trial, user.sub);
  await assert.rejects(service.create(user, { ...input, trialPreview: { ...input.trialPreview, documentHash: 'older' } }),
    { code: 'TEMPLATE_VERSION_CONFLICT' });
  await assert.rejects(service.create({ ...user, sub: randomUUID() }, input), { code: 'TRIAL_ACCOUNT_CHANGED' });
  await assert.rejects(service.create(user, { ...input, source: { ...reviewed, templateVersionId: randomUUID() } }), { code: 'TEMPLATE_VERSION_CONFLICT' });
  await assert.rejects(service.create(user, { ...input, source: { kind: 'blank' } }), { code: 'TRIAL_SOURCE_UNSUPPORTED' });
  await assert.rejects(service.create(user, { ...input, source: {kind:'template',templateId:'sunny-wishes'} }), { code: 'TRIAL_SOURCE_UNSUPPORTED' });
  const [first, second] = await Promise.all([service.create(user, input), service.create(user, input)]);
  assert.equal(first.design.id, second.design.id);
  assert.deepEqual(first.design.source, reviewed);
  assert.deepEqual(Object.fromEntries(Object.entries(first.design.document.bindings).map(([key, binding]) => [key,binding.value])), bindings);
  assert.equal(first.design.policy.kind, 'sender-basic');
  assert.equal(first.design.startingLocale, 'en');
  const independent = beginGuestClaim(duplicateTab, user.sub);
  const duplicateInput = claimPayload(independent, user.sub);
  const copy = await service.create(user, duplicateInput);
  assert.notEqual(copy.design.id, first.design.id);
  assert.equal(copy.design.document.bindings.message.value, 'Second tab');
  assert.equal((await service.create(user, duplicateInput)).design.id, copy.design.id);
  catalogue.delete('sunny-wishes');
  assert.equal((await service.create(user, input)).design.id, first.design.id);
  await assert.rejects(service.create(user, { ...input, mutationId: randomUUID() }), { status: 404 });
  await assert.rejects(service.create(user, { ...input, trialBindings: { ...bindings, message: 'changed' } }), { code: 'IDEMPOTENCY_CONFLICT' });
  assert.equal((await repository.list(user.sub)).length, 2);
});

test('a message scene keeps external RSVP and an attendance scene owns the RSVP form', () => {
  const reply = replyMode => ({ type: 'reply', props: { replyMode } });
  assert.equal(hasCanvasAttendance({elements:[reply('message')]}), false);
  assert.equal(hasCanvasAttendance({elements:[reply('message'), reply('attendance')]}), true);
  assert.equal(hasCanvasAttendance({elements:[reply(undefined)]}), false);
});
