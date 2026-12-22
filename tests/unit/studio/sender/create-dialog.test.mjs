import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import en from '../../../../web/assets/locales/en.json' with { type: 'json' };
import { selectLocale } from '../../../../web/js/core/i18n.js';
import { designSetsGrid } from '../../../../web/js/pages/design-sets.js';
import { closeCreateDialog, createHref, createTarget, openCreateDialog } from '../../../../web/js/ui/create-dialog.js';

const link = (href, { inDialog = false } = {}) => ({
  matches: selector => selector === 'a[href]',
  closest: selector => (selector === 'dialog' && inDialog ? {} : null),
  getAttribute: () => href,
});

test('Nút tạo thiệp mở popup chọn loại; link đã có loại thiệp thì đi thẳng vào Studio', () => {
  const previous = globalThis.location;
  globalThis.location = { origin: 'https://momevia.example' };
  try {
    assert.deepEqual(createTarget(link('/design/new')), { set: null });
    assert.deepEqual(createTarget(link('/design/new?selectedSet=cherry-post')), { set: 'cherry-post' });
    const longest = 'qa_' + 'a'.repeat(77);
    assert.deepEqual(createTarget(link('/design/new?selectedSet=' + longest)), { set: longest });
    assert.equal(createTarget(link('/design/new?selectedSet=' + longest + 'a')), null);
    assert.equal(createTarget(link('/design/new?type=greeting')), null);
    assert.equal(createTarget(link('/design/new?selectedSet=cherry-post&type=invitation')), null);
    assert.equal(createTarget(link('/design/abc')), null);
    assert.equal(createTarget(link('https://other.example/design/new')), null);
    assert.equal(createTarget(link('/design/new?selectedSet=<x>')), null, 'Mã bộ lạ không được đưa vào popup');
    assert.equal(createTarget(link('/design/new', { inDialog: true })), null, 'Link trong hộp thoại khác giữ hành vi riêng');
  } finally { globalThis.location = previous; }
  assert.equal(createHref('invitation'), '/design/new?type=invitation');
  assert.equal(createHref('greeting', 'y2k-starlight'), '/design/new?selectedSet=y2k-starlight&type=greeting');
});

test('Hộp chọn loại hiển thị tên bộ quản trị theo ngôn ngữ trên trang Khám phá và giữ tên bộ có sẵn', async () => {
  const dom = new JSDOM('<!doctype html><html lang="vi"><body><main></main></body></html>');
  const previous = { document: globalThis.document, fetch: globalThis.fetch, NodeFilter: globalThis.NodeFilter, Node: globalThis.Node };
  Object.assign(globalThis, {
    document: dom.window.document, NodeFilter: dom.window.NodeFilter, Node: dom.window.Node,
    fetch: async () => Response.json(en),
  });
  const proto = dom.window.HTMLDialogElement.prototype;
  proto.showModal = function () { this.setAttribute('open', ''); };
  proto.close = function () { this.removeAttribute('open'); };
  const item = {
    id: 'spring_qa', name: { vi: 'Mùa xuân <QA>', en: 'Spring <QA>' },
    mode: 'greeting', topics: [], description: { vi: '', en: '' },
  };
  function openFromGrid() {
    dom.window.document.querySelector('main').innerHTML = designSetsGrid([item]);
    openCreateDialog(dom.window.document.querySelector('a[data-design-set-name]'), item.id);
    const lead = dom.window.document.querySelector('.create-dialog__lead');
    assert.equal(lead.querySelector('qa'), null);
    return lead.textContent;
  }
  try {
    assert.match(openFromGrid(), /Bộ thiết kế đã chọn: Mùa xuân <QA>/);
    closeCreateDialog();
    await selectLocale('en', { persist: false });
    assert.match(openFromGrid(), /Selected design set: Spring <QA>/);
    closeCreateDialog();
    openCreateDialog(null, 'cherry-post');
    assert.match(dom.window.document.querySelector('.create-dialog__lead').textContent, /Selected design set: Cherry Post/);
  } finally {
    closeCreateDialog();
    await selectLocale('vi', { persist: false });
    Object.assign(globalThis, previous);
    dom.window.close();
  }
});
