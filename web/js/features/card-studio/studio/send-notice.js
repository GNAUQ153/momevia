import { message, setText } from '../../../core/i18n.js';
import { icon } from './icons.js';
import { node } from '../../canvas-editor/dom.js';

function bindingFor(blocker) {
  return blocker.code === 'BINDING_REQUIRED'
    ? /^bindings\.(recipientName|senderName|message)$/.exec(blocker.path)?.[1]
    : undefined;
}

export function createSendNotice({ focusBinding, restoreFocus }) {
  const title = node('h2', { id: 'cs-send-notice-title', tabindex: '-1' }, message('cardStudio.sendNotice.title'));
  const status = node('p', { class: 'cs-send-notice__count', role: 'status' });
  const list = node('ul', { class: 'cs-send-notice__list' });
  const close = node('button', { class: 'cs-send-notice__close', type: 'button', 'aria-label': message('common.actions.close') },
    icon('close', 18));
  const element = node('section', { class: 'cs-send-notice', 'aria-labelledby': title.id, hidden: true },
    node('div', { class: 'cs-send-notice__head' }, node('span', { class: 'cs-send-notice__icon' }, icon('alert', 22)),
      node('div', {}, title, status)),
    list, close);
  let blockers = [], displayed = [];

  function render(remaining) {
    if (remaining.length === displayed.length && remaining.every((blocker, index) => blocker === displayed[index])) return;
    displayed = remaining;
    element.hidden = remaining.length === 0;
    setText(status, message('cardStudio.sendNotice.remaining', { count: remaining.length }));
    list.replaceChildren(...remaining.map(blocker => {
      const binding = bindingFor(blocker);
      const detail = blocker.messageKey ? message(blocker.messageKey, blocker.messageParams)
        : blocker.message || message('cardStudio.sendNotice.retry');
      if (!binding) return node('li', { class: 'cs-send-notice__detail' }, detail);
      const action = node('button', { type: 'button', class: 'cs-send-notice__action', title: detail },
        message(`cardStudio.binding.${binding}`), icon('back', 14));
      action.addEventListener('click', () => focusBinding(binding));
      return node('li', {}, action);
    }));
  }

  function clear() {
    blockers = [];
    render(blockers);
  }

  close.addEventListener('click', () => {
    restoreFocus();
    clear();
  });

  return {
    element,
    show(items) {
      blockers = Array.isArray(items) && items.length ? items : [{ messageKey: 'cardStudio.sendNotice.retry' }];
      render(blockers);
      title.focus({ preventScroll: true });
    },
    sync(document) {
      // Chỉ cập nhật yêu cầu về nội dung đang sửa. Máy chủ vẫn kiểm tra toàn bộ điều kiện khi gửi.
      render(blockers.filter(blocker => {
        const binding = bindingFor(blocker);
        if (!binding) return true;
        const value = document.bindings[binding]?.value;
        return !value?.trim() || value.length > blocker.messageParams?.max;
      }));
    },
    clear,
  };
}
