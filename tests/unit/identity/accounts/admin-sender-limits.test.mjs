import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import { Router } from '../../../../src/shared/http.mjs';
import { createAdminAudit } from '../../../../src/modules/admin-audit/index.mjs';
import { CardPlanService, JsonCardPlanStore } from '../../../../src/modules/card-plans/index.mjs';
import { DesignsService } from '../../../../src/modules/designs/designs.service.mjs';
import { JsonDesignRepository } from '../../../../src/modules/designs/json.repository.mjs';
import { createCardInbox } from '../../../../src/modules/gifts/responses/card-inbox.mjs';
import { createStudioCatalog, registerStudioCatalogRoutes } from '../../../../src/modules/studio-catalog/index.mjs';
import { closeCreateDialog, mountCreateDialog, openCreateDialog, templateHref, templateRedirect } from '../../../../web/js/ui/create-dialog.js';
import { createStudioViews } from '../../../../web/js/features/studio/studio-views.js';
import { CARD_PLAN_DEFAULTS } from '../../../../web/js/shared/card-plan.js';

const id = '0d6c9a8e-2b0f-4a3b-8f41-1e2f3a4b5c6d';
const sender = { sub: id, role: 'sender' };
const admin = { sub: id, role: 'admin' };

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'momevia-admin-limits-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const repository = new JsonDesignRepository(path.join(dir, 'drafts.json'));
  const designs = new DesignsService({ repository, publication: repository,
    config: { giftTtlDays: 2, baseUrl: 'http://fixture.test' }, flags: { read: true, edit: true, publish: true },
    profile: { supported: true, mode: 'json' }, mediaRoot: path.join(dir, 'assets') });
  const plans = new CardPlanService({ store: new JsonCardPlanStore(path.join(dir, 'plans.json')), designs,
    env: { NODE_ENV: 'test', CARD_PLAN_DEMO_PAYMENT: 'true' }, payOsBudget: { run: work => work(), backoff: async () => {} },
    findDesign: async key => repository.read().designs[key] ?? null });
  designs.cardPlans = plans;
  t.after(() => plans.close());
  const catalog = createStudioCatalog({ filepath: path.join(dir, 'catalog.json'), mediaRoot: path.join(dir, 'media'),
    adminAudit: createAdminAudit({ filepath: path.join(dir, 'audit.json') }) });
  return { designs, plans, catalog };
}

async function readyDraft(designs) {
  const { design } = await designs.create(sender, { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card',
    cardMode: 'greeting', mutationId: randomUUID() });
  for (const [key, value] of [['recipientName', 'Lan'], ['senderName', 'Minh'], ['message', 'Chúc mừng']])
    design.document.bindings[key].value = value;
  await designs.save(sender, design.id, { expectedRevision: 1, mutationId: randomUUID(), title: 'Thiệp', document: design.document });
  return designs.get(sender, design.id);
}

test('Admin không gửi thiệp, không mua gói; cùng thiết kế đó người gửi vẫn làm được', async t => {
  const { designs, plans } = await fixture(t);
  await plans.saveSettings(admin, { settings: { ...CARD_PLAN_DEFAULTS, enabled: true }, expectedRevision: 0, reason: 'operational_correction' });
  const draft = await readyDraft(designs);
  const order = () => ({ blocks: 0, quoteRevision: 1, idempotencyKey: randomUUID() });
  await assert.rejects(plans.createOrder(admin, draft.id, order()), { status: 403, messageKey: 'errors.admin.buyPlan' });
  assert.equal((await plans.planState(sender, draft.id)).plan.paid, false);
  assert.equal((await plans.createOrder(sender, draft.id, order())).status, 'paid');

  const input = { designId: draft.id, expectedRevision: draft.revision, expectedDocumentHash: draft.documentHash,
    idempotencyKey: randomUUID(), access: { open: 'link', send: 'link', read: 'sender' } };
  await assert.rejects(designs.publish(admin, input), { status: 403, messageKey: 'errors.admin.sendCard' });
  const { gift, replayed } = await designs.publish(sender, input);
  assert.equal(replayed, false);
  assert.equal(gift.userId, id);
});

test('Admin không gửi thiệp vào hộp thư ẩn danh', async () => {
  const inbox = createCardInbox({ store: {}, gifts: {} });
  await assert.rejects(inbox.deliver(admin, 'bat-ky', { slug: 'thiep' }), { status: 403, messageKey: 'errors.admin.sendCard' });
});

