import { message, setAttr, setText, t } from '../../core/i18n.js';
import { createButton, createNode, createTextControl } from '../../ui/controls.js';
import { createReplyAuthorStore, replyScope } from './reply-author-store.js';
import { decorateReplyCard, replyCopy, showReplySent } from './reply-card.js';
import { validRecipientName } from '../../shared/delivery/recipient-naming.js';
import { confirmDialog } from '../../ui/confirm-dialog.js';

const audiences = { link: 'gift.reply.linkAudience', invite: 'gift.reply.inviteAudienceRecipient', sender: 'gift.reply.senderAudienceRecipient' };

// Chỉ được gắn khi người xem có quyền đọc. Endpoint người nhận tự lọc theo mã mở thiệp.
export function mountReaderReplies(host, { load, closed, signal }) {
  const pageSize = 10;
  const list = createNode('div', { class: 'recipient-replies__items' });
  const status = createNode('p', { role: 'status' });
  const refresh = createButton({}, message('gift.reply.ownRefresh'));
  const more = createButton({ hidden: true }, message('gift.reply.more'));
  const title = createNode('h2', {}, message('gift.reply.readerTitle'));
  host.append(createNode('section', { class: 'recipient-replies' },
    createNode('div', { class: 'recipient-replies__header' }, title, refresh), status, list, more));
  let replies = [];
  let generation = 0;
  function appendPage() {
    const offset = list.childElementCount;
    for (const reply of replies.slice(offset, offset + pageSize)) {
      const date = message('common.values.date', { date: { format: 'date', value: reply.createdAt } });
      list.append(createNode('article', {}, createNode('strong', {}, reply.name),
        createNode('time', { datetime: reply.createdAt }, date), createNode('p', {}, reply.message)));
    }
    more.hidden = list.childElementCount >= replies.length;
  }
  async function reload() {
    const request = ++generation;
    refresh.disabled = true;
    more.hidden = true;
    list.replaceChildren();
    setText(status, message('gift.legacy.loadingReplies'));
    try {
      const result = await load();
      if (signal.aborted || request !== generation) return;
      replies = result.replies.slice().reverse();
      setText(status, replies.length ? '' : message('gift.inbox.empty'));
      appendPage();
    } catch (error) {
      if (signal.aborted || request !== generation) return;
      closed(error);
      setText(status, message('gift.reply.loadFailed'));
    } finally {
      if (request === generation) refresh.disabled = false;
    }
  }
  more.addEventListener('click', appendPage, { signal });
  refresh.addEventListener('click', reload, { signal });
  void reload();
  return reload;
}

export function mountCardReply(host, { gift, send, onSent, closed, signal, preview = false, config }) {
  const document = host.ownerDocument;
  const form = document.createElement('form');
  form.className = 'rsvp-panel';

  const heading = document.createElement('h2');
  setText(heading, replyCopy(config, 'title', message('gift.reply.title')));
  function field(key, option, tag, max) {
    const label = document.createElement('label');
    label.className = 'field';
    const caption = document.createElement('span');
    setText(caption, replyCopy(config, option, message(key)));
    const control = createTextControl({ ownerDocument: document, multiline: tag === 'textarea', maxlength: max });
    // Thiệp có hình ẩn nhãn cho gọn và hiện chữ này trong ô; thiệp chữ nhật ẩn chữ gợi ý (xem card-studio-details.css).
    setAttr(control, 'placeholder', replyCopy(config, option, message(key)));
    label.append(caption, control);
    return { label, control };
  }
  const name = field('gift.reply.name', 'name', 'input', 50);
  const nameRequired = gift.deliveryMode === 'single';
  name.control.required = nameRequired;
  name.control.value = nameRequired ? '' : (gift.recipientName || '').slice(0, 50);
  const body = field('gift.reply.body', 'note', 'textarea', 1000);
  body.control.required = true;
  const hint = document.createElement('p');
  const receiptOnly = gift.receiptId && !nameRequired && gift.replyPermissions?.canRead;
  const audience = receiptOnly ? 'gift.reply.receiptAudience' : audiences[gift.replyPermissions?.replyAudience];
  const intro = config?.intro?.trim();
  if (intro) setText(hint, intro);
  const privacy = !preview && audience ? createNode('p', {}, message(audience)) : null;
  const sendButton = createButton({ ownerDocument: document, type: 'submit', class: 'btn reply-card__submit' }, replyCopy(config, 'send', message('gift.reply.send')));
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  form.addEventListener('invalid', event => {
    if (!event.target.validity.valueMissing) return;
    event.preventDefault();
    if (name.control.validity.valueMissing && event.target !== name.control) return;
    status.classList.remove('reply-card__sent');
    setText(status, message(event.target === name.control ? 'gift.reply.enterName' : 'gift.reply.enter'));
    event.target.focus();
  }, { capture: true, signal });
  form.append(heading, ...(intro ? [hint] : []), ...(privacy ? [privacy] : []), name.label, body.label, sendButton, status);
  decorateReplyCard(form, config);
  host.append(form);
  const store = preview ? null : createReplyAuthorStore(replyScope(gift.id, nameRequired ? undefined : gift.receiptId));
  // Mỗi người nhận một lời đáp. Thiệp một người hoặc có tên người nhận: server biết đã gửi chưa (gift.replied).
  // Link chung: server không phân biệt được người nhận, nên trình duyệt này nhớ đã gửi.
  const serverScoped = nameRequired || Boolean(gift.receiptId);
  const fields = [name.label, body.label, sendButton, ...(privacy ? [privacy] : [])];
  function closeForm(sent) {
    for (const node of fields) node.hidden = true;
    status.classList.remove('reply-card__sent');
    if (sent) showReplySent(status);
    else setText(status, message('gift.reply.alreadySent'));
  }
  if (store && (serverScoped ? gift.replied : store.proofs().some(({ intentId }) => store.isConfirmed(intentId)))) closeForm(false);
  let attempted, confirming = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sendButton.disabled) return;
    status.classList.remove('reply-card__sent');
    const payload = { name: name.control.value.trim(), message: body.control.value.trim() };
    if (nameRequired && !validRecipientName(payload.name)) {
      setText(status, message('recipient.error.name'));
      name.control.focus();
      return;
    }
    if (!payload.message) { setText(status, message('gift.reply.enter')); body.control.focus(); return; }
    if (!preview) {
      if (confirming) return;
      confirming = true;
      const confirmed = await confirmDialog({ title: t('gift.reply.confirmTitle'), lead: t('gift.reply.confirmLead'),
        confirmLabel: sendButton.textContent.trim(), cancelLabel: t('gift.reply.confirmCancel'), iconName: 'send' });
      confirming = false;
      if (!confirmed || signal.aborted) return;
    }
    if (preview) {
      body.control.value = '';
      showReplySent(status);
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
      closeForm(true);
      onSent?.();
    } catch (error) {
      if (signal.aborted) return;
      closed(error);
      if (error.messageKey === 'errors.gift.replyAlreadySent') return closeForm(false);
      setText(status, error.translation || message('gift.reply.tryAgain'));
    } finally {
      sendButton.disabled = false;
    }
  }, { signal });
}
