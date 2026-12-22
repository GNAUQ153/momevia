import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setImmediate as waitForTurn } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { unzipSync, strFromU8 } from 'fflate';
import { recipientWorkbook } from '../../../src/modules/gifts/responses/recipient-workbook.mjs';
import { exportRows, mountRecipientResults } from '../../../web/js/features/gifts/recipient-results.js';
import { createGiftViews } from '../../../web/js/pages/gifts.js';
import { api } from '../../../web/js/core/api.js';
import { DesignsService } from '../../../src/modules/designs/designs.service.mjs';
import { JsonDesignRepository } from '../../../src/modules/designs/json.repository.mjs';
import { registerPublicationRoutes } from '../../../src/modules/designs/routes.mjs';
import { nameProof, rosterCandidate } from '../../../src/modules/gifts/responses/delivery.mjs';
import { GiftService } from '../../../src/modules/gifts/gifts.service.mjs';
import { registerRoutes } from '../../../src/modules/gifts/routes.mjs';
import { Router } from '../../../src/shared/http.mjs';
import { openingNameKey, rosterIssues } from '../../../web/js/shared/delivery/gift-delivery.js';
import { parseRecipientCsv, recipientRowsFromCells } from '../../../web/js/features/gifts/recipient-import.js';
import { createGiftRosterEditor } from '../../../web/js/features/canvas-editor/roster/gift-roster-editor.js';

const owner = { sub: '6f2b1d55-4d2a-4c55-9d38-0c5a9e7b3a11', role: 'sender' };
const access = { open: 'link', send: 'link', read: 'sender' };

test('CSV rows can be combined with typed names and every duplicate is flagged until fixed', () => {
  const typed = [{ name: '  Đặng   Ngọc Anh ', displayName: 'Cô Anh', password: '' }];
  const imported = recipientRowsFromCells(parseRecipientCsv('\ufeffTên mở thiệp,Tên hiển thị\r\nđặng ngọc anh,"Anh, lớp A"\r\nTrần Minh,'));
  const rows = [...typed, ...imported];
  assert.equal(openingNameKey(typed[0].name), 'DANG NGOC ANH');
  assert.equal(rows[1].displayName, 'Anh, lớp A');
  assert.deepEqual(rosterIssues(rows), ['delivery.duplicate', 'delivery.duplicate', '']);
  rows[1].name += ' A';
  assert.deepEqual(rosterIssues(rows), ['', '', '']);
  assert.deepEqual(rosterIssues([{ name: 'Đoàn Ngọc Anh' }, { name: 'Đoàn Ngọc Ánh' }]), ['', '']);
});

test('A roster saved before exact names were recorded still opens with its unique fallback', () => {
  const secret = randomBytes(32).toString('hex');
  const legacy = { openingNameHash: nameProof('Đoàn Ngọc Anh', secret) };
  assert.equal(rosterCandidate({ recipients: [legacy] }, 'Doan Ngoc Anh', secret), legacy);
});

