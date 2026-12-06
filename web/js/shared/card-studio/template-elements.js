export const text = (x, y, width, height, props) => ({ type: 'text', x, y, width, height, rotation: 0, props });
export const sticker = (x, y, size, id, rotation = 0, extra = {}) => ({ type: 'sticker', x, y, width: size, height: size, rotation, props: { sticker: id, ...extra } });
export const image = (x, y, width, height, frame, frameColor, extra = {}) => ({ type: 'image', x, y, width, height, rotation: 0, props: { assetId: null, frame, frameColor, focusX: .5, focusY: .5, zoom: 1, ...extra } });
export const shape = (x, y, width, height, props, rotation = 0) => ({ type: 'shape', x, y, width, height, rotation, props });

export const framed = (photo, frame, x, y, w, h, angle = 0) => ({
  ...image(x, y, w, h, frame, '#fff9eb', { occasionPhoto: photo }), rotation: angle,
});
export const rule = (x, y, width, color) => shape(x, y, width, 10, { shape: 'divider', stroke: color, strokeWidth: 2 });
export const animated = (x, y, size, id, angle = 0) => sticker(x, y, size, id, angle, { animate: true });
export const souvenir = stickerId => ({ kind: 'sticker', stickerId, animate: true });
