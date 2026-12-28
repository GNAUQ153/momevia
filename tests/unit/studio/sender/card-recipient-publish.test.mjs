import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { message, t } from '../../../../web/js/core/i18n.js';
import { deliveryDraftFor, openGiftAccessDialog } from '../../../../web/js/features/canvas-editor/gift-access-dialog.js';
import { createGiftViews } from '../../../../web/js/pages/gifts.js';

const self = { version: 1, mode: 'self' };
const manual = { version: 1, mode: 'manual' };
const list = { version: 1, mode: 'list', names: [{ row: 2, name: 'Hương' }] };

function fixture(context) {
  const { window } = new JSDOM();
  const previous = { document: globalThis.document, AbortController: globalThis.AbortController };
  globalThis.document = window.document;
  globalThis.AbortController = window.AbortController;
  context.after(() => {
    window.close();
    Object.assign(globalThis, previous);
  });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  return (personalization, inbox = null) => {
    const result = openGiftAccessDialog({
      message, dialogs: new Set(), deliveryDraft: deliveryDraftFor(personalization), inbox,
      document: { personalization, bindings: { senderName: { value: 'Hà' } } },
    });
    const form = window.document.querySelector('dialog form');
    const [send, read] = form.querySelectorAll('select');
    const submit = async (mode = 'disabled') => {
      send.value = mode;
      send.dispatchEvent(new window.Event('change'));
      if (mode === 'link') read.value = 'link';
      assert(form.checkValidity());
      form.querySelector('[type=submit]').click();
      return result;
    };
    return { form, read, submit };
  };
}

test('Self entry uses draft personalization for both reply settings, including a password-protected card', async context => {
  const open = fixture(context);
  for (const send of ['disabled', 'link']) {
    const { form, read, submit } = open(self);
    assert.ok(form.querySelector('.gift-delivery-mode [value=single]').checked);
    assert.equal(read.options[2].textContent, t('editor.access.sameRecipient'));
    form.querySelector('.gift-access-password [type=checkbox]').click();
    form.querySelector('#gift-password-field input').value = 'abc123';
    const result = await submit(send);
    assert.equal(Object.hasOwn(result, 'delivery'), false, 'single would replace self with manual');
    assert.equal(result.password, 'abc123');
    assert.deepEqual(result.access, { open: 'link', send, read: send === 'link' ? 'link' : 'sender' });
  }
});

test('Manual, legacy, roster and inbox paths retain explicit delivery and do not silently widen reply access', async context => {
  const open = fixture(context);
  for (const mode of [manual, undefined]) {
    const { form, read, submit } = open(mode);
    form.querySelector('[value=roster]').click();
    read.value = 'link';
    form.querySelector('[value=single]').click();
    assert.equal(read.value, '');
    assert.equal(read.options[2].textContent, t('editor.access.anyReader'));
    assert.deepEqual((await submit()).delivery, { mode: 'single' });
  }
  const inbox = await open(self, { displayName: 'Hùng' }).submit();
  assert.deepEqual(inbox.delivery, { mode: 'single' });
  assert.equal(inbox.anonymous, true);
  const roster = await open(list).submit();
  assert.deepEqual(roster.delivery, { mode: 'roster', rows: [{ name: 'Hương', displayName: '', password: '' }] });
});

test('Password can be shown while typing and the anonymous warning only appears when it applies', context => {
  const { form } = fixture(context)(manual);
  const protect = form.querySelector('.gift-access-password [type=checkbox]');
  const password = form.querySelector('#gift-access-password');
  const reveal = form.querySelector('.gift-access-reveal');
  assert.equal(form.querySelector('#gift-password-field').hidden, true);
  protect.click();
  assert.equal(form.querySelector('#gift-password-field').hidden, false);
  assert.equal(form.querySelector('#gift-password-hint').textContent, t('gift.password.hint'));
  password.value = 'Mai2026';
  reveal.click();
  assert.equal(password.type, 'text');
  assert.equal(reveal.getAttribute('aria-pressed'), 'true');
  assert.equal(reveal.getAttribute('aria-label'), t('gift.password.hide'));
  // Tắt mật khẩu thì xoá chữ đã gõ và che lại, lần bật sau không lộ mật khẩu cũ.
  protect.click();
  assert.equal(password.value, '');
  assert.equal(password.type, 'password');
  assert.equal(reveal.getAttribute('aria-label'), t('gift.password.show'));
  form.querySelector('[value=roster]').click();
  assert.equal(form.querySelector('#gift-password-hint').textContent, t('delivery.commonPasswordHint'));
  const anonymous = form.querySelector('.gift-access-anonymous [type=checkbox]');
  const warning = form.querySelector('.gift-access-anonymous .gift-access-hint');
  assert.equal(warning.hidden, true);
  anonymous.click();
  assert.equal(warning.hidden, false);
});

test('Returning from the dialog preserves edits until the sender changes recipient settings in Studio', () => {
  const draft = deliveryDraftFor(list);
  draft.rows[0].displayName = 'Bạn Hương';
  assert.equal(deliveryDraftFor(structuredClone(list), draft), draft);
  assert.equal(deliveryDraftFor(self, draft).mode, 'single');
  assert.deepEqual(deliveryDraftFor(manual, draft).rows, []);
  const replaced = deliveryDraftFor({ ...list, names: [{ row: 2, name: 'Quỳnh' }] }, draft);
  assert.equal(replaced.rows[0].name, 'Quỳnh');
});

test('Share page shows recipient-scoped access and owner results only for personalized recipients', () => {
  const views = createGiftViews({ buttonLink: () => '' });
  const page = extra => views.successPage({ slug: 'card', url: 'https://example.test/g/card',
    access: { open: 'link', send: 'link', read: 'link' }, ...extra });
  for (const gift of [{ recipientMode: 'self' }, { deliveryMode: 'roster', recipientMode: 'list' }]) {
    assert.match(page(gift), /data-recipient-results-host/);
    assert.match(page(gift), /editor\.access\.sameRecipient/);
  }
  assert.doesNotMatch(page({ deliveryMode: 'single' }), /data-recipient-results-host|editor\.access\.sameRecipient/);
});