test('Roster editor keeps existing rows and outlines imported duplicates until they are edited', async t => {
  const { window } = new JSDOM();
  const previousDocument = globalThis.document;
  globalThis.document = window.document;
  const controller = new window.AbortController();
  t.after(() => {
    controller.abort();
    window.close();
    globalThis.document = previousDocument;
  });
  const draft = { rows: [] };
  const editor = createGiftRosterEditor(draft, controller.signal);
  editor.root.hidden = false;
  window.document.body.append(editor.root);
  const add = editor.root.querySelector('[data-roster-add]');
  add.click();
  const existing = editor.root.querySelector('.gift-roster__row input');
  existing.value = 'Đặng Minh';
  existing.dispatchEvent(new window.Event('input'));
  const file = editor.root.querySelector('input[type="file"]');
  Object.defineProperty(file, 'files', { value: [new File(['Opening name,Display name\nđặng minh,Anh Minh'], 'guests.csv')] });
  file.dispatchEvent(new window.Event('change'));
  for (let index = 0; file.disabled && index < 100; index++) await waitForTurn();
  const duplicates = editor.root.querySelectorAll('.gift-roster__row.has-error');
  assert.equal(duplicates.length, 2);
  assert.equal(existing.value, 'Đặng Minh');
  assert.equal(editor.read(), null);
  const imported = duplicates[1].querySelector('input');
  imported.value = 'Đặng Minh A';
  imported.dispatchEvent(new window.Event('input'));
  add.click();
  assert.equal(editor.root.querySelectorAll('.gift-roster__row.has-error').length, 0);
  const last = editor.root.querySelector('.gift-roster__row:last-child input');
  last.value = 'Trần Lan';
  last.dispatchEvent(new window.Event('input'));
  assert.deepEqual(editor.read().map(row => row.name), ['Đặng Minh', 'Đặng Minh A', 'Trần Lan']);

  function addName(value) {
    add.click();
    const input = editor.root.querySelector('.gift-roster__row:last-child input');
    input.value = value;
    input.dispatchEvent(new window.Event('input'));
    return input;
  }
  const anh = addName('Anh');
  const anhWithAccent = addName('Ánh');
  assert.equal(editor.root.querySelectorAll('.gift-roster__row.has-error').length, 2);
  assert.equal(anh.getAttribute('aria-invalid'), 'true');
  assert.equal(anhWithAccent.getAttribute('aria-invalid'), 'true');
  assert.equal(editor.read(), null);
  anhWithAccent.value = 'Ánh 12B';
  anhWithAccent.dispatchEvent(new window.Event('input'));
  assert.equal(editor.root.querySelectorAll('.gift-roster__row.has-error').length, 0);
  assert.deepEqual(editor.read().slice(-2).map(row => row.name), ['Anh', 'Ánh 12B']);
});

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'momevia-delivery-'));
  const config = { giftTtlDays: 365, baseUrl: 'http://fixture.test', jwtSecret: randomBytes(32).toString('hex') };
  const repository = new JsonDesignRepository(path.join(dir, 'canvas.json'));
  const canvas = { repository, publication: repository, config, flags: { read: true, edit: true, publish: true }, profile: { mode: 'json', supported: true } };
  const designs = new DesignsService({ ...canvas, mediaRoot: path.join(dir, 'assets') });
  const limit = { consume: () => true, hasCapacity: () => true };
  const service = new GiftService({
    config, canvas, repliesLimit: limit, giftsRepo: { all: () => [] }, repliesRepo: { all: () => [] },
  });
  const router = new Router();
  const resolveUser = async () => owner;
  registerPublicationRoutes(router, { service: designs, resolveUser, config, writeLimit: limit });
  registerRoutes(router, { service, resolveUser, config, globalReplies: limit, unlockLimit: limit });
  const server = router.listen(0);
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(route, body) {
    const res = await fetch(base + route, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    return { status: res.status, data: await res.json() };
  }
  async function publication(displayName = '') {
    const { design } = await designs.create(owner, { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card',
      cardMode: 'invitation', mutationId: randomUUID() });
    const document = design.document;
    document.bindings.recipientName.value = displayName;
    document.bindings.senderName.value = 'Sender';
    document.bindings.message.value = 'See you soon.';
    const next = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);
    document.cardStudio.event = { date: next, time: '18:00', rsvp: true };
    await designs.save(owner, design.id, { expectedRevision: design.revision, mutationId: randomUUID(), title: 'Invitation', document });
    const saved = await designs.get(owner, design.id);
    const checked = await designs.preflight(owner, design.id, { expectedRevision: saved.revision, delivery: true });
    assert.equal(checked.canPublish, true, JSON.stringify(checked.blockers));
    return { designId: design.id, expectedRevision: saved.revision, expectedDocumentHash: checked.documentHash,
      idempotencyKey: randomUUID(), access };
  }
  return { request, publication };
}

