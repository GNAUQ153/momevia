import { api } from '../../core/api.js';
import { t } from '../../core/i18n.js';
import { cardTemplate, createCardDesign, createCatalogCard } from '../../shared/card-studio/index.js';
import { cardInitials, cardText, playerLabels } from './player.js';
import { CardExperience } from './render/experience.js';
import { catalogSetAssetUrl } from '../../shared/card-studio/templates.js';

export async function loadAuthoredSet(id, signal) {
  const { sets } = await api.get('/designs/studio-catalog?kind=set', { signal }).catch(() => ({}));
  return sets?.find(set => set.id === id && set.definition?.authored);
}

function sampleDocument(template, heroDemo, cardPhoto) {
  const options = { copy: key => t(key) };
  const templateId = typeof template === 'string' ? template : template.id;
  const design = typeof template === 'string' ? createCardDesign({ templateId, ...options }) : createCatalogCard(template, options);
  if (heroDemo) {
    design.openEffect = { kind: 'none', intensity: 1, sound: false };
    delete design.backgroundEffect;
  }
  if (cardPhoto) {
    const frame = design.card.elements.find(element => element.type === 'image' && !element.hidden &&
      !element.props.assetId && !element.props.occasionPhoto);
    if (frame) frame.props.assetId = 'sample-card-photo';
  }
  if (template?.definition?.authored) return { cardStudio: design, bindings: structuredClone(template.definition.bindings) };
  if (templateId === 'christmas-classic') {
    Object.assign(design.items, {
      sticker: { kind: 'sticker', stickerId: 'pine' },
      record: { kind: 'record', trackId: 'music-wintery' },
      photo: { kind: 'photo', assetId: 'sample-memory' },
    });
  } else if (heroDemo) {
    design.items.sticker = { kind: 'sticker', stickerId: 'daisy' };
    design.items.photo = { kind: 'photo', assetId: 'sample-memory' };
  }
  return {
    cardStudio: design,
    bindings: {
      recipientName: { value: t('cardStudio.sample.recipient') },
      senderName: { value: t('cardStudio.sample.sender') },
      message: { value: t(cardTemplate(template?.definition?.templateId ?? templateId)?.messageKey ?? 'cardStudio.sample.message') },
    },
  };
}

function sampleExperience(host, templateId, signal, { heroDemo = false, assetUrl, cardPhoto } = {}) {
  const experience = new CardExperience(host, {
    assetUrl: assetUrl ?? (id => {
      if (id === 'sample-card-photo') return cardPhoto ?? '';
      if (id === 'sample-memory') return '/assets/envelope-studio/original-seven/liquid-chrome/chrome-heart-photo.png';
      return templateId?.definition?.authored ? catalogSetAssetUrl(templateId, id) : '';
    }),
    labels: playerLabels(), signal, text: cardText, initials: cardInitials,
    modalViewer: heroDemo, closeLabel: heroDemo ? t('home.landing.closeEnvelope') : undefined, showHint: !heroDemo,
    recipient: current => current.bindings.recipientName.value,
  });
  experience.render(sampleDocument(templateId, heroDemo, cardPhoto));
  return experience;
}

/** Trải nghiệm đầy đủ với nội dung mẫu (hero trang chủ): phong thư đóng, bấm để mở. */
export function renderSetExperience(host, templateId, { signal, cardPhoto } = {}) {
  host.classList.add('cs-player');
  return sampleExperience(host, templateId, signal, { heroDemo: true, cardPhoto });
}

// Ảnh minh hoạ một bộ thiết kế: phong thư mở sẵn, thiệp chính nhô lên, dùng đúng bộ render của Studio và người nhận.
export function renderSetPreview(host, templateId, signal, assetUrl) {
  host.inert = true;
  const experience = sampleExperience(host, templateId, signal, { assetUrl });
  void experience.open({ quiet: true });
  return experience;
}
