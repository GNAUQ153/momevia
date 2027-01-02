import { api } from '../../core/api.js';
import { t } from '../../core/i18n.js';
import { cardTemplate, createCardDesign, createCatalogCard } from '../../shared/card-studio/index.js';
import { occasionPhotoUrl } from '../../shared/card-studio/media/occasion-photos.js';
import { cardInitials, cardText, playerLabels } from './player.js';
import { CardView, fitCard } from './render/card.js';
import { EnvelopeView } from './render/envelope.js';
import { applyBackground, CardExperience } from './render/experience.js';
import { html } from './render/paint.js';
import { catalogSetAssetUrl } from '../../shared/card-studio/templates.js';

export async function loadAuthoredSet(id, signal) {
  const { sets } = await api.get('/designs/studio-catalog?kind=set', { signal }).catch(() => ({}));
  return sets?.find(set => set.id === id && set.definition?.authored);
}

function sampleDocument(template, heroDemo, cardPhoto, mode) {
  const options = { mode, copy: key => t(key) };
  const templateId = typeof template === 'string' ? template : template.id;
  const design = typeof template === 'string' ? createCardDesign({ templateId, ...options }) : createCatalogCard(template, options);
  if (heroDemo) {
    design.openEffect = { kind: 'none', intensity: 1, sound: false };
    delete design.backgroundEffect;
  }
  if (cardPhoto) {
    const frame = design.card.elements.find(element => element.type === 'image' && !element.hidden && !element.props.assetId);
    if (frame) frame.props.assetId = 'sample-card-photo';
  }
  if (template?.definition?.authored) return { cardStudio: design, bindings: structuredClone(template.definition.bindings) };
  if (heroDemo && templateId === 'christmas-snowglobe') {
    design.items.card.rotation = -3;
    Object.assign(design.items, {
      sticker: { kind: 'sticker', stickerId: 'christmas-holly-bells' },
      record: { kind: 'record', trackId: 'music-wintery', color: '#c1a06b' },
      photo: { kind: 'photo', assetId: 'sample-christmas-photo' },
    });
  } else if (templateId === 'christmas-classic') {
    Object.assign(design.items, {
      sticker: { kind: 'sticker', stickerId: 'christmas-ribbon-tree' },
      record: { kind: 'record', trackId: 'music-wintery' },
      photo: { kind: 'photo', assetId: heroDemo ? 'sample-christmas-photo' : 'sample-memory' },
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

function sampleAssetUrl(template, cardPhoto) {
  return id => {
    if (id === 'sample-card-photo') return cardPhoto ?? '';
    if (id === 'sample-christmas-photo') return occasionPhotoUrl('christmas');
    if (id === 'sample-memory') return '/assets/envelope-studio/original-seven/liquid-chrome/chrome-heart-photo.png';
    return template?.definition?.authored ? catalogSetAssetUrl(template, id) : '';
  };
}

function sampleExperience(host, templateId, signal, { heroDemo = false, assetUrl, cardPhoto } = {}) {
  const experience = new CardExperience(host, {
    assetUrl: assetUrl ?? sampleAssetUrl(templateId, cardPhoto),
    labels: playerLabels(), signal, text: cardText, initials: cardInitials,
    quietPreview: !heroDemo,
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

export function setPreviewSample(template, mode) {
  return { document: sampleDocument(template, false, undefined, mode), assetUrl: sampleAssetUrl(template) };
}

/** Ảnh xem trước ở Khám phá: mặt thiệp chính nằm ngoài phong thư. */
export function renderExploreSetPreview(host, template, signal) {
  const { document: sample, assetUrl } = setPreviewSample(template);
  const design = sample.cardStudio;
  const envelope = new EnvelopeView({ staticOpen: true });
  envelope.render(design, { assetUrl });
  const card = new CardView({ assetUrl, thumbnail: true, text: element => cardText(sample, element) }).render(design);
  card.hidden = true;
  const face = html('div', 'design-set-preview__face', card);
  const scene = html('div', 'design-set-preview__scene', envelope.element, face);
  const preview = html('div', 'design-set-preview', scene);
  applyBackground(preview, design.background, assetUrl);
  host.inert = true;
  host.replaceChildren(preview);

  const resize = new ResizeObserver(([{ contentRect }]) => {
    if (!contentRect.width) return;
    fitCard(card, contentRect);
    card.hidden = false;
  });
  resize.observe(face);
  signal.addEventListener('abort', () => {
    resize.disconnect();
    preview.remove();
  }, { once: true });
}
