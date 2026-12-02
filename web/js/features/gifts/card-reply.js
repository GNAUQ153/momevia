import { message, setText, t } from '../../core/i18n.js';
import { createReplyAuthorStore, replyScope } from './reply-author-store.js';

const audiences = { link: 'gift.reply.linkAudience', invite: 'gift.reply.inviteAudienceRecipient', sender: 'gift.reply.senderAudienceRecipient' };

export function mountCardReply(host, { gift, send, closed, signal, preview = false }) {
  const document = host.ownerDocument;
  const form = document.createElement('form');
  form.className = 'rsvp-panel';
  const heading = document.createElement('h2');
  setText(heading, message('gift.reply.title'));
  function field(key, tag, max) {
    const label = document.createElement('label');
    label.className = 'field';
    const caption = document.createElement('span');
    setText(caption, message(key));
    const control = document.createElement(tag);
    control.maxLength = max;
    label.append(caption, control);
    return { label, control };
  }
  const name = field('gift.reply.name', 'input', 50);
  name.control.value = (gift.recipientName || '').slice(0, 50);
  const body = field('gift.reply.body', 'textarea', 1000);
  body.control.required = true;
  const hint = document.createElement('p');
  const audience = audiences[gift.replyPermissions?.replyAudience];
  if (preview || audience) setText(hint, message(preview ? 'gift.reply.preview' : audience));
  const sendButton = document.createElement('button');
  sendButton.type = 'submit';
  sendButton.className = 'btn btn--outline';
  setText(sendButton, message('gift.reply.send'));
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  form.append(heading, ...(preview || audience ? [hint] : []), name.label, body.label, sendButton, status);
  host.append(form);
  const store = preview ? null : createReplyAuthorStore(replyScope(gift.id, gift.receiptId));
  let attempted;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sendButton.disabled) return;
    const payload = { name: name.control.value.trim(), message: body.control.value.trim() };
    if (!payload.message) { status.textContent = t('gift.reply.enter'); return; }
    if (preview) {
      body.control.value = '';
      status.textContent = t('gift.reply.previewSent');
      return;
    }
    const fingerprint = JSON.stringify(payload);
    sendButton.disabled = true;
    status.textContent = t('gift.reply.sending');
    try {
      const intentId = attempted?.fingerprint === fingerprint ? attempted.intentId
        : await store.findPending(fingerprint) ?? globalThis.crypto.randomUUID();
      attempted = { fingerprint, intentId };
      const editKey = await store.remember(intentId, fingerprint);
      if (signal.aborted) return;
      await send({ ...payload, intentId, ...(editKey ? { editKey } : {}) });
      store.confirm(intentId);
      if (signal.aborted) return;
      attempted = null;
      body.control.value = '';
      status.textContent = t('gift.reply.sent');
    } catch (error) {
      if (signal.aborted) return;
      closed(error);
      setText(status, error.translation || message('gift.reply.tryAgain'));
    } finally {
      sendButton.disabled = false;
    }
  }, { signal });
}
