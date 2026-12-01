import { t } from '../../core/i18n.js';
import { createCardDesign } from '../../shared/card-studio/index.js';
import { cardInitials, cardText, playerLabels } from './player.js';
import { CardExperience } from './render/experience.js';

function sampleDocument(templateId) {
  const design = createCardDesign({ templateId, copy: key => t(key) });
  return {
    cardStudio: design,
    bindings: {
      recipientName: { value: t('cardStudio.sample.recipient') },
      senderName: { value: t('cardStudio.sample.sender') },
      message: { value: t('cardStudio.sample.message') },
    },
  };
}

function sampleExperience(host, templateId, signal) {
  const experience = new CardExperience(host, {
    assetUrl: () => '', labels: playerLabels(), signal, text: cardText, initials: cardInitials,
    recipient: current => current.bindings.recipientName.value,
  });
  experience.render(sampleDocument(templateId));
  return experience;
}

/** Trải nghiệm đầy đủ với nội dung mẫu (hero trang chủ): phong thư đóng, bấm để mở. */
export function renderSetExperience(host, templateId, { signal } = {}) {
  host.classList.add('cs-player');
  return sampleExperience(host, templateId, signal);
}

// Ảnh minh hoạ một bộ thiết kế: phong thư mở sẵn, thiệp chính nhô lên, dùng đúng bộ render của Studio và người nhận.
export function renderSetPreview(host, templateId, signal) {
  host.inert = true;
  const experience = sampleExperience(host, templateId, signal);
  void experience.open({ quiet: true });
  return experience;
}
