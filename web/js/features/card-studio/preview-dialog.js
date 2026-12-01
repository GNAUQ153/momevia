import { message } from '../../core/i18n.js';
import { button, iconButton, node, trapDialog } from '../canvas-editor/dom.js';
import { mountCardPlayer } from './player.js';

/**
 * Xem trước trong Studio: cùng trình phát với trang người nhận, trên bản sao dữ liệu (không sửa bản nháp).
 * @returns {() => void} đóng hộp thoại
 */
export function openCardPreview({ document, assetUrl, signal, dialogs, onSend, onClose }) {
  const host = node('div', { class: 'cs-preview__player' });
  const dialog = node('dialog', { class: 'cs-preview', 'aria-label': message('editor.preview.title') },
    node('div', { class: 'cs-preview__head' },
      node('h2', {}, message('editor.preview.title')),
      button(message('editor.preview.restart'), 'preview-reset'),
      button(message('editor.preview.send'), 'preview-send', { class: 'cs-preview__send' }),
      iconButton(message('editor.preview.close'), 'preview-close', 'close')),
    host);
  globalThis.document.body.append(dialog);
  dialogs.add(dialog);
  const player = mountCardPlayer(host, { document, assetUrl, mode: 'preview' });
  const close = trapDialog(dialog, () => {
    player.dispose();
    dialogs.delete(dialog);
    onClose?.();
  }, { signal });
  dialog.addEventListener('click', event => {
    const name = event.target.closest('[data-editor-action]')?.dataset.editorAction;
    if (name === 'preview-reset') player.reset();
    if (name === 'preview-close') close();
    if (name === 'preview-send') {
      close();
      onSend?.();
    }
  });
  return close;
}