test('Mẫu mới dựng sẵn từ bộ admin chọn ở Khám phá, bộ gốc giữ nguyên', async t => {
  const { catalog, designs } = await fixture(t);
  const before = await catalog.detail(admin, 'set', 'cherry-post');
  const target = randomUUID();
  await assert.rejects(catalog.openSetEditor(sender, target, 'vi', true, 'greeting', 'cherry-post'), { status: 403 });
  await assert.rejects(catalog.openSetEditor(admin, target, 'vi', true, 'greeting', 'khong-co'), { status: 404 });
  const opened = await catalog.openSetEditor(admin, target, 'vi', true, 'greeting', 'cherry-post');
  assert.equal(opened.hasDefinition, false, 'Phải lưu trước khi xuất bản');
  assert.equal(opened.design.revision, 0);
  assert.match(opened.design.title, /^Cherry Post \(bản sao\)$/);
  assert.equal(opened.design.document.cardStudio.templateId, null);
  assert(opened.design.document.cardStudio.card.elements.length > 0);
  await assert.rejects(catalog.detail(admin, 'set', target), { status: 404 }, 'Mở Studio chưa tạo mẫu nào');

  // Lưu kèm ảnh riêng, xuất bản, rồi dựng tiếp một mẫu từ chính bộ này: ảnh xem được trước lần lưu đầu.
  const bytes = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#824846' } }).png().toBuffer();
  const photo = await catalog.setAssets.upload('image', { mime: 'image/png', bytes });
  const { document } = opened.design;
  document.cardStudio.card.elements.find(element => element.type === 'image').props.assetId = photo.id;
  document.assets.push({ kind: 'image', assetId: photo.id });
  await catalog.saveSetDesign(admin, target, { title: 'Mẫu QA', document, mutationId: randomUUID(), expectedRevision: 0 });
  await catalog.command(admin, 'set', target, 'publish', { expectedRevision: 1, reason: 'scheduled' });
  assert.deepEqual((await catalog.detail(admin, 'set', 'cherry-post')).item, before.item);

  const router = new Router();
  let actor = admin;
  registerStudioCatalogRoutes(router, { catalog, designs, resolveUser: () => actor });
  const server = router.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const editor = `http://127.0.0.1:${server.address().port}/admin/studio-catalog/set/${randomUUID()}/editor`;
  const { design } = await (await fetch(`${editor}?new=1&type=invitation&from=${target}`)).json();
  assert.equal(design.document.cardStudio.mode, 'invitation');
  assert.equal(design.document.assets[0].assetId, photo.id);
  assert.equal((await fetch(`${editor}/assets/${photo.id}`)).status, 200);
  actor = sender;
  assert.equal((await fetch(`${editor}/assets/${photo.id}`)).status, 403);
});

test('Link tạo thiệp của admin đổi sang Studio mẫu và giữ bộ đã chọn', () => {
  const url = search => new URL(templateRedirect(search), 'https://momevia.example');
  const chosen = url('?selectedSet=cherry-post&type=greeting');
  assert.match(chosen.pathname, /^\/admin\/studio-catalog\/set\/[0-9a-f-]{36}\/new$/);
  assert.deepEqual(Object.fromEntries(chosen.searchParams), { kind: 'set', type: 'greeting', from: 'cherry-post' });
  assert.equal(url('?type=invitation').searchParams.has('from'), false);
  assert.equal(url('?type=invitation&selectedSet=<x>').searchParams.has('from'), false);
  assert.equal(templateRedirect('?selectedSet=cherry-post'), null, 'Thiếu loại thiệp thì vẫn hỏi');
  assert.match(templateHref('greeting'), /\/new\?kind=set&type=greeting$/);
});

test('Popup "Dùng bộ này" của admin dẫn vào Studio mẫu với bộ đã chọn', () => {
  const dom = new JSDOM('<!doctype html><html lang="vi"><body></body></html>');
  const previous = { document: globalThis.document, Node: globalThis.Node, NodeFilter: globalThis.NodeFilter };
  Object.assign(globalThis, { document: dom.window.document, Node: dom.window.Node, NodeFilter: dom.window.NodeFilter });
  const proto = dom.window.HTMLDialogElement.prototype;
  proto.showModal = function () { this.setAttribute('open', ''); };
  proto.close = function () { this.removeAttribute('open'); };
  let role = 'admin';
  try {
    mountCreateDialog(dom.window.document, { isAdmin: () => role === 'admin' });
    const links = () => {
      openCreateDialog(null, 'cherry-post');
      const dialog = dom.window.document.querySelector('.create-dialog');
      assert.match(dialog.querySelector('.create-dialog__lead').textContent, /Cherry Post/);
      const hrefs = [...dialog.querySelectorAll('.create-choice')].map(link => link.getAttribute('href'));
      closeCreateDialog();
      return hrefs;
    };
    assert(links().every(href => /^\/admin\/studio-catalog\/set\/.+[?&]from=cherry-post$/.test(href)));
    role = 'sender';
    assert(links().every(href => href.startsWith('/design/new?selectedSet=cherry-post&type=')));
  } finally {
    mountCreateDialog(dom.window.document);
    closeCreateDialog();
    Object.assign(globalThis, previous);
    dom.window.close();
  }
});

test('Thiệp admin đã gửi trước đây vẫn quản lý được, chỉ bỏ nút mua thêm lượt', () => {
  const gift = { id: 'g1', slug: 'thiep-cu', status: 'active', url: 'https://momevia.example/g/thiep-cu', templateTitle: 'Thiệp cũ',
    recipientMode: 'self', expiresAt: '2099-01-01T00:00:00.000Z',
    cardPlan: { paid: true, active: true, used: 1, capacity: 20, designId: 'd1' } };
  const list = role => createStudioViews({ state: { user: { role } } }).studioGifts({ items: [gift] });
  assert.match(list('sender'), /data-action="card-plan-addon"/);
  const own = list('admin');
  assert.doesNotMatch(own, /data-action="card-plan-addon"/);
  for (const action of ['revoke-gift', 'gift-inbox', 'copy-link']) assert.match(own, new RegExp(`data-action="${action}"`));
  assert.match(own, /href="\/success\/thiep-cu"/);
});
