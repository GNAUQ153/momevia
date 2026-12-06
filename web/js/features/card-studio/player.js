import { t } from '../../core/i18n.js';
import { displayRecipient } from '../../shared/recipient-naming.js';
import { stickerById, studioStickerReference, visibleDetailBlocks } from '../../shared/card-studio/index.js';
import { detailCustomPages, detailsMode, renderDetails } from './render/details.js';
import { CardExperience } from './render/experience.js';

// Nội dung chữ của element: chữ gắn binding lấy từ document.bindings (cá nhân hoá), còn lại lấy chữ của element.
export function cardText(document, element) {
  const binding = element.props.binding;
  if (!binding || binding === 'none') return element.props.text;
  const event = document.cardStudio?.event ?? {};
  let value;
  switch (binding) {
    case 'recipientName': value = displayRecipient(document); break;
    case 'eventDate': value = event.date?.split('-').reverse().join('/'); break;
    case 'eventDay': value = event.date && String(Number(event.date.slice(-2))); break;
    case 'eventMonth': {
      const date = new Date(event.date + 'T12:00:00Z');
      if (Number.isFinite(date.getTime())) value = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(date);
      break;
    }
    case 'eventTime': value = event.time; break;
    case 'eventAddress': value = event.mapQuery?.trim() || event.place; break;
    default: value = document.bindings?.[binding]?.value;
  }
  return value ? value + (element.props.suffix ?? '') : '';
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
  music: { on: t('cardStudio.music.unmute'), off: t('cardStudio.music.mute') },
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
  stickerName: id => studioStickerReference(id)?.id.replaceAll('-', ' ') ??
    t('cardStudio.sticker.' + (stickerById(id)?.id ?? id)),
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
 * Thiệp mời: chạm vào thiệp chính là thấy nội dung thiệp, lướt xuống đọc tiếp nội dung chi tiết (lịch trình, lịch, địa điểm…)
 * và hai nút xác nhận tham dự. `details` mang biểu mẫu RSVP và lời hồi đáp gắn vào vùng đó.
 * Thiệp chúc: không có vùng cuộn; `reply` mở biểu mẫu hồi âm trong hộp thoại từ nút trên phong thư.
 * @returns {{ reset: () => void, goToScene: () => void, updatePreviewCopy: (document: object) => void, sceneId: string, dispose: () => void }}
 */
export function mountCardPlayer(root, { document, assetUrl, mode = 'preview', onRsvp, details, reply }) {
  root.classList.add('cs-player');
  root.dataset.mode = mode;
  const design = document.cardStudio;
  const invitation = design.mode === 'invitation';
  const hasDetails = Boolean(invitation &&
    ((detailsMode(design) !== 'pages' && visibleDetailBlocks(design).length) || detailCustomPages(design).length
      || details?.mountRsvp || details?.mountReply));
  let detailsView = null;
  const cue = hasDetails ? floatingAction(t('cardStudio.details.cue'), 'cs-player__details-cue') : null;
  const replyButton = !invitation && reply ? floatingAction(t('cardStudio.reply.open'), 'cs-player__reply') : null;
  let replyDialog = null;
  // Dựng một lần rồi giữ lại: biểu mẫu RSVP và nhạc giữ nguyên trạng thái mỗi lần mở lại thiệp.
  function detailsElement() {
    if (!hasDetails) return null;
    detailsView ??= renderDetails(document, { assetUrl, mountRsvp: details?.mountRsvp, mountReply: details?.mountReply,
      text: element => cardText(document, element) });
    return detailsView.element;
  }
  const experience = new CardExperience(root, {
    assetUrl,
    onRsvp,
    labels: playerLabels(),
    text: cardText,
    initials: cardInitials,
    recipient: current => (current.bindings?.recipientName ? displayRecipient(current) : ''),
    details: detailsElement,
    onOpen: () => {
      if (cue) cue.hidden = false;
      if (replyButton) replyButton.hidden = false;
    },
  });
  cue?.addEventListener('click', () => experience.openDetails(cue));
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
      experience.dispose();
      root.classList.remove('cs-player');
    },
  };
}
