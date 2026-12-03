import { message } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { button, iconButton, node, trapDialog } from '../canvas-editor/dom.js';
import { cardRsvpSchedule } from '../../shared/card-studio/index.js';
import { mountCardReply } from '../gifts/card-reply.js';
import { mountRsvp } from '../gifts/rsvp.js';
import { mountCardPlayer } from './player.js';

// Nút có icon đứng trước nhãn; nhãn vẫn là chữ thật để trình đọc màn hình và bản dịch dùng được.
function labelledButton(label, action, symbol, attrs = {}) {
  const control = button(label, action, attrs);
  control.insertAdjacentHTML('afterbegin', icon(symbol, 18));
  return control;
}

// Nút chọn khung hiển thị: máy tính hoặc điện thoại (trạng thái báo bằng aria-pressed).
function deviceButton(device, symbol, pressed) {
  return labelledButton(message(`cardStudio.preview.${device}`), 'preview-device', symbol, {
    class: 'cs-preview__device',
    'data-device': device,
    'aria-pressed': String(pressed),
  });
}

/**
 * Xem trước trong Studio: cùng trình phát với trang người nhận, trên bản sao dữ liệu (không sửa bản nháp).
 * Có hai khung hiển thị (máy tính, điện thoại) để người gửi thấy đúng cảm giác của người nhận.
 * @returns {() => void} đóng hộp thoại
 */
export function openCardPreview({ document, assetUrl, signal, dialogs, onSend, onClose }) {
  const view = globalThis.window;
  const compact = view?.matchMedia?.('(max-width: 720px)').matches ?? false;
  const host = node('div', { class: 'cs-preview__player' });
  const lifetime = new AbortController();
  const design = document.cardStudio;
  const invitation = design.mode === 'invitation';
  const reply = Boolean(design.event?.reply);
  const schedule = ['self', 'list'].includes(document.personalization?.mode) ? cardRsvpSchedule(design) : null;
  // Thiệp mời: nội dung chi tiết nằm dưới phong thư trong cùng khung cuộn, đúng như trang người nhận.
  const detailsHost = invitation ? node('div', { class: 'cs-preview__details' }) : null;
  const scroller = node('div', { class: 'cs-preview__scroll' }, host, detailsHost);
  const devices = node('div', { class: 'cs-preview__devices', role: 'group', 'aria-label': message('cardStudio.preview.device') },
    deviceButton('desktop', 'monitor', !compact),
    deviceButton('phone', 'smartphone', compact));
  const dialog = node('dialog', {
    class: 'cs-preview',
    'aria-labelledby': 'cs-preview-title',
    'data-device': compact ? 'phone' : 'desktop',
  },
  node('header', { class: 'cs-preview__head' },
    node('div', { class: 'cs-preview__heading' },
      node('p', { class: 'cs-preview__kicker' }, message('cardStudio.preview.kicker')),
      node('h2', { id: 'cs-preview-title' }, message('editor.preview.title'))),
    devices,
    node('div', { class: 'cs-preview__actions' },
      labelledButton(message('editor.preview.restart'), 'preview-reset', 'rotate-ccw', { class: 'cs-preview__restart' }),
      labelledButton(message('editor.preview.send'), 'preview-send', 'send', { class: 'cs-preview__send' }),
      iconButton(message('editor.preview.close'), 'preview-close', 'close', { class: 'cs-preview__close' }))),
  node('div', { class: 'cs-preview__stage' },
    node('div', { class: 'cs-preview__frame', 'data-scroll': String(invitation) }, scroller)),
  node('p', { class: 'cs-preview__note' }, message(invitation ? 'cardStudio.preview.noteInvitation' : 'cardStudio.preview.note')));
  globalThis.document.body.append(dialog);
  dialogs.add(dialog);
  const recipientName = document.bindings?.recipientName?.value ?? '';
  // Biểu mẫu thử: không gửi gì lên server.
  const mountRsvpPreview = schedule ? container => {
    mountRsvp(container, { canRespond: true }, {
      eventAt: schedule.eventAt, signal: lifetime.signal, onClosed: () => {}, recipientName,
      submit: async (status, note) => ({ status, note, canRespond: true }),
    });
    return true;
  } : undefined;
  const mountReplyPreview = reply
    ? container => mountCardReply(container, { gift: { recipientName }, preview: true, signal: lifetime.signal }) : undefined;
  const player = mountCardPlayer(host, { document, assetUrl, mode: 'preview',
    onRsvp: schedule ? () => {
      const form = dialog.querySelector('[data-rsvp-host]');
      form?.scrollIntoView({ block: 'center' });
      form?.querySelector('select:not(:disabled), h2')?.focus({ preventScroll: true });
    } : undefined,
    details: invitation ? { host: detailsHost, mountRsvp: mountRsvpPreview, mountReply: mountReplyPreview } : undefined,
    reply: invitation ? undefined : mountReplyPreview,
  });
  const close = trapDialog(dialog, () => {
    player.dispose();
    dialogs.delete(dialog);
    onClose?.();
  }, { signal, lifetime });
  dialog.addEventListener('click', event => {
    const control = event.target.closest('[data-editor-action]');
    const name = control?.dataset.editorAction;
    if (name === 'preview-reset') {
      player.reset();
      scroller.scrollTop = 0;
    }
    if (name === 'preview-close') close();
    if (name === 'preview-device') {
      dialog.dataset.device = control.dataset.device;
      for (const item of devices.querySelectorAll('[data-device]'))
        item.setAttribute('aria-pressed', String(item === control));
      // Phát lại để phong thư dựng lại đúng kích thước khung mới.
      player.reset();
    }
    if (name === 'preview-send') {
      close();
      onSend?.();
    }
  });
  return close;
}