test('Shared roster gates the snapshot with the selected recipient password and never distributes a personal URL', async t => {
  const { request, publication } = await fixture(t);
  const input = await publication();
  const publish = delivery => request('/gifts/from-design', { ...input, password: 'shared!', delivery });
  const duplicate = await publish({ mode: 'roster', rows: [{ name: 'Đặng Khanh' }, { name: 'đặng  khanh' }] });
  assert.equal(duplicate.status, 422);
  assert.equal(duplicate.data.messageKey, 'delivery.duplicate');
  const delivery = { mode: 'roster', rows: [
    { name: 'Đặng Khanh', displayName: 'Chị Khanh', password: 'private!' },
    { name: 'Trần Minh', displayName: '' },
  ] };
  const result = await publish(delivery);
  assert.equal(result.status, 201, JSON.stringify(result.data));
  assert.equal((await publish(delivery)).status, 200);
  assert.doesNotMatch(JSON.stringify(result.data), /private!|shared!|opening(?:Exact)?NameHash|privatePasswordHash/);
  const { slug } = result.data.gift;
  const route = '/gifts/' + slug;
  const gate = await request(route);
  assert.equal(gate.data.gift.nameRequired, true);
  assert.equal(gate.data.gift.documentSnapshot, undefined);
  assert.equal((await request(route + '/status')).status, 403);
  const open = (name, password) => request(route + '/roster/open', { name, password });
  assert.equal((await open('Dang Khanh', 'shared!')).status, 403);
  assert.equal((await open('Unknown', 'private!')).status, 403);
  const first = await open('  dang   khanh ', 'private!');
  assert.equal(first.status, 200);
  const personal = await request(route + '?r=' + first.data.token);
  assert.equal(personal.data.gift.documentSnapshot.bindings.recipientName.value, 'Chị Khanh');
  const second = await open('tran minh', 'shared!');
  assert.equal(second.status, 200);
  const fallback = await request(route + '?r=' + second.data.token);
  assert.equal(fallback.data.gift.recipientName, 'Trần Minh');
  for (const [receipt, status] of [[first, 'declined'], [second, 'tentative']]) {
    assert.equal((await request(route + '/rsvp?r=' + receipt.data.token, { status })).status, 200);
  }
  const { data } = await request('/gifts/mine/' + slug + '/recipients');
  assert.equal(new Set(data.recipients.map(row => row.url)).size, 1);
  assert(data.recipients.every(row => !new URL(row.url).searchParams.has('r')));
  assert.doesNotMatch(JSON.stringify(data), /privatePasswordHash|opening(?:Exact)?NameHash/);
  assert.deepEqual(data.recipients.map(row => row.status), ['replied', 'replied']);
  assert.deepEqual(data.recipients.map(row => row.openingName), [null, 'Trần Minh']);
  const sheet = rows => strFromU8(unzipSync(recipientWorkbook(rows))['xl/worksheets/sheet1.xml']);
  const immediate = sheet(exportRows(data.recipients, delivery.rows.map(row => row.name)));
  assert.match(immediate, /Tên mở thiệp.*Tên hiển thị.*Đặng Khanh.*Chị Khanh.*Trần Minh/);
  assert.doesNotMatch(immediate, /private!|shared!|danh sách gốc/);
  const reopened = sheet(data.recipients);
  assert.match(reopened, /Chị Khanh.*danh sách gốc/);
  assert.doesNotMatch(reopened, /Đặng Khanh/);
  const escaped = sheet(exportRows(data.recipients.toReversed(), ['=1+1', '<Trần & Minh>']));
  assert.match(escaped, /&lt;Trần &amp; Minh&gt;.*=1\+1/);
  assert.doesNotMatch(escaped, /<f>/);
});

test('A shared card published with replies off opens without an invitation and exposes no reply actions', async t => {
  const { request, publication } = await fixture(t);
  const result = await request('/gifts/from-design', {
    ...await publication(), access: { open: 'link', send: 'disabled', read: 'sender' }, delivery: { mode: 'single' },
  });
  assert.equal(result.status, 201);
  const gift = result.data.gift;
  assert.equal(new URL(gift.url).search, '');
  assert.equal(gift.inviteUrl, undefined);
  const route = '/gifts/' + gift.slug;
  const opened = await request(route);
  assert.equal(opened.status, 200);
  assert.deepEqual(opened.data.gift.replyPermissions, { canSend: false, canRead: false, replyAudience: 'sender', repliesDisabled: true });
  assert.equal((await request(route + '/replies')).status, 403);
});

