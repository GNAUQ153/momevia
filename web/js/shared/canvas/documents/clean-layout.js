import { clearTemplateBindingDefaults } from '../scene/personalization.js';
import { duplicateDocument } from '../schema.js';
import { repairElementGroups } from '../objects/element-groups.js';
import { EVENT_ARTWORK_LABEL } from '../event-media.js';
import { emptyPrediction, PREDICTION_KIND } from '../scene/prediction.js';
import { canonicalText } from '../../locale.js';
import { clearBackgroundImageEffect, clearSurfaceImage, createDetailBlock, stripLayerNames } from '../../card-studio/model.js';
import { REPLY_COPY } from '../../card-studio/details/reply-card.js';
import { enclosedStickerKeys, UPLOADED_STICKER } from '../../card-studio/stickers/managed-stickers.js';

export function cleanGiftLayout(snapshot, { sharedImages = new Map() } = {}) {
  const document = structuredClone(snapshot);
  clearTemplateBindingDefaults(document);
  delete document.envelopeStudio;
  // Tặng lại chỉ giữ bố cục, không mang theo lựa chọn nhạc cá nhân của người gửi trước.
  delete document.soundtrack;
  // Không mang thời gian và địa điểm sự kiện riêng sang lượt tặng mới.
  delete document.invitation;
  document.assets = [];
  const card = document.cardStudio;
  if (card) {
    stripLayerNames(card);
    delete card.items.paper;
    delete card.envelope.letter;
    delete card.envelope.packetTitle;
    for (const surface of [card.envelope, card.liner, card.background]) clearSurfaceImage(surface);
    clearBackgroundImageEffect(card.backgroundEffect);
    card.seal.text = '';
    if (card.event) for (const key of Object.keys(card.event)) {
      if (!['reply', 'rsvp'].includes(key)) delete card.event[key];
    }
    if (card.replyCard) for (const key of REPLY_COPY) delete card.replyCard[key];
    if (card.details) {
      const { layout, blocks } = card.details;
      card.details = { ...(layout && { layout }), blocks: blocks.map(block => createDetailBlock(block.type, () => block.id)) };
    }
    if (card.music?.assetId) delete card.music;
    else if (card.music) delete card.music.title;
    for (const key of ['photo', 'video', 'countdown']) delete card.items[key];
    if (card.items.record?.assetId) delete card.items.record;
    for (const key of ['card', 'record', 'gift']) {
      const item = card.items[key];
      if (item) for (const field of ['title', 'intro', 'note', 'message']) delete item[field];
    }
    if (card.items.gift) for (const field of ['assetId', 'mode', 'prizes']) delete card.items.gift[field];
    // Retain frame geometry, never reattach the previous sender's media.
    const reusable = ({ type, props }) => {
      if (props.sticker === UPLOADED_STICKER || type === 'randomGift') return false;
      if (type === 'image') props.assetId = null;
      if (type === 'text') props.text = '';
      for (const key of ['caption', 'suffix', 'emphasis', 'photoAssetIds', 'videoAssetId']) delete props[key];
      if (type === 'utility') {
        for (const key of ['text', 'dateTime', 'endTime', 'link', 'venue', 'pin', 'center', 'correctAnswer', 'correctText', 'retryText'])
          delete props[key];
      }
      return true;
    };
    for (const page of card.pages ?? []) page.title = '';
    for (const page of [card.card, ...(card.pages ?? []).map(page => page.card).filter(Boolean)]) {
      clearSurfaceImage(page);
      delete page.ink;
      page.elements = page.elements.filter(reusable);
    }
    card.envelope.stickers = card.envelope.stickers.filter(reusable);
    for (const key of enclosedStickerKeys(card.items)) {
      if (card.items[key].stickerId === UPLOADED_STICKER) delete card.items[key];
      else delete card.items[key].note;
    }
    if (card.items.decor) card.items.decor.stickers = card.items.decor.stickers.filter(item => item.stickerId !== UPLOADED_STICKER);
  }
  document.elements = document.elements.filter(element => element.type !== 'image' || sharedImages.has(element.props.assetId));
  repairElementGroups(document.elements);
  for (const element of document.elements.filter(e => e.type === 'image')) {
    element.props.assetId = sharedImages.get(element.props.assetId);
    delete element.props.caption;
    if (!document.assets.some(a => a.assetId === element.props.assetId)) document.assets.push({ assetId: element.props.assetId, kind: 'image' });
  }
  const ids = new Set(document.elements.map(element => element.id));
  for (const [index, scene] of document.scenes.entries()) {
    scene.name = `Cảnh ${index + 1}`;
    scene.elementIds = scene.elementIds.filter(id => ids.has(id));
  }
  for (const element of document.elements) {
    if(element.sound?.kind==='audio')delete element.sound;
    if(element.type==='sound-button')element.props.label=canonicalText('sfx.listen');
    delete element.name;
    delete element.locked;
    const { role, level } = element.accessibility;
    element.accessibility = { ...(role ? { role } : {}), ...(level ? { level } : {}) };
    if (element.type === 'image') element.accessibility = { decorative: true, label: EVENT_ARTWORK_LABEL };
    if (element.type === 'text' && Object.hasOwn(element.props, 'text')) element.props.text = '';
    if (['button', 'envelope', 'gift-box'].includes(element.type))
      element.props.label = element.actions?.some(action => action.type === 'replay') ? 'Xem lại' : 'Tiếp tục';
    if (element.type === 'reply') {
      element.props.title = 'Lời đáp';
      element.props.submitLabel = 'Gửi lời đáp';
    }
    if (element.type === 'interaction') {
      if (element.props.kind === PREDICTION_KIND) Object.assign(element.props, emptyPrediction());
      for (const entry of element.props.entries || []) {
        entry.heading = '';
        if (Object.hasOwn(entry, 'body')) entry.body = '';
      }
      for (const photo of element.props.photos || []) {
        photo.assetId = null;
        photo.alt = '';
        photo.caption = '';
      }
      if (element.props.kind === 'event-countdown') {
        element.props.eventAt = null;
        if (element.props.optional) element.props.entries[0] = {
          heading: canonicalText(`templates.story.${element.props.clockMode === 'elapsed' ? 'elapsed' : 'countdown'}`),
          body: canonicalText('templates.story.clockArrived'),
        };
      }
    }
  }
  return duplicateDocument(document);
}
