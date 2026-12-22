import { CARD_SIZE } from '../model.js';

export function elementBounds({ x, y, width, height, rotation = 0 }) {
  const radians = rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(radians)), sin = Math.abs(Math.sin(radians));
  const w = width * cos + height * sin, h = width * sin + height * cos;
  return { x: x + (width - w) / 2, y: y + (height - h) / 2, width: w, height: h };
}

const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

// Keep controls reachable when a layer is rotated, resized, or read from an older draft.
export function containUtility(model) {
  if (model.type !== 'utility') return model;
  const bounds = elementBounds(model);
  if (bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= CARD_SIZE.width &&
      bounds.y + bounds.height <= CARD_SIZE.height) return model;
  // Scale toward the minimum valid size, including for very narrow rotated layers.
  const minSpan = elementBounds({ x: 0, y: 0, width: 4, height: 4, rotation: model.rotation }).width;
  const scale = Math.min(1, (CARD_SIZE.width - minSpan) / (bounds.width - minSpan || 1),
    (CARD_SIZE.height - minSpan) / (bounds.height - minSpan || 1));
  const width = 4 + (model.width - 4) * scale, height = 4 + (model.height - 4) * scale;
  const box = elementBounds({ ...model, width, height });
  return { ...model, width, height,
    x: model.x + clamp(box.x, 0, CARD_SIZE.width - box.width) - box.x,
    y: model.y + clamp(box.y, 0, CARD_SIZE.height - box.height) - box.y };
}

// Find a free rectangle between visible utility layers. Prefer the requested size and position.
export function placeNewUtility(model, elements) {
  const gap = 8;
  const occupied = elements.filter(el => el.type === 'utility' && !el.hidden).map(el => elementBounds(containUtility(el)));
  const lefts = [0, ...occupied.map(b => Math.ceil(b.x + b.width + gap))];
  const tops = [0, ...occupied.map(b => Math.ceil(b.y + b.height + gap))];
  const bottoms = [CARD_SIZE.height, ...occupied.map(b => Math.floor(b.y - gap))];
  let best, bestArea = 0, bestDistance = Infinity;
  for (const top of tops) {
    for (const left of lefts) {
      // A free rectangle ends at the card edge or immediately above another widget.
      for (const bottom of bottoms) {
        const height = Math.min(model.height, bottom - top);
        if (height < Math.min(160, model.height)) continue;
        let right = CARD_SIZE.width;
        for (const b of occupied) {
          if (b.y - gap >= top + height || b.y + b.height + gap <= top || b.x + b.width + gap <= left) continue;
          right = Math.min(right, Math.floor(b.x - gap));
        }
        const width = Math.min(model.width, right - left);
        if (width < Math.min(220, model.width)) continue;
        const x = clamp(model.x, left, right - width), y = clamp(model.y, top, bottom - height);
        const area = width * height, distance = Math.hypot(x - model.x, y - model.y);
        if (area > bestArea || (area === bestArea && distance < bestDistance)) {
          best = { x, y, width, height };
          bestArea = area;
          bestDistance = distance;
        }
      }
    }
  }
  return best;
}