test('Guests with different accents open their own cards and an ambiguous unaccented name opens neither', async t => {
  const { request, publication } = await fixture(t);
  const input = await publication();
  const publish = rows => request('/gifts/from-design', { ...input, delivery: { mode: 'roster', rows } });
  const conflict = await publish([{ name: 'Anh' }, { name: 'Ánh' }]);
  assert.equal(conflict.status, 422);
  assert.equal(conflict.data.messageKey, 'delivery.ambiguousName');
  const result = await publish([
    { name: 'Đoàn Ngọc Anh', displayName: 'Anh' },
    { name: 'Đoàn Ngọc Ánh', displayName: 'Ánh' },
    { name: 'Trần Minh' },
    { name: 'Anh 12A', displayName: 'Anh lớp 12A' },
    { name: 'Ánh', displayName: 'Ánh lớp 12B' },
  ]);
  assert.equal(result.status, 201, JSON.stringify(result.data));
  const route = '/gifts/' + result.data.gift.slug;
  const open = name => request(route + '/roster/open', { name });
  assert.equal((await open('Doan Ngoc Anh')).status, 403);
  for (const [supplied, shown] of [
    ['đoàn  ngọc anh', 'Anh'],
    ['ĐOÀN NGỌC ÁNH'.normalize('NFD'), 'Ánh'],
    ['Tran Minh', 'Trần Minh'],
    ['Anh 12A', 'Anh lớp 12A'],
    ['Anh', 'Ánh lớp 12B'],
  ]) {
    const opened = await open(supplied);
    assert.equal(opened.status, 200);
    const card = await request(route + '?r=' + opened.data.token);
    assert.equal(card.data.gift.recipientName, shown);
  }
});

test('A single invitation opens without a name and collects it at feedback and attendance', async t => {
  const { request, publication } = await fixture(t);
  const result = await request('/gifts/from-design', {
    ...await publication(), access: { ...access, read: 'link' }, delivery: { mode: 'single' },
  });
  assert.equal(result.status, 201, JSON.stringify(result.data));
  const route = '/gifts/' + result.data.gift.slug;
  const initial = await request(route);
  assert.equal(initial.data.gift.recipientName, '');
  assert.equal(initial.data.gift.nameRequired, undefined);
  assert.equal(initial.data.gift.rsvp.canRespond, true);
  assert.equal((await request(route + '/replies', { message: 'Thank you!' })).status, 422);
  assert.equal((await request(route + '/replies', { name: 'Minh', message: 'Thank you!' })).status, 201);
  const token = randomBytes(32).toString('base64url');
  assert.equal((await request(route + '/rsvp', { token, status: 'attending' })).status, 422);
  const attendance = await request(route + '/rsvp', { token, name: 'Minh', status: 'attending', note: 'Đi cùng mẹ' });
  assert.equal(attendance.status, 200, JSON.stringify(attendance.data));
  const ownerRoute = '/gifts/mine/' + result.data.gift.slug;
  const { data: { gift } } = await request(ownerRoute);
  assert.equal(gift.hasAttendance, true);
  assert.equal(gift.attendanceCount, 1);
  const views = createGiftViews({ state: {}, buttonLink: () => '' });
  assert.match(views.studioGifts({ items: [gift] }), /data-action="recipient-results"/);
  assert.match(views.successPage(gift), /data-recipient-results-host/);
  const results = (await request(ownerRoute + '/recipients')).data;
  assert.equal(results.recipients[0].rsvp.note, 'Đi cùng mẹ');
  assert.equal(results.recipients[0].status, 'replied');
  assert(!JSON.stringify(results).includes(token));
  const reopened = await request(route + '?r=' + token);
  assert.equal(reopened.data.gift.rsvpName, 'Minh');
  assert.equal(reopened.data.gift.recipientName, '');
  assert.equal(reopened.data.gift.rsvp.status, 'attending');
  assert.equal((await request(route)).data.gift.rsvp.status, null);
  assert.equal((await request(route + '/replies?r=' + token)).data.replies.length, 1);
  const named = await request('/gifts/from-design', { ...await publication('Quý khách'), delivery: { mode: 'single' } });
  assert.equal(named.status, 201);
  const namedCard = await request('/gifts/' + named.data.gift.slug);
  assert.equal(namedCard.data.gift.recipientName, 'Quý khách');
  assert.equal(namedCard.data.gift.nameRequired, undefined);
});

