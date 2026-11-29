import { originalDefinition } from './originals-data.js';

export const openingModels = Object.freeze(['christmas', 'birthday', 'graduation', 'wedding']);
export const openingPalettes = Object.freeze(['original', 'evergreen', 'rose', 'midnight', 'ivory']);
export const openingFinishes = Object.freeze(['paper', 'satin', 'foil']);
export const openingAngle = Object.freeze({ min: -55, max: 55, default: -18 });

export function defaultOpening3d(templateId) {
  const category = originalDefinition(templateId)?.category;
  return {
    model: openingModels.includes(category) ? category : 'wedding',
    palette: 'original',
    finish: 'paper',
    angle: openingAngle.default,
    sparkles: true,
  };
}

export function isOpening3d(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === 6 && typeof value.controlId === 'string' &&
    /^[A-Za-z0-9_-]{1,128}$/.test(value.controlId) &&
    openingModels.includes(value.model) && openingPalettes.includes(value.palette) &&
    openingFinishes.includes(value.finish) && Number.isInteger(value.angle) &&
    value.angle >= openingAngle.min && value.angle <= openingAngle.max &&
    typeof value.sparkles === 'boolean');
}

// Dùng chung nút mở trong Editor, bản xem trước và link nhận.
export function opening3dControl(document) {
  const entry = document.scenes.find(scene => scene.id === document.entrySceneId);
  if (!entry) return null;
  const ids = new Set(entry.elementIds);
  const controls = document.elements.filter(element =>
    ids.has(element.id) && element.visible !== false && element.id !== 'skip-surprise' &&
    ['button', 'envelope', 'gift-box'].includes(element.type) &&
    element.actions?.length === 1 && element.actions[0].type === 'goToScene' &&
    element.actions[0].targetSceneId !== entry.id);
  const control = controls.find(element => element.id === document.opening3d?.controlId) ||
    controls.find(element => element.id === 'open-gift') || (controls.length === 1 ? controls[0] : null);
  return control ? { id: control.id, targetSceneId: control.actions[0].targetSceneId } : null;
}
