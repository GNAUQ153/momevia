import { vectorParts } from '../../shared/canvas/artwork.js';
import { opening3dControl } from '../../shared/canvas/opening-3d.js';

export function coverIllustration(document) {
  const entry = document.scenes.find(scene => scene.id === document.entrySceneId);
  const art = document.elements.find(element => entry.elementIds.includes(element.id) &&
    element.visible !== false && element.props.kind === 'signature-stationery-art');
  return art ? vectorParts(art) : [];
}

export function threeDesignData(document, settings, assetUrl) {
  const control = opening3dControl(document);
  return {
    kind: settings.model,
    settings,
    illustration: coverIllustration(document),
    print: control ? { document, sceneId: control.targetSceneId, assetUrl } : null,
  };
}
