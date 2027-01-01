import { message, setText, t } from '../../core/i18n.js';
import { displayRecipient } from '../../shared/delivery/recipient-naming.js';
import { stickerById, studioStickerReference, visibleDetailBlocks } from '../../shared/card-studio/index.js';
import { detailCustomPages, detailsMode, renderDetails } from './render/details.js';
import { CardExperience } from './render/experience.js';
import { cardText } from './card-text.js';

// Giữ đường import cũ cho các nơi đang dùng; bản thân hàm nằm ở card-text.js (nhẹ, không kéo theo bộ phát thiệp).
export { cardText };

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
  countdown: t('cardStudio.tf.section.countdown'),
  paper: t('cardStudio.tf.section.loose-paper'),
  giftTitle: t('cardStudio.gift.defaultTitle'),
  video: t('cardStudio.tab.video'),
  previousPage: t('cardStudio.tf.previousPage'),
  nextPage: t('cardStudio.tf.nextPage'),
  pageNumber: number => t('cardStudio.tf.pageNumber', { number }),
  pageOf: (number, total) => t('cardStudio.tf.pageOf', { number, total }),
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
 * Thiệp chúc có thể có biểu mẫu và danh sách hồi đáp riêng bên dưới thiệp chính.
 * @returns {{ reset: () => void, goToScene: () => void, updatePreviewCopy: (document: object) => void, sceneId: string, dispose: () => void }}
 */
export function mountCardPlayer(root, { document, assetUrl, mode = 'preview', onRsvp, details, reply, replyList, pageAction }) {
  root.classList.add('cs-player');
  root.dataset.mode = mode;
  const design = document.cardStudio;
  const invitation = design.mode === 'invitation';
  const hasDetails = Boolean(invitation &&
    ((detailsMode(design) !== 'pages' && visibleDetailBlocks(design).some(block => block.type !== 'rsvp')) || detailCustomPages(design).length
      || details?.mountRsvp || details?.mountReply));
  let detailsView = null;
  const cue = hasDetails ? floatingAction(t('cardStudio.details.cue'), 'cs-player__details-cue') : null;

  // Dựng một lần rồi giữ lại: biểu mẫu RSVP và nhạc giữ nguyên trạng thái mỗi lần mở lại thiệp.
  function detailsElement() {
    if (!hasDetails && !reply && !replyList) return null;
    if (!detailsView) {
      detailsView = renderDetails(document, { assetUrl, mountRsvp: details?.mountRsvp, mountReply: details?.mountReply,
        text: element => cardText(document, element), responsePage: true, mountResponse: reply,
        publicView: mode === 'public', recipientGift: experience.giftRendering() });
      replyList?.(detailsView.element);
    }
    return detailsView.element;
  }
  const experience = new CardExperience(root, {
    assetUrl,
    preparePagePhotos: true,
    viewerZoom: true,
    recipientRendering: mode === 'public' ? {
      safe: new URLSearchParams(root.ownerDocument.defaultView.location.search).get('viewer') === 'safe',
    } : undefined,
    onRsvp: reply && invitation ? () => {
      const form = detailsView?.element.querySelector('[data-response-page]');
      form?.scrollIntoView({ block: 'start' });
      form?.querySelector('h2')?.focus({ preventScroll: true });
    } : onRsvp,
    labels: playerLabels(),
    text: cardText,
    initials: cardInitials,
    recipient: current => (current.bindings?.recipientName ? displayRecipient(current) : ''),
    details: detailsElement,
    // Biết trước trang cuối có phần thông tin / hồi đáp mà không phải dựng nó (để mọi trang cùng cỡ).
    hasDetails: () => Boolean(hasDetails || reply || replyList),
    onDetailsVisibility: mode === 'public' ? visible => detailsView?.setVisible(visible) : undefined,
    // Nút đặt cùng hàng chuyển trang (trang người nhận: Chia sẻ lên story).
    pageAction,
    onOpen: () => {
      if (cue) cue.hidden = false;
    },
  });
  cue?.addEventListener('click', () => experience.openDetails(cue));
  if (cue) experience.element.append(cue);
  if (mode === 'public' && !invitation && design.items.card.enabled) {
    const read = floatingAction('', 'cs-player__read');
    setText(read, message('cardStudio.player.readHint'));
    read.addEventListener('click', () => experience.openItem('card', read));
    read.hidden = false;
    experience.element.append(read);
  }
  experience.render(document);
  let current = document;
  return {
    reset: () => {
      experience.reset();
      if (cue) cue.hidden = true;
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
