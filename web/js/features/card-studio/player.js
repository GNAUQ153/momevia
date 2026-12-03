import { t } from '../../core/i18n.js';
import { displayRecipient } from '../../shared/recipient-naming.js';
import { visibleDetailBlocks } from '../../shared/card-studio/index.js';
import { renderDetails } from './render/details.js';
import { CardExperience } from './render/experience.js';

// Nội dung chữ của element: chữ gắn binding lấy từ document.bindings (cá nhân hoá), còn lại lấy chữ của element.
export function cardText(document, element) {
  const binding = element.props.binding;
  if (!binding || binding === 'none') return element.props.text;
  if (binding === 'recipientName') return displayRecipient(document);
  return document.bindings?.[binding]?.value ?? '';
}

export function cardInitials(document) {
  const name = displayRecipient(document).trim();
  const words = name.split(/\s+/u).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : words;
  return letters.map(word => [...word][0]?.toLocaleUpperCase() ?? '').join('');
}

export const playerLabels = () => ({
  open: t('cardStudio.player.open'),
  coverOpen: t('cardStudio.cover.open'),
  back: t('cardStudio.player.back'),
  ambience: t('cardStudio.effects.motion'),
  card: t('cardStudio.item.card'),
  record: t('cardStudio.packet.record'),
  photo: t('cardStudio.packet.photo'),
  sticker: t('cardStudio.packet.sticker'),
  gift: t('cardStudio.packet.gift'),
  giftTitle: t('cardStudio.gift.defaultTitle'),
  video: t('cardStudio.tab.video'),
  previousPage: t('cardStudio.tf.previousPage'),
  nextPage: t('cardStudio.tf.nextPage'),
  pageNumber: number => t('cardStudio.tf.pageNumber', { number }),
  message: t('cardStudio.binding.message'),
  intro: t('cardStudio.packet.defaultIntro'),
  title: mode => t(`cardStudio.packet.${mode}`),
  read: mode => t(`cardStudio.packet.read.${mode}`),
  item: name => t('cardStudio.player.item', { name }),
  stickerName: id => t(`cardStudio.sticker.${id}`),
  audioPlay: t('cardStudio.packet.play'),
  audioPause: t('cardStudio.packet.pause'),
  audioError: t('cardStudio.packet.audioError'),
  imageError: t('cardStudio.packet.imageError'),
  voice: t('cardStudio.packet.voice'),
  event: t('cardStudio.tab.event'),
  eventField: key => t(`cardStudio.event.${key}`),
  track: key => t(key),
});

// Thiệp tạo bằng mẫu hoặc trình Canvas cũ: trình phát cũ đã gỡ, chỉ còn thông báo.
export function mountRetiredPlayer(root) {
  const note = document.createElement('section');
  note.className = 'cs-retired';
  const title = document.createElement('h2');
  title.textContent = t('cardStudio.retired.giftTitle');
  const body = document.createElement('p');
  body.textContent = t('cardStudio.retired.giftBody');
  note.append(title, body);
  root.replaceChildren(note);
  return { reset() {}, goToScene() {}, updatePreviewCopy() {}, sceneId: null, dispose() { note.remove(); } };
}

// Nút nổi trong không gian phong thư (hiện sau khi mở thư); không đẩy nội dung xuống dưới.
function floatingAction(label, className) {
  const button = globalThis.document.createElement('button');
  button.type = 'button';
  button.className = 'cs-player__action ' + className;
  button.textContent = label;
  button.hidden = true;
  return button;
}

/**
 * Trình phát Card Studio cho Xem trước và trang người nhận; cùng giao diện với mountPlayer của Canvas.
 * Thiệp mời: `details.host` nhận vùng nội dung chi tiết (cuộn dọc bên dưới phong thư), chỉ hiện sau khi mở thư.
 * Thiệp chúc: không có vùng cuộn; `reply` mở biểu mẫu hồi âm trong hộp thoại từ nút trên phong thư.
 * @returns {{ reset: () => void, goToScene: () => void, updatePreviewCopy: (document: object) => void, sceneId: string, dispose: () => void }}
 */
export function mountCardPlayer(root, { document, assetUrl, mode = 'preview', onRsvp, details, reply }) {
  root.classList.add('cs-player');
  root.dataset.mode = mode;
  const design = document.cardStudio;
  const invitation = design.mode === 'invitation';
  const hasDetails = Boolean(invitation && details?.host &&
    (visibleDetailBlocks(design).length || details.mountRsvp || details.mountReply));
  let detailsView = null;
  const cue = hasDetails ? floatingAction(t('cardStudio.details.cue'), 'cs-player__details-cue') : null;
  const replyButton = !invitation && reply ? floatingAction(t('cardStudio.reply.open'), 'cs-player__reply') : null;
  let replyDialog = null;
  function showDetails() {
    if (!hasDetails || detailsView) return;
    detailsView = renderDetails(document, { assetUrl, mountRsvp: details.mountRsvp, mountReply: details.mountReply });
    details.host.replaceChildren(detailsView.element);
    details.host.hidden = false;
  }
  const experience = new CardExperience(root, {
    assetUrl,
    onRsvp,
    labels: playerLabels(),
    text: cardText,
    initials: cardInitials,
    recipient: current => (current.bindings?.recipientName ? displayRecipient(current) : ''),
    onOpen: () => {
      showDetails();
      if (cue) cue.hidden = false;
      if (replyButton) replyButton.hidden = false;
    },
  });
  if (hasDetails) details.host.hidden = true;
  cue?.addEventListener('click', () => {
    showDetails();
    details.host.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
  replyButton?.addEventListener('click', () => {
    if (!replyDialog) {
      // Hộp thoại hồi âm nằm trong không gian phong thư; đóng lại là quay về đúng bố cục cũ.
      replyDialog = globalThis.document.createElement('dialog');
      replyDialog.className = 'cs-reply-dialog';
      const close = globalThis.document.createElement('button');
      close.type = 'button';
      close.className = 'cs-reply-dialog__close';
      close.textContent = t('cardStudio.reply.close');
      close.addEventListener('click', () => replyDialog.close());
      const body = globalThis.document.createElement('div');
      replyDialog.append(close, body);
      experience.element.append(replyDialog);
      reply(body);
    }
    replyDialog.showModal();
  });
  for (const node of [cue, replyButton]) if (node) experience.element.append(node);
  experience.render(document);
  let current = document;
  return {
    reset: () => {
      experience.reset();
      replyDialog?.close();
      for (const node of [cue, replyButton]) if (node) node.hidden = true;
    },
    goToScene: () => {},
    updatePreviewCopy(localized) {
      current = localized;
      experience.render(current);
    },
    get sceneId() {
      return current.entrySceneId;
    },
    experience,
    dispose() {
      detailsView?.dispose();
      if (hasDetails) details.host.replaceChildren();
      experience.dispose();
      root.classList.remove('cs-player');
    },
  };
}