test('Attendance workbooks append the reply without changing original roster columns', () => {
  const rows = [
    { name: 'Bé Hà', openingName: 'Hà', row: 2, rsvp: { status: 'attending', partySize: 2, note: '=1+2 & <3' } },
    { name: 'Nam', openingName: null, row: 3, rsvp: null },
  ];
  const sheet = strFromU8(unzipSync(recipientWorkbook(rows))['xl/worksheets/sheet1.xml']);
  assert.match(sheet, /autoFilter ref="A1:I3"/);
  assert.match(sheet, /G2".*?Sẽ tham dự.*?H2".*?>2<.*?I2" t="inlineStr".*?=1\+2 &amp; &lt;3/);
  assert.match(sheet, /G3".*?Chưa phản hồi/);
  assert.doesNotMatch(sheet, /<f>/);
});

test('The response filter includes attendance decisions and shows an empty state for no matches', async t => {
  const { window } = new JSDOM('<div id="host"></div>');
  t.after(() => window.close());
  t.mock.method(api, 'get', async () => ({ deliveryMode: 'single', recipients: [
    { name: 'An', source: 'self', status: 'replied', rsvp: { status: 'declined', note: 'Đi công tác' } },
    { name: 'Bình', source: 'self', status: 'replied', rsvp: { status: 'tentative' } },
  ] }));
  const host = window.document.getElementById('host');
  await mountRecipientResults(host, 'test');
  const select = host.querySelector('select');
  const download = host.querySelector('a[download]');
  assert.equal(download.getAttribute('href'), '/api/gifts/gifts/mine/test/recipients.xlsx');
  select.value = 'replied';
  select.dispatchEvent(new window.Event('change'));
  assert.equal(host.querySelectorAll('.recipient-result').length, 2);
  assert.match(host.textContent, /Đi công tác/);
  const list = host.querySelector('[data-recipient-results]');
  assert.doesNotMatch(list.textContent, /Đã phản hồi|Xác nhận tham dự:/);
  assert.deepEqual([...list.querySelectorAll('[data-decision]')].map(el => el.dataset.decision), ['declined', 'tentative']);
  assert.deepEqual([...host.querySelectorAll('.recipient-totals dd')].map(el => el.textContent), ['0', '1', '1', '0']);
  select.value = 'confirmed';
  select.dispatchEvent(new window.Event('change'));
  assert.equal(host.querySelectorAll('.recipient-result').length, 0);
  assert.equal(download.hasAttribute('href'), false);
  assert.equal(download.getAttribute('aria-disabled'), 'true');
  assert.match(download.textContent, /\(0\)/);
  assert.ok(host.querySelector('[data-recipient-results] [role="status"]'));
  select.value = 'all';
  select.dispatchEvent(new window.Event('change'));
  assert.equal(download.getAttribute('aria-disabled'), 'false');
  assert.match(download.textContent, /\(2\)/);
});

test('Roster results keep Excel advice contextual and distinguish guests sharing a display name', async t => {
  const { window } = new JSDOM('<div id="host"></div>');
  t.after(() => window.close());
  const recipients = ['An', 'An', 'Hương'].map((name, i) => ({
    name, row: i + 2, source: 'list', status: 'replied', openingName: null,
  }));
  t.mock.method(api, 'get', async () => ({ deliveryMode: 'roster', recipients }));
  const host = window.document.getElementById('host');
  await mountRecipientResults(host, 'demo', ['An 1', 'An 2', 'Huong']);
  assert.equal(host.querySelector('.recipient-results__note').hidden, false, 'Warn before leaving the first export');
  await mountRecipientResults(host, 'demo');
  const note = host.querySelector('.recipient-results__note');
  assert.equal(note.hidden, true);
  const filter = host.querySelector('select');
  filter.value = 'replied';
  filter.dispatchEvent(new window.Event('change'));
  assert.equal(host.querySelectorAll('.recipient-result small').length, 2);
  assert.equal(host.querySelectorAll('.recipient-result__status').length, 0);
  const download = host.querySelector('a[download]');
  download.addEventListener('click', event => event.preventDefault());
  download.click();
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /danh sách gốc/);
});

test('Lưu cả danh sách ở đầu trang chỉ khả dụng khi còn đủ tên mở thiệp', async t => {
  const { window } = new JSDOM('<section class="success-card"><div data-roster-save hidden></div><div id="result"></div></section>');
  t.after(() => window.close());
  const recipients = ['Chị Lan', 'Em Lan'].map((name, i) => ({
    name, row: i + 2, source: 'list', status: 'created', openingName: null,
  }));
  t.mock.method(api, 'get', async () => ({ deliveryMode: 'roster', recipients }));
  const host = window.document.querySelector('#result');
  const save = window.document.querySelector('[data-roster-save]');
  await mountRecipientResults(host, 'demo', ['Lan', 'Lan2']);
  assert.equal(save.hidden, false);
  assert.match(save.querySelector('button').textContent, /Excel \(2\)/);
  assert.ok(!save.textContent.includes('Lan2'));
  await mountRecipientResults(host, 'demo');
  assert.equal(save.hidden, true);
});
