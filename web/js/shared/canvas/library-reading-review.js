// Scope from the 320 px catalog audit. Existing drafts and published snapshots
// keep their own responsive policy and effects.
export const REVIEWED_READING_IDS = new Set([
  'midnight-bloom', 'sunny-wishes', 'love-letter', 'starlight',
  'peachy-day', 'greenhouse', 'confetti', 'cloud-nine',
  'lavender', 'polaroid', 'afterglow', 'tiny-celebration',
  'mot-ky-niem', 'hai-phong-bi', 'winter-wishes-2026', 'new-year-spark-2027',
  'spring-blessing-2027', 'velvet-valentine-2027', 'to-doan-cau-se-chon', 'birthday-radiance',
  'thank-you-bloom', 'proud-of-you', 'faraway-hug', 'gentle-apology',
  'calm-light', 'snowglobe-countdown', 'gift-box-carol', 'north-star-dinner',
  'winter-postbox', 'tassel-lift', 'yearbook-tribute', 'coffee-catchup',
  'night-market-reunion', 'candle-wish-box', 'balloon-quest', 'surprise-cake',
  'starlight-memory', 'sealed-garden', 'polaroid-love', 'moonlit-promise',
  'golden-blossom', 'garden-tea', 'secret-santa-invitation', 'midnight-soiree',
  'graduation-countdown', 'graduation-mixtape', 'the-last-chapter-v2',
]);

const NEEDS_OPENING_AND_TURNS = new Set([
  'midnight-bloom', 'sunny-wishes', 'love-letter', 'starlight',
  'peachy-day', 'greenhouse', 'confetti', 'cloud-nine',
  'lavender', 'polaroid', 'afterglow', 'tiny-celebration',
  'mot-ky-niem', 'winter-wishes-2026', 'new-year-spark-2027', 'spring-blessing-2027',
  'velvet-valentine-2027', 'thank-you-bloom', 'faraway-hug', 'gentle-apology',
  'calm-light',
]);

export function repairReviewedTemplate(id, document) {
  if (!REVIEWED_READING_IDS.has(id)) return document;
  document.responsive.sceneOverflow = 'reading-scroll';
  if (!NEEDS_OPENING_AND_TURNS.has(id) || document.scenes.length < 2) return document;

  const elements = new Map(document.elements.map(element => [element.id, element]));
  const entry = document.scenes.find(scene => scene.id === document.entrySceneId);
  const opener = entry?.elementIds.map(key => elements.get(key)).find(element =>
    ['envelope', 'gift-box'].includes(element.type) &&
    element.actions?.some(action => action.type === 'goToScene' && action.targetSceneId !== entry.id));
  if (opener && !opener.effects?.reaction) {
    opener.effects ??= {};
    opener.effects.reaction = { id: opener.type === 'envelope' ? 'R01' : 'R02', speed: 'normal' };
  }
  for (const scene of document.scenes) {
    if (scene === entry || scene.effects?.transition) continue;
    const isLetter = scene.elementIds.some(key => elements.get(key).props.textBinding === 'message');
    scene.effects ??= {};
    scene.effects.transition = isLetter ? { id: 'T08', speed: 'normal' } : { id: 'T07', speed: 'normal' };
  }
  document.schemaVersion = Math.max(document.schemaVersion, 2);
  document.registryVersion = Math.max(document.registryVersion, 2);
  return document;
}
