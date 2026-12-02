import { t } from '../../core/i18n.js';
import { displayRecipient } from '../../shared/recipient-naming.js';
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
  back: t('cardStudio.player.back'),
  ambience: t('cardStudio.effects.motion'),
  card: t('cardStudio.item.card'),
  record: t('cardStudio.packet.record'),
  photo: t('cardStudio.packet.photo'),
  sticker: t('cardStudio.packet.sticker'),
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

/**
 * Trình phát Card Studio cho Xem trước và trang người nhận; cùng giao diện với mountPlayer của Canvas.
 * @returns {{ reset: () => void, goToScene: () => void, updatePreviewCopy: (document: object) => void, sceneId: string, dispose: () => void }}
 */
export function mountCardPlayer(root, { document, assetUrl, mode = 'preview', onRsvp }) {
  root.classList.add('cs-player');
  root.dataset.mode = mode;
  const experience = new CardExperience(root, {
    assetUrl,
    onRsvp,
    labels: playerLabels(),
    text: cardText,
    initials: cardInitials,
    recipient: current => (current.bindings?.recipientName ? displayRecipient(current) : ''),
  });
  experience.render(document);
  let current = document;
  return {
    reset: () => experience.reset(),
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
      experience.dispose();
      root.classList.remove('cs-player');
    },
  };
}
