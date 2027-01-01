import { CARD_LIMITS, ENVELOPE_SIZE, STICKER_ITEM_LIMITS, UPLOADED_STICKER, enclosedStickerKeys, itemRotation, stickerById, studioStickerReference } from '../../../../shared/card-studio/index.js';
import { elementId, envelopeLayers, ITEM_LAYER_MAX } from '../../../../shared/card-studio/model.js';
import { t } from '../../../../core/i18n.js';

const appearance = source => Object.fromEntries(['assetId', 'animate', 'flipX', 'tint', 'opacity']
  .filter(key => Object.hasOwn(source, key)).map(key => [key, source[key]]));
const percent = value => Math.min(100, Math.max(0, value * 100));

export function supportsPlacement(ref, placement, catalog) {
  if (ref === UPLOADED_STICKER) return true;
  if (catalog) return catalog.some(item => (item.definition.ref ?? item.id) === ref && item.placements.includes(placement));
  const local = stickerById(ref);
  return Boolean(local && !studioStickerReference(ref) && (!local.placements || local.placements.includes(placement)));
}

export function canDetach(model, catalog) {
  return !model.locked && !model.hidden && !model.layerName && !model.group &&
    supportsPlacement(model.props.sticker, 'insert', catalog);
}

export function nextStickerKey(design) {
  if (envelopeLayers(design).length >= ITEM_LAYER_MAX) throw new Error(t('cardStudio.packet.layerLimit', { count: ITEM_LAYER_MAX }));
  // Keep a stable sort after a JSON round trip and a distinct suffix for concurrent additions.
  const last = enclosedStickerKeys(design.items).at(-1);
  const order = (Number(last?.match(/^sticker:(\d+)-/)?.[1]) || 0) + 1;
  return last ? 'sticker:' + String(order).padStart(6, '0') + '-' + elementId() : 'sticker';
}

// The asset reference moves in the same draft mutation. Never detach media or
// silently discard frame contents that the target format cannot represent.
export function detachDecoration(design, id, makeSticker, catalog) {
  const list = design.envelope.stickers;
  const index = list.findIndex(model => model.id === id);
  if (index < 0) return null;
  const model = list[index];
  const props = model.props;
  if (!canDetach(model, catalog)) return null;
  if (props.photoAssetIds?.length || props.videoAssetId || props.color || props.accent)
    throw new Error(t('cardStudio.sticker.notPortable'));
  const key = nextStickerKey(design);
  const base = makeSticker(props.sticker, 'envelope');
  const size = Math.round(100 * model.width / base.width);
  const item = { kind: 'sticker', stickerId: props.sticker, ...appearance(props), rotation: model.rotation,
    size: Math.max(STICKER_ITEM_LIMITS.minSize, Math.min(STICKER_ITEM_LIMITS.maxSize, size)) };
  if (model.surface === 'inside' && design.envelope.packaging && design.envelope.delivery !== 'red-packet') {
    item.packagePosition = { x: percent((model.x + model.width / 2) / ENVELOPE_SIZE.width),
      y: percent((model.y + model.height / 2) / ENVELOPE_SIZE.height) };
  }
  design.items[key] = item;
  list.splice(index, 1);
  return key;
}

export function attachDecoration(design, key, inside, makeSticker, catalog) {
  const item = design.items[key];
  if (!item || item.kind !== 'sticker' || !supportsPlacement(item.stickerId, 'envelope', catalog)) return null;
  if (design.envelope.stickers.length >= CARD_LIMITS.envelopeStickers)
    throw new Error(t('cardStudio.sticker.limitDecor', { count: CARD_LIMITS.envelopeStickers }));
  const model = makeSticker(item.stickerId, 'envelope');
  Object.assign(model.props, appearance(item));
  model.rotation = itemRotation(design.items, key);
  const scale = (item.size ?? 100) / 100;
  model.width = Math.max(4, model.width * scale);
  model.height = Math.max(4, model.height * scale);
  const at = inside && design.envelope.packaging && design.envelope.delivery !== 'red-packet' ? item.packagePosition : null;
  if (inside) model.surface = 'inside';
  model.x = (at?.x ?? 50) * ENVELOPE_SIZE.width / 100 - model.width / 2;
  model.y = (at?.y ?? (inside ? 50 : 68)) * ENVELOPE_SIZE.height / 100 - model.height / 2;
  design.envelope.stickers.push(model);
  delete design.items[key];
  return model.id;
}
