import { cardPages, clearBackgroundImageEffect, clearSurfaceImage, createDetails, stickerById, validateCardStudio } from '../../../web/js/shared/card-studio/index.js';
import { catalogError } from './validation.mjs';

// Start from known visual fields. IDs, copy, event values and media in a personal draft never carry over.
export function setLayoutFromDraft(source, selectableStickers) {
  if (!source?.cardStudio) throw catalogError(422, 'STUDIO_CATALOG_CARD_STUDIO_REQUIRED');
  let index = 0;
  const id = () => 'seed_' + ++index;
  const visibleSticker = sticker => {
    const canonical = stickerById(sticker)?.id;
    return canonical && selectableStickers.has(canonical) ? canonical : null;
  };
  const elements = items => items.flatMap(item => {
    const { type, x, y, width, height, rotation, props: sourceProps } = item;
    const style = { id: id(), type, x, y, width, height, rotation };
    if (type === 'shape') return [{ ...style, props: structuredClone(sourceProps) }];
    if (type === 'text') return [{ ...style, props: { ...sourceProps, text: '' } }];
    if (type === 'image') {
      const { assetId: _assetId, caption: _caption, ...props } = sourceProps;
      return [{ ...style, props: { ...props, assetId: null } }];
    }
    if (type !== 'sticker') return [];
    if (item.surface === 'inside') style.surface = 'inside';
    const { sticker: originalSticker, photoAssetIds: _photos, videoAssetId: _video, ...props } = sourceProps;
    const sticker = visibleSticker(originalSticker);
    return sticker ? [{ ...style, props: { ...props, sticker } }] : [];
  });
  const draft = source.cardStudio;
  const card = value => ({ ...value, elements: elements(value.elements) });
  const layout = {
    version: draft.version, mode: draft.mode, templateId: null,
    envelope: { ...draft.envelope, stickers: elements(draft.envelope.stickers) },
    liner: { ...draft.liner }, seal: { ...draft.seal, text: '' },
    openEffect: { ...draft.openEffect }, background: { ...draft.background },
    ...(draft.backgroundEffect && { backgroundEffect: structuredClone(draft.backgroundEffect) }),
    card: card(draft.card),
    items: { card: { kind: 'card', enabled: true, ...(draft.items.card.pageMode && { pageMode: draft.items.card.pageMode }),
      ...(draft.items.card.packagePosition && { packagePosition: { ...draft.items.card.packagePosition } }) } },
    event: {},
  };
  delete layout.envelope.packetTitle;
  if (draft.pages) layout.pages = cardPages(draft).map(page => ({
    ...(page.id === 'main' ? { id: 'main', title: '' } : { id: id(), title: '', card: card(page.card) }),
    ...(page.transition && { transition: page.transition }),
  }));
  if (draft.mode === 'invitation') layout.details = createDetails(id, draft.details?.blocks.map(block => block.type));
  for (const surface of [layout.envelope, layout.liner, layout.background, layout.card]) clearSurfaceImage(surface);
  for (const page of layout.pages ?? []) if (page.card) clearSurfaceImage(page.card);
  clearBackgroundImageEffect(layout.backgroundEffect);
  return validateCardStudio(layout);
}
