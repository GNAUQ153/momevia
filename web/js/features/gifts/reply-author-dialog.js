import { message, setText } from '../../core/i18n.js';

function element(tag, copy) {
  const el = document.createElement(tag);
  if (copy) setText(el, message(copy));
  return el;
}

function button(copy, primary = false) {
  const el = element('button', copy);
  el.type = 'button';
  el.className = primary ? 'btn btn--dark' : 'btn btn--outline';
  return el;
}

export function mountReplyAuthorDialog(host, { signal, own }) {
  if (!host || signal.aborted) return;
  const launch = button('gift.reply.own');
  launch.dataset.ownRepliesLaunch = '';
  launch.setAttribute('aria-haspopup', 'dialog');
  host.append(launch);
  const deliveryNotice = element('p');
  deliveryNotice.className = 'own-replies-unavailable';
  deliveryNotice.setAttribute('role', 'status');
  host.append(deliveryNotice);
  let destroy;
  launch.addEventListener('click', () => {
    if (destroy) return;
    const lifetime = new AbortController();
    const active = lifetime.signal;
    const dialog = element('dialog');
    dialog.className = 'own-replies-dialog';
    dialog.dataset.ownRepliesDialog = '';
    const heading = element('h2', 'gift.reply.own');
    heading.id = 'own-replies-heading';
    dialog.setAttribute('aria-labelledby', heading.id);
    const body = element('div');
    body.className = 'own-replies-content';
    const header = element('header');
    const close = button('common.actions.close');
    header.append(heading, close);
    const list = element('div');
    list.className = 'own-replies-list';
    const feedback = element('p');
    feedback.setAttribute('role', 'status');
    const reload = button('gift.reply.ownRefresh');
    reload.hidden = true;
    body.append(element('p', 'gift.reply.ownNotice'), feedback, list, reload);
    dialog.append(header, body);
    document.body.append(dialog);
    destroy = () => {
      lifetime.abort();
      destroy = null;
      dialog.remove();
      if (!signal.aborted && launch.isConnected) launch.focus({ preventScroll: true });
    };

    function showReply(item, card = element('article'), focus = false) {
      card.dataset.ownReplyCard = '';
      const when = element('p');
      setText(when, message('common.values.date', { date: { format: 'date', value: item.reply.createdAt } }));
      const content = element('p');
      content.className = 'own-reply-message';
      content.textContent = item.reply.message;
      card.replaceChildren(when, content);
      if (!item.author.canEdit) {
        card.append(element('p', 'gift.reply.ownReadOnly'));
        return card;
      }
      const edit = button('gift.reply.ownEdit');
      edit.dataset.ownReplyEdit = '';
      edit.addEventListener('click', () => editReply(item, card, when), { signal: active });
      card.append(edit);
      if (focus) edit.focus();
      return card;
    }

    function editReply(item, card, when) {
      const form = element('form');
      const label = element('label', 'gift.reply.body');
      const field = element('textarea');
      field.name = 'message';
      field.required = true;
      field.maxLength = 1000;
      field.rows = 5;
      field.value = item.reply.message;
      const save = button('gift.reply.ownSave', true);
      save.type = 'submit';
      save.dataset.ownReplySave = '';
      const actions = element('div');
      actions.className = 'own-reply-actions';
      const cancel = button('gift.reply.ownCancel');
      const status = element('p');
      status.setAttribute('role', 'status');
      label.append(field);
      actions.append(save, cancel);
      form.append(label, actions, status);
      card.replaceChildren(when, form);
      field.focus();
      cancel.addEventListener('click', () => showReply(item, card, true), { signal: active });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (save.disabled) return;
        const value = field.value.trim();
        if (!value) { setText(status, message('gift.reply.enter')); return; }
        save.disabled = cancel.disabled = field.readOnly = true;
        setText(status, message('gift.reply.ownSaving'));
        let blocked = false;
        try {
          const updated = await own.edit(item, value, active);
          if (active.aborted) return;
          showReply(updated, card, true);
          setText(feedback, message('gift.reply.ownSaved'));
        } catch (error) {
          if (active.aborted) return;
          const key = { 403: 'gift.reply.ownReadOnly', 404: 'errors.gift.replyAuthorNotFound',
            409: 'errors.gift.replyEditConflict', 410: 'errors.gift.replyEditExpired' }[error.status];
          blocked = Boolean(key);
          setText(status, message(key || 'gift.reply.ownSaveFailed'));
          if (blocked) reload.hidden = false;
        } finally {
          if (!active.aborted) {
            cancel.disabled = field.readOnly = false;
            save.disabled = blocked;
          }
        }
      }, { signal: active });
    }

    async function load() {
      reload.hidden = true;
      setText(feedback, message('gift.reply.ownLoading'));
      try {
        const items = await own.list(active);
        if (active.aborted) return;
        list.replaceChildren(...items.map(item => showReply(item)));
        setText(feedback, items.length ? '' : message('gift.reply.ownEmpty'));
      } catch {
        if (active.aborted) return;
        setText(feedback, message('gift.reply.ownLoadFailed'));
        reload.hidden = false;
      }
    }

    close.addEventListener('click', () => dialog.close(), { signal: active });
    dialog.addEventListener('close', destroy, { once: true });
    reload.addEventListener('click', load, { signal: active });
    dialog.showModal();
    close.focus();
    void load();
  }, { signal });
  signal.addEventListener('abort', () => { destroy?.(); launch.remove(); deliveryNotice.remove(); }, { once: true });
  return unavailable => setText(deliveryNotice, unavailable ? message('gift.reply.ownUnavailable') : '');
}
